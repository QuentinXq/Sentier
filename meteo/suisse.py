"""Prévisions fines de MétéoSuisse pour les Alpes (ICON-CH1 à 1 km, ICON-CH2 à 2 km), lues chez eux et découpées en petits blocs.

Usage : suisse.py <dossier> [index déjà publié]. Source : MeteoSwiss, données ouvertes CC BY 4.0. Une voie qui ne passe pas par Open-Meteo.
Écrit suisse.json (en dernier), suisse-ch?-<calcul>.bin pour les applis, et site/ch?-<calcul>/<bloc> pour le site, qui ne sait pas lire un morceau de fichier.
Un calcul n'est pris que s'il est complet : il arrive qu'il en manque, ou qu'il soit publié à moitié. Sinon l'ancien reste, avec sa date.

Un bloc, compressé (zlib) : altitude du modèle (n points, entiers 16 bits), puis pour chaque grandeur, chaque point, chaque heure : un octet, en écart avec l'heure d'avant.
"""
import json, os, re, sys, tempfile, threading, time, zlib
from concurrent.futures import ThreadPoolExecutor
import eccodes as ec, numpy as np, requests
API = 'https://data.geo.admin.ch/api/stac/v1/'
VIDE = 255
# zone (ouest, sud, est, nord), pas en degrés, heures, points par côté de bloc, attente entre deux calculs repris
MOD = {'ch1': dict(z=(4.8, 43.4, 10.7, 48.0), dx=.014, dy=.01, h=33, b=16, pas=3, tous=6),
       'ch2': dict(z=(4.8, 43.4, 16.0, 48.2), dx=.028, dy=.02, h=120, b=8, pas=6, tous=12)}
# plaf : altitude de la base des nuages (plus de la moitié du ciel couvert) ; 6350 m = rien en dessous
GR = ['t', 'mm', 'neige', 'v', 'raf', 'nu', 'iso', 'lpi', 'plaf']
car = lambda haut: (lambda x: np.sqrt(np.clip(x, 0, haut) / haut) * 254)
CODE = {'t': lambda x: (x + 50) / .4, 'mm': car(60), 'neige': car(15), 'v': lambda x: x, 'raf': lambda x: x, 'nu': lambda x: x / .5, 'iso': lambda x: x / 25, 'lpi': lambda x: x / .5, 'plaf': lambda x: x / 25}
local, verrou = threading.local(), threading.Lock()


def requete(m, u, **k):
    if not hasattr(local, 's'): local.s = requests.Session()
    for i in range(4):
        try: r = local.s.request(m, u, timeout=60, **k); r.raise_for_status(); return r
        except requests.RequestException:
            if i == 3: raise
            time.sleep(2 + 3 * i)


def fichiers(nom, ref, var):
    """{ heure: adresse } d'une grandeur pour un calcul."""
    c = dict(collections=[f'ch.meteoschweiz.ogd-forecasting-icon-{nom}'], limit=100, **{'forecast:reference_datetime': ref, 'forecast:variable': var, 'forecast:perturbed': False}); u, o = API + 'search', {}
    for _ in range(9):
        j = requete('POST', u, json=c).json()
        for f in j.get('features', []):
            m = re.match(r'P(\d+)DT(\d+)H', f['properties']['forecast:horizon']); o[int(m[1]) * 24 + int(m[2])] = next(iter(f['assets'].values()))['href']
        s = next((l for l in j.get('links', []) if l['rel'] == 'next'), None)
        if not s: return o
        u = s['href']; c = {**c, **s.get('body', {})} if s.get('merge', True) else s['body']
    return o


