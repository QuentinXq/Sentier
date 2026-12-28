"""Mesures des stations et radar de pluie de Météo-France, réduits pour l'appli. Usage : terrain.py <dossier>.

observations.json : dernière heure complète, stations de métropole. radar.json : lame d'eau de cinq minutes,
ramenée à une grille de 0,02° (environ 2 km) en gardant la valeur la plus forte de chaque case.
"""
import base64, csv, datetime as d, io, json, os, sys
import numpy as np
import alertes as A
LON0, LAT0, PAS, W, H = -5.6, 51.6, .02, 780, 530  # coin nord-ouest


def maintenant(): return d.datetime.now(d.timezone.utc)


def nombre(v, k=1, a=0, n=0):
    try: x = float(v) * k + a
    except (TypeError, ValueError): return None
    return (round(x, n) if n else round(x)) if x == x else None


def tableau(r): return list(csv.DictReader(io.StringIO(r.text), delimiter=';'))


def fiches():
    """{ identifiant : [nom, altitude] }"""
    for c in ('DPPaquetObs/v2/liste-stations', 'DPObs/v2/liste-stations'):
        try: r = A.lit(c)
        except (A.Refus, RuntimeError): continue
        if r is None: continue
        o = {}
        for x in tableau(r):
            x = {(k or '').lower().strip('\ufeff'): v for k, v in x.items()}; i = (x.get('id_station') or '').zfill(8)
            if x.get('nom_usuel'): o[i] = [x['nom_usuel'].strip(), nombre(x.get('altitude'))]
        if len(o) > 500: return o
    raise RuntimeError('liste des stations vide')


def observations():
    h = maintenant().replace(minute=0, second=0, microsecond=0); l = []
    for k in range(3):
        t = h - d.timedelta(hours=k); r = A.lit('DPPaquetObs/v2/paquet/stations/horaire', date=t.strftime('%Y-%m-%dT%H:%M:%SZ'), format='csv')
        l = tableau(r) if r is not None else []
        if len(l) > 500: break  # l'heure est complète
    if len(l) <= 500: raise RuntimeError(f'{len(l)} stations seulement')
    F, o = fiches(), []
    for x in l:
        la, lo, i = nombre(x['lat'], n=3), nombre(x['lon'], n=3), x['geo_id_insee'].zfill(8); f = F.get(i)
        if la is None or lo is None or not (41 < la < 51.6 and -5.6 < lo < 10) or not f: continue
        v = [nombre(x.get('t'), 1, -273.15, 1), nombre(x.get('ff'), 3.6), nombre(x.get('fxy') or x.get('raf'), 3.6), nombre(x.get('dd')), nombre(x.get('rr1'), n=1), nombre(x.get('sss'), 100), nombre(x.get('u'))]
        raf = nombre(x.get('raf') or x.get('fxi'), 3.6)  # rafale la plus forte de l'heure
        if raf is not None: v[2] = raf
        if any(q is not None for q in v[:3]): o.append([i, f[0], la, lo, f[1], *v])
    return {'t': t.isoformat(), 'c': ['id', 'nom', 'lat', 'lon', 'alt', 't', 'ff', 'raf', 'dd', 'rr', 'sss', 'u'], 's': o}, f"{len(o)} stations à {t:%Hh} UTC, {sum(x[7] is not None for x in o)} rafales, {sum(x[10] is not None for x in o)} hauteurs de neige, exemple {next((x for x in o if (x[4] or 0) > 1800), None)}"


def reduit(v, gain, vide, sec, inverse, direct):
    """Grille native -> grille de l'appli. 0 sec, 1 à 250 : demi-mm/h, 255 : pas de mesure."""
    j, i = np.nonzero((v != vide) & (v != sec) & (v * gain * 12 >= .3)); lo, la = inverse(i, j); o = np.zeros((H, W), np.uint8)
    x, y = np.floor((lo - LON0) / PAS).astype(int), np.floor((LAT0 - la) / PAS).astype(int); k = (x >= 0) & (x < W) & (y >= 0) & (y < H)
    np.maximum.at(o, (y[k], x[k]), np.clip(np.ceil(v[j[k], i[k]] * gain * 12 * 2), 1, 250).astype(np.uint8))
    X, Y = np.meshgrid(LON0 + (np.arange(W) + .5) * PAS, LAT0 - (np.arange(H) + .5) * PAS); a, b = direct(X, Y); a, b = np.floor(a).astype(int), np.floor(b).astype(int)
    dans = (a >= 0) & (a < v.shape[1]) & (b >= 0) & (b < v.shape[0]); muet = ~dans; muet[dans] = v[b[dans], a[dans]] == vide; o[muet & (o == 0)] = 255
    return o


def radar():
    import cv2, h5py, pyproj
    f = h5py.File(io.BytesIO(A.lit('DPRadar/v1/mosaiques/METROPOLE/observations/LAME_D_EAU/produit', maille=500).content))
    w = f['where'].attrs if 'where' in f else f['dataset1/where'].attrs; q = f['dataset1/data1/what'].attrs; e = f['dataset1/what'].attrs; tx = lambda s: s.decode() if isinstance(s, bytes) else str(s)
    if tx(q['quantity']) != 'ACRR': raise ValueError('grandeur inattendue')
    t = d.datetime.strptime(tx(e['enddate']) + tx(e['endtime']), '%Y%m%d%H%M%S').replace(tzinfo=d.timezone.utc); P = pyproj.Proj(tx(w['projdef'])); x0, y0 = P(float(w['UL_lon']), float(w['UL_lat'])); sx, sy = float(w['xscale']), float(w['yscale'])
    v = f['dataset1/data1/data'][:]
    def direct(lo, la): x, y = P(lo, la); return (x - x0) / sx, (y0 - y) / sy
    # contrôle : le coin sud-est annoncé doit tomber au bout de la grille
    a, b = direct(float(w['LR_lon']), float(w['LR_lat']))
    if abs(a - v.shape[1]) > 4 or abs(b - v.shape[0]) > 4: raise ValueError(f'grille décalée : {a:.1f} {b:.1f} pour {v.shape}')
    o = reduit(v, float(q['gain']), q['nodata'], q['undetect'], lambda i, j: P(x0 + (i + .5) * sx, y0 - (j + .5) * sy, inverse=True), direct)
    ok, png = cv2.imencode('.png', o)
    return {'t': t.isoformat(), 'w': W, 'h': H, 'lon0': LON0, 'lat0': LAT0, 'pas': PAS, 'png': base64.b64encode(png.tobytes()).decode()}, f"radar de {t:%Hh%M} UTC, {tx(w['projdef'])}, pluie sur {100 * np.mean((o > 0) & (o < 255)):.1f} %, sans mesure {100 * np.mean(o == 255):.0f} %, plus fort {o[o < 255].max() / 2} mm/h, {len(png) // 1024} Ko"


def main(sortie):
    if not os.environ.get('METEOFRANCE_CLE', '').strip(): return 1
    A.TETE.update(A.cle(False)); os.makedirs(sortie, exist_ok=True); ko = 0
    for nom, f in (('observations', observations), ('radar', radar)):
        try:
            x, dit = f(); json.dump({'v': 1, 'lu': maintenant().isoformat(timespec='seconds'), **x}, open(f'{sortie}/{nom}.json', 'w'), ensure_ascii=False, separators=(',', ':')); print('::notice::' + dit.replace('%', '%25'))
        except Exception as e: ko = 1; print(f'::warning::{nom} : {type(e).__name__} {str(e)[:200]}')
    return ko


if __name__ == '__main__': sys.exit(main(sys.argv[1]))
