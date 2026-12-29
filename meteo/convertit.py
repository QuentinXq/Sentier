"""Convertit les prévisions ouvertes d'Open-Meteo en petites images lues par l'appli Sentier.

Source : jeu de données ouvert « data_spatial » d'Open-Meteo (CC BY 4.0) : AROME de Météo-France, IFS de l'ECMWF, ICON-EU du DWD, GFS de la NOAA.
Usage : convertit.py <dossier de sortie> [index déjà publié] [modèle …]
"""
import json, os, struct, sys, threading, time, zlib
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import cv2, numpy as np, requests
from omfiles import OmFileReader

BLOC, VIDE = 256, 255
RACINE = 'https://openmeteo.s3.amazonaws.com/data_spatial'
local = threading.local()


def prend(u, **e):
    if not hasattr(local, 's'): local.s = requests.Session()
    for k in range(4):
        try:
            r = local.s.get(u, headers=e, timeout=40); r.raise_for_status(); return r.content
        except requests.RequestException:
            if k == 3: raise
            time.sleep(1 + 2 * k)


class Distant:
    """Lit un fichier distant par gros morceaux : le lecteur .om demande des milliers de petits bouts voisins."""
    M = 1 << 20
    def __init__(s): s.b = {}
    def size(s, u):
        if not hasattr(local, 's'): local.s = requests.Session()
        r = local.s.head(u, timeout=40); r.raise_for_status(); return int(r.headers['Content-Length'])
    def cat_file(s, path, start=None, end=None, **_):
        u = path
        o = b''
        for k in range(start // s.M, (end - 1) // s.M + 1):
            if k not in s.b: s.b[k] = prend(u, Range=f'bytes={k * s.M}-{(k + 1) * s.M - 1}')
            d = k * s.M; o += s.b[k][max(0, start - d):end - d]
        return o


lin = lambda pas, bas=0.: (lambda x: (x - bas) / pas)
car = lambda haut: (lambda x: np.sqrt(np.clip(x, 0, None) / haut) * 254)
# code de chaque carte : l'appli refait le calcul inverse
CODE = {'vent': lin(.4, -50.8), 'rafales': lin(.4), 'temp': lin(.4, -50), 'neige': car(6), 'chute': car(15), 'pluie': car(60), 'nuages': lin(.5), 'etages': lin(.5), 'uv': lin(.1)}
# champs lus, et passage à l'unité affichée ; dt = durée du pas en heures
LU = {'vent': (['wind_u_component_10m', 'wind_v_component_10m'], None), 'rafales': (['wind_gusts_10m'], None), 'temp': (['temperature_2m'], None), 'neige': (['snow_depth'], None),
      'chute': (['snowfall_water_equivalent'], lambda x, dt: x * .7 / dt), 'pluie': (['precipitation'], lambda x, dt: x / dt), 'nuages': (['cloud_cover'], None), 'etages': (['cloud_cover_low', 'cloud_cover_mid', 'cloud_cover_high'], None), 'uv': (['uv_index'], None)}
MOD = {
    'meteofrance_arome_france_hd': dict(g=('reg', -12, 37.5, .01, .01), z=(-5.6, 41, 14.5, 48.6), c=['vent', 'rafales', 'temp', 'pluie', 'etages']),
    'meteofrance_arome_france0025': dict(g=('reg', -12, 37.5, .025, .025), z=(-12, 37.5, 16, 55.4), c=['vent', 'rafales', 'temp', 'chute', 'pluie', 'nuages', 'etages']),
    'ecmwf_ifs': dict(g=('o1280',), z=(-12, 35, 22, 56), pas=.1, c=['vent', 'rafales', 'temp', 'chute', 'pluie', 'nuages', 'etages']),
    'ecmwf_ifs025': dict(g=('reg', -180, -90, .25, .25), z=(-12, 35, 22, 56), c=['neige']),
    'dwd_icon_eu_native': dict(g=('icon', 'https://static-assets.open-meteo.com/map-assets/native-grids/v1/icon-grid-0062.bin'), z=(-12, 35, 22, 56), pas=.0625, c=['vent', 'rafales', 'temp', 'neige', 'chute', 'pluie', 'nuages', 'etages']),
    'ncep_gfs013': dict(g=('reg', -180, -89.912125, 360 / 3072, 179.82425 / 1535), z=(-12, 35, 22, 56), c=['vent', 'temp', 'neige', 'chute', 'pluie', 'nuages', 'etages', 'uv']),
    'ncep_gfs025': dict(g=('reg', -180, -90, .25, .25), z=(-12, 35, 22, 56), c=['rafales']),
}


class Reguliere:
    def __init__(s, m):
        _, lo, la, dx, dy = m['g']; o, s_, e, n = m['z']
        s.x0, s.x1 = max(0, round((o - lo) / dx)), round((e - lo) / dx) + 1
        s.y0, s.y1 = max(0, round((s_ - la) / dy)), round((n - la) / dy) + 1
        s.lo, s.la, s.dx, s.dy = lo, la, dx, dy
    def lit(s, r):
        a = r[s.y0:min(s.y1, r.shape[0]), s.x0:min(s.x1, r.shape[1])][::-1]
        s.ny, s.nx = a.shape
        return a
    def dit(s): return dict(lon=s.lo + s.x0 * s.dx, lat=s.la + (s.y0 + s.ny - 1) * s.dy, dx=s.dx, dy=s.dy, nx=s.nx, ny=s.ny)


class Interpolee:
    """Grille irrégulière ramenée sur une grille régulière : la maille la plus proche, sans moyenne, pour ne pas gommer les fortes rafales."""
    def cible(s, m):
        o, s_, e, n = m['z']; s.dx = s.dy = m['pas']; s.nx, s.ny = round((e - o) / s.dx) + 1, round((n - s_) / s.dy) + 1; s.lo, s.haut = o, n
        return o + np.arange(s.nx) * s.dx, n - np.arange(s.ny) * s.dy
    def lit(s, r):
        a = np.asarray(r[0:1, s.i0:s.i1])[0]
        return a[s.idx].reshape(s.ny, s.nx)
    def dit(s): return dict(lon=s.lo, lat=s.haut, dx=s.dx, dy=s.dy, nx=s.nx, ny=s.ny)


class Gaussienne(Interpolee):
    """Grille réduite O1280 de l'ECMWF : 2560 latitudes, 20 + 4 i points sur la i-ième depuis chaque pôle."""
    def __init__(s, m):
        from scipy.special import roots_legendre
        lon, lat = s.cible(m); L = np.degrees(np.arcsin(roots_legendre(2560)[0]))[::-1]
        n = 20 + 4 * np.minimum(np.arange(2560), 2559 - np.arange(2560)); deb = np.concatenate([[0], np.cumsum(n)])
        j = np.clip(np.searchsorted(-L, -lat) - 1, 0, 2558); w = (L[j] - lat) / (L[j] - L[j + 1])
        s.i0, s.i1 = int(deb[j.min()]), int(deb[j.max() + 2]); k = np.where(w < .5, j, j + 1)
        q = np.rint((lon[None, :] % 360) / 360 * n[k][:, None]).astype(int) % n[k][:, None]
        s.idx = (deb[k][:, None] + q - s.i0).ravel()


class Icosaedre(Interpolee):
    """Triangles d'ICON."""
    def __init__(s, m):
        from scipy.spatial import cKDTree
        la, lo = mailles(m['g'][1]); lon, lat = s.cible(m); X, Y = np.meshgrid(lon, lat)
        xyz = lambda la, lo: np.stack([np.cos(np.radians(la)) * np.cos(np.radians(lo)), np.cos(np.radians(la)) * np.sin(np.radians(lo)), np.sin(np.radians(la))], -1)
        s.i0, s.i1 = 0, len(la); s.idx = cKDTree(xyz(la, lo)).query(xyz(Y.ravel(), X.ravel()), workers=-1)[1]


def mailles(u):
    """Centres des mailles : deux suites d'entiers 32 bits (latitudes, longitudes), écrites en écarts et rangées octet par octet."""
    d = prend(u); n, ech, _, _, pas = struct.unpack('<5I', d[8:28])
    if d[:8] != b'CELLCTR2' or pas: raise ValueError('format de la grille ICON')
    o = np.frombuffer(zlib.decompress(d[28:], -15), 'u1').reshape(4, 2 * n).T.copy().view('<i4').ravel()
    return np.cumsum(o[:n], dtype='i8') / ech, np.cumsum(o[n:], dtype='i8') / ech


GRILLE = {'reg': Reguliere, 'o1280': Gaussienne, 'icon': Icosaedre}
utc = lambda t: datetime.fromisoformat(t.replace('Z', '+00:00')).astimezone(timezone.utc)


def dernier(m): return json.loads(prend(f'{RACINE}/{m}/latest.json'))


def convertit(nom, j, sortie):
    m = MOD[nom]; ref = utc(j['reference_time']); T = [utc(t) for t in j['valid_times']]; g = GRILLE[m['g'][0]](m)
    # toutes les heures pendant deux jours, puis toutes les trois heures jusqu'à dix jours
    pas = [(i, t) for i, t in enumerate(T) if (h := (t - ref).total_seconds() / 3600) <= 48 or h <= 240 and h % 3 == 0]
    dispo = set(j['variables']); C = [c for c in m['c'] if set(LU[c][0]) <= dispo]
    def un(it):
        i, t = it; dt = (t - T[i - 1]).total_seconds() / 3600 if i else 1.; u = f'{RACINE}/{nom}/{ref:%Y/%m/%d/%H%M}Z/{t:%Y-%m-%dT%H%M}.om'
        for essai in range(3):
            try:
                r = OmFileReader.from_fsspec(Distant(), u); L = {}
                for k in range(r.num_children):
                    c = r.get_child_by_index(k); L[c.name] = c
                S = {}
                for c in C:
                    if not all(v in L for v in LU[c][0]): continue
                    A = [np.asarray(g.lit(L[v]), 'f4') for v in LU[c][0]]
                    if LU[c][1]: A = [LU[c][1](a, dt) for a in A]
                    Q = []
                    for a in A: q = np.clip(np.rint(CODE[c](np.nan_to_num(a, nan=0.))), 0, 254).astype('u1'); q[~np.isfinite(a)] = VIDE; Q.append(q)
                    im = Q[0] if len(Q) == 1 else np.dstack([Q[2] if len(Q) > 2 else np.zeros_like(Q[0]), Q[1], Q[0]])  # cv2 écrit B, V, R : rouge = est, vert = nord ; étages : bas, moyen, haut
                    S[c] = [cv2.imencode('.png', im[y:y + BLOC, x:x + BLOC], [cv2.IMWRITE_PNG_COMPRESSION, 6])[1].tobytes() for y in range(0, im.shape[0], BLOC) for x in range(0, im.shape[1], BLOC)]
                return S
            except Exception as e:
                if essai == 2: print('  manque', nom, t, repr(e)[:160], flush=True); return {}
                time.sleep(3)
    with ThreadPoolExecutor(12) as p: R = list(p.map(un, pas))
    couches = {}
    for c in C:
        ok = [(int(t.timestamp()), r[c]) for (_, t), r in zip(pas, R) if c in r]
        # la première heure n'a encore ni pluie, ni neige, ni rafales, ni UV
        if c in ('pluie', 'chute', 'rafales', 'uv') and ok and ok[0][0] == int(ref.timestamp()): ok = ok[1:]
        if len(ok) < .9 * len(pas) - 1: print('  incomplet', nom, c, len(ok), '/', len(pas), flush=True); continue
        f = f'{nom}-{c}-{ref:%Y%m%d%H}.bin'
        with open(os.path.join(sortie, f), 'wb') as o:
            for _, b in ok: o.writelines(b)
        couches[c] = dict(f=f, t=[t for t, _ in ok], n=[len(x) for _, b in ok for x in b])
    if not couches: raise RuntimeError('aucune carte')
    return dict(ref=int(ref.timestamp()), c=m['c'], bloc=BLOC, **g.dit(), couches=couches)


def principal(sortie, ancien=None, *noms):
    os.makedirs(sortie, exist_ok=True); vieux = {}
    if ancien and os.path.exists(ancien):
        try: vieux = json.load(open(ancien)).get('modeles', {})
        except Exception: pass
    M, neuf = dict(vieux), 0
    for nom in noms or MOD:
        d = time.time()
        try:
            j = dernier(nom); ref = int(utc(j['reference_time']).timestamp())
            if not j.get('completed', True) or vieux.get(nom, {}).get('ref', 0) >= ref and vieux[nom].get('c') == MOD[nom]['c']: print(nom, 'déjà à jour', flush=True); continue
            M[nom] = convertit(nom, j, sortie); neuf += 1
            print(nom, j['reference_time'], f'{time.time() - d:.0f} s', {c: f"{sum(x['n']) / 1e6:.1f} Mo, {len(x['t'])} heures" for c, x in M[nom]['couches'].items()}, flush=True)
        except Exception as e: print('ERREUR', nom, repr(e)[:300], flush=True)
    if neuf: json.dump(dict(v=1, fait=int(time.time()), modeles=M), open(os.path.join(sortie, 'index.json'), 'w'), separators=(',', ':'))
    print('nouveaux modèles :', neuf)


if __name__ == '__main__': principal(*sys.argv[1:])