def grib(b):
    """Les champs d'un fichier : [(numéros, grille, valeurs)] ; NaN où la valeur manque."""
    o = []
    with verrou, tempfile.TemporaryFile() as f:
        f.write(b); f.seek(0)
        while (h := ec.codes_grib_new_from_file(f)) is not None:
            v = ec.codes_get_values(h).astype('f4')
            if ec.codes_get(h, 'bitmapPresent'): v[v == np.float32(ec.codes_get(h, 'missingValue'))] = np.nan
            o.append((tuple(ec.codes_get(h, k) for k in ('discipline', 'parameterCategory', 'parameterNumber')), ec.codes_get(h, 'uuidOfHGrid'), v)); ec.codes_release(h)
    return o


def grille(nom, m):
    """Pour chaque point régulier, la maille la plus proche et son altitude."""
    from scipy.spatial import cKDTree
    A = {a['id']: a['href'] for a in requete('GET', API + f'collections/ch.meteoschweiz.ogd-forecasting-icon-{nom}/assets').json()['assets']}
    K = {k: (g, v) for k, g, v in grib(requete('GET', A[f'horizontal_constants_icon-{nom}-eps.grib2']).content)}
    (g, la), (_, lo), (_, hs) = K[0, 191, 1], K[0, 191, 2], K[0, 3, 6]; o, s, e, n = m['z']; B = m['b']
    nx, ny = (int(np.ceil((b - a) / d / B)) * B for a, b, d in ((o, e, m['dx']), (s, n, m['dy'])))
    X, Y = np.meshgrid(o + np.arange(nx) * m['dx'], n - np.arange(ny) * m['dy']); k = np.cos(np.radians((s + n) / 2))
    d, i = cKDTree(np.c_[lo * k, la]).query(np.c_[X.ravel() * k, Y.ravel()], workers=-1)
    if d.max() > .05: raise ValueError('zone hors de la grille')
    return g, i, hs[i].reshape(ny, nx), nx, ny


def lit(nom, m, ref):
    H, L = range(m['h'] + 1), {}
    V = {'t': 'T_2M', 'mm': 'TOT_PREC', 'neige': 'SNOW_GSP', 'u': 'U_10M', 'w': 'V_10M', 'raf': 'VMAX_10M', 'nu': 'CLCT', 'iso': 'HZEROCL', 'plaf': 'CEILING', 'lpi': 'LPI_MAX' if nom == 'ch2' else 'LPI'}
    for k, v in V.items():
        L[k] = fichiers(nom, ref, v)
        if any(h not in L[k] for h in H): print(f'{nom} {ref} : {v} incomplet ({len(L[k])} heures)', flush=True); return None
    g, idx, alt, nx, ny = grille(nom, m); A = {k: np.full((len(H), ny * nx), np.nan, 'f4') for k in V}
    def un(q):
        k, h = q; f = grib(requete('GET', L[k][h]).content)
        if len(f) != 1 or f[0][1] != g: raise ValueError(f'{k} {h} : grille inattendue')
        A[k][h] = f[0][2][idx]
    with ThreadPoolExecutor(12) as p: list(p.map(un, [(k, h) for k in V for h in H]))
    # cumuls depuis le début du calcul → valeur de l'heure écoulée ; la première heure n'en a pas
    for k in ('mm', 'neige'): A[k][1:] = np.maximum(0, np.diff(A[k], axis=0)); A[k][0] = np.nan
    A['raf'][0] = np.nan; A['t'] -= 273.15; A['neige'] *= .7; A['raf'] *= 3.6; A['v'] = np.hypot(A.pop('u'), A.pop('w')) * 3.6
    A['iso'][(A['iso'] <= 0) | (A['iso'] > 6350)] = np.nan
    for k, bas, haut in (('t', -60, 50), ('mm', 0, 200), ('v', 0, 260), ('raf', 0, 350), ('nu', 0, 101)):
        x = A[k][1:]
        if not np.isfinite(x).all() or x.min() < bas or x.max() > haut: raise ValueError(f'{k} : valeurs impossibles, {np.nanmin(x)} à {np.nanmax(x)}')
    if A['t'].std() < .5 or A['v'].max() < 1: raise ValueError('champ plat')
    Q = {}
    for k in GR: q = np.clip(np.rint(CODE[k](np.nan_to_num(A[k]))), 0, 254).astype('u1'); q[~np.isfinite(A[k])] = VIDE; Q[k] = q.reshape(len(H), ny, nx)
    return A, Q, alt, nx, ny


def ecrit(sortie, nom, m, ref, Q, alt, nx, ny):
    B, r = m['b'], re.sub(r'\D', '', ref)[:10]; f = f'suisse-{nom}-{r}.bin'; D = f'{sortie}/site/{nom}-{r}'; os.makedirs(D, exist_ok=True); n = []
    with open(f'{sortie}/{f}', 'wb') as o:
        for y in range(0, ny, B):
            for x in range(0, nx, B):
                c = [np.clip(np.rint(alt[y:y + B, x:x + B]), 0, 9000).astype('<u2').tobytes()]
                for k in GR: a = Q[k][:, y:y + B, x:x + B].reshape(len(Q[k]), -1).T; c.append(np.diff(a, axis=1, prepend=np.zeros((len(a), 1), 'u1')).astype('u1').tobytes())
                b = zlib.compress(b''.join(c), 9); o.write(b); open(f'{D}/{len(n)}', 'wb').write(b); n.append(len(b))
    return dict(g=GR, ref=int(time.mktime(time.strptime(ref, '%Y-%m-%dT%H:%M:%SZ')) - time.timezone), f=f, d=f'{nom}-{r}', lon=m['z'][0], lat=m['z'][3], dx=m['dx'], dy=m['dy'], nx=nx, ny=ny, b=B, h=m['h'] + 1, n=n)


def montre(nom, A, alt, m, nx):
    for n, la, lo in (('Chamonix', 45.924, 6.869), ('Mont Blanc', 45.833, 6.865), ('Barre des Écrins', 44.922, 6.36), ('Grenoble', 45.19, 5.72)):
        x, y = round((lo - m['z'][0]) / m['dx']), round((m['z'][3] - la) / m['dy']); i = y * nx + x; print(f"  {n} {alt[y, x]:.0f} m :", ' | '.join(f"+{h} h {A['t'][h, i]:.1f}° vent {A['v'][h, i]:.0f} raf {A['raf'][h, i]:.0f} pluie {A['mm'][h, i]:.1f} neige {A['neige'][h, i]:.1f} iso {A['iso'][h, i]:.0f} base nuages {A['plaf'][h, i]:.0f}" for h in (3, 12, 24, 33)))


def principal(sortie, ancien=None):
    os.makedirs(sortie, exist_ok=True); M = {}; neuf = 0
    try: M = json.load(open(ancien))['modeles']
    except Exception: pass
    for nom, m in MOD.items():
        P = m['pas'] * 3600; t0 = int(time.time()) // P * P; vu = M.get(nom, {}).get('ref', 0) if M.get(nom, {}).get('g') == GR else 0
        for t in range(t0, t0 - 24 * 3600, -P):
            if t - vu < m['tous'] * 3600: print(nom, 'déjà à jour', flush=True); break
            ref = time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime(t)); d = time.time()
            try:
                r = lit(nom, m, ref)
                if not r: continue
                A, *q = r; M[nom] = ecrit(sortie, nom, m, ref, *q); neuf += 1; print(f"{nom} {ref} : {sum(M[nom]['n']) / 1e6:.1f} Mo, {len(M[nom]['n'])} blocs, {time.time() - d:.0f} s", flush=True); montre(nom, A, q[1], m, q[2]); break
            except Exception as e: print(f'::warning::MétéoSuisse {nom} {ref} : {type(e).__name__} {str(e)[:160]}', flush=True)
    if neuf: json.dump(dict(v=1, fait=int(time.time()), g=GR, modeles=M), open(f'{sortie}/suisse.json', 'w'), separators=(',', ':'))
    print('nouveaux :', neuf)


if __name__ == '__main__': principal(*sys.argv[1:])
