"""Prévu la veille, mesuré le jour même : l'écart réel, par montagne. Usage : fiabilite.py <dossier> <ancien fiabilite.json>.

Mesures : données climatologiques horaires de Météo-France (Licence Ouverte), stations d'altitude, sans clé.
Prévisions : ce que chaque service annonçait 24 heures plus tôt, gardé par Open-Meteo (previous runs).
Une fois par jour. Température : chaque heure. Rafales : la plus forte de chaque journée UTC.
"""
import csv, datetime as d, gzip, io, json, os, re, statistics as S, sys, time
import requests
UA = {'User-Agent': 'Neve (https://neve-app.fr)'}; BASE = 'https://www.data.gouv.fr/api/1/datasets/donnees-climatologiques-de-base-horaires/'
# nom, altitude minimale des stations, départements
ZONES = {'alpn': ('Alpes du Nord', 1000, ['73', '74', '38']), 'alps': ('Alpes du Sud', 1000, ['04', '05', '06']), 'pyr': ('Pyrénées', 1000, ['64', '65', '31', '09', '66']), 'corse': ('Corse', 700, ['20', '2A', '2B']), 'mc': ('Massif central', 850, ['63', '15', '43', '48', '07']), 'jura': ('Jura', 800, ['01', '39', '25']), 'vos': ('Vosges', 700, ['88', '68'])}
MOD = {'meteofrance_seamless': 'Météo-France', 'icon_seamless': 'DWD (Allemagne)', 'ecmwf_ifs025': 'ECMWF (Europe)', 'gfs_seamless': 'NOAA (États-Unis)'}; JOURS = 14


def f(v):
    try: return float(v)
    except (TypeError, ValueError): return None


def mesures(u, zmin, deb):
    o = {}; b = requests.get(u, headers=UA, timeout=60); b.raise_for_status(); c = b.content; c = gzip.decompress(c) if c[:2] == b'\x1f\x8b' else c
    for x in csv.DictReader(io.StringIO(c.decode('utf-8', 'replace')), delimiter=';'):
        t = x.get('AAAAMMJJHH', '')
        if t < deb or (f(x.get('ALTI')) or 0) < zmin: continue
        s = o.setdefault(x['NUM_POSTE'].strip(), {'n': x['NOM_USUEL'].strip(), 'p': [f(x['LON']), f(x['LAT'])], 'z': f(x['ALTI']), 't': {}, 'r': {}}); h = f'{t[:4]}-{t[4:6]}-{t[6:8]}T{t[8:10]}:00'
        # une valeur signalée douteuse par Météo-France (code 2) est écartée
        if f(x.get('T')) is not None and x.get('QT', '').strip() != '2': s['t'][h] = f(x['T'])
        r = f(x.get('FXI')) if f(x.get('FXI')) is not None else f(x.get('FXY'))
        if r is not None and x.get('QFXI', '').strip() != '2': s['r'][h] = r * 3.6
    return [s for s in o.values() if len(s['t']) >= 72 or len(s['r']) >= 72]


def prevus(l, a, b):
    o = []
    for i in range(0, len(l), 10):
        g = l[i:i + 10]; q = {'latitude': ','.join(f"{s['p'][1]:.4f}" for s in g), 'longitude': ','.join(f"{s['p'][0]:.4f}" for s in g), 'elevation': ','.join(str(round(s['z'])) for s in g), 'hourly': 'temperature_2m_previous_day1,wind_gusts_10m_previous_day1', 'models': ','.join(MOD), 'start_date': a, 'end_date': b, 'timezone': 'GMT'}
        for k in range(5):
            try: r = requests.get('https://previous-runs-api.open-meteo.com/v1/forecast', params=q, headers=UA, timeout=90)
            except requests.RequestException: r = None
            if r is not None and r.status_code == 200: break
            time.sleep(15 * (k + 1))
        if r is None: raise RuntimeError('pas de réponse')
        r.raise_for_status(); j = r.json(); o += j if isinstance(j, list) else [j]; time.sleep(1)
    return o


def juge(l, P):
    """Écarts d'une zone : par service, puis selon la règle de Névé (température du milieu, rafale la plus forte)."""
    T, R = {n: [] for n in [*MOD.values(), 'nev']}, {n: [] for n in [*MOD.values(), 'nev']}; nt = nr = 0; js = set()
    for s, j in zip(l, P):
        h = j['hourly']; ix = {t: i for i, t in enumerate(h['time'])}; t = {n: h.get(f'temperature_2m_previous_day1_{m}') or [] for m, n in MOD.items()}; g = {n: h.get(f'wind_gusts_10m_previous_day1_{m}') or [] for m, n in MOD.items()}; a = 0
        for k, v in s['t'].items():
            i = ix.get(k)
            if i is None: continue
            p = {n: x[i] for n, x in t.items() if i < len(x) and x[i] is not None}
            if len(p) < 2: continue
            for n, x in p.items(): T[n].append(x - v)
            T['nev'].append(S.median(p.values()) - v); a = 1; js.add(k[:10])
        nt += a; a = 0
        for jour in {k[:10] for k in s['r']}:
            hs = [k for k in s['r'] if k[:10] == jour and k in ix]
            if len(hs) < 20: continue
            v = max(s['r'][k] for k in hs); p = {}
            for n, x in g.items():
                y = [x[ix[k]] for k in hs if ix[k] < len(x) and x[ix[k]] is not None]
                if len(y) == len(hs): p[n] = max(y)
            if len(p) < 2: continue
            for n, x in p.items(): R[n].append((x, v))
            R['nev'].append((max(p.values()), v)); a = 1; js.add(jour)
        nr += a
    def bt(e): return [round(S.mean(abs(x) for x in e), 1), round(S.mean(e), 1), len(e)] if len(e) >= 100 else None
    # [écart moyen, journées dépassées de plus de 20 km/h, journées comparées, journées où il a soufflé à 60 ou plus, dont annoncées à 50 ou plus]
    def br(e): return [round(S.mean(abs(a - b) for a, b in e)), sum(b > a + 20 for a, b in e), len(e), sum(b >= 60 for a, b in e), sum(b >= 60 and a >= 50 for a, b in e)] if len(e) >= 20 else None
    return {'nt': nt, 'nr': nr, 'j': len(js), 't': {n: x for n, e in T.items() if (x := bt(e))}, 'r': {n: x for n, e in R.items() if (x := br(e))}}


def main(sortie, vieux):
    now = d.datetime.now(d.timezone.utc)
    try: V = json.load(open(vieux))
    except Exception: V = {}
    if V.get('lu') and len(V.get('z', {})) == len(ZONES) and now - d.datetime.fromisoformat(V['lu']) < d.timedelta(hours=20): print('fiabilité déjà calculée aujourd’hui'); os.makedirs(sortie, exist_ok=True); json.dump(V, open(f'{sortie}/fiabilite.json', 'w'), ensure_ascii=False, separators=(',', ':')); return
    fin = (now - d.timedelta(days=1)).date(); deb = fin - d.timedelta(days=JOURS - 1)
    j = requests.get(BASE, headers=UA, timeout=60).json(); U = {}
    for r in j['resources']:
        m = re.match(r'HOR_departement_(\w\w)_periode_(\d{4})-(\d{4})$', r['title'])
        if m and int(m[3]) >= fin.year: U.setdefault(m[1], []).append((int(m[3]), r['url']))
    # chaque zone est écrite dès qu'elle est prête : un service lent ne fait pas perdre le reste. Une zone déjà à jour n'est pas refaite.
    o = {k: x for k, x in (V.get('z') or {}).items() if x.get('a', '') >= str(fin - d.timedelta(days=5))}; os.makedirs(sortie, exist_ok=True)
    def ecrit(): json.dump({'v': 1, 'lu': now.isoformat(timespec='seconds'), 'de': str(deb), 'a': str(fin), 'z': o}, open(f'{sortie}/fiabilite.json', 'w'), ensure_ascii=False, separators=(',', ':'))
    for k, (nom, zmin, deps) in ZONES.items():
        if o.get(k, {}).get('a') == str(fin): continue
        l = []
        for x in deps:
            for _, u in sorted(U.get(x, []))[-1:]:
                try: l += mesures(u, zmin, deb.strftime('%Y%m%d00'))
                except Exception as e: print(f'::warning::mesures {x} : {type(e).__name__} {str(e)[:80]}')
        if not l: print(nom, 'sans mesures'); continue
        try: o[k] = {'nom': nom, 'zmin': zmin, 'de': str(deb), 'a': str(fin), **juge(l, prevus(l, str(deb), str(fin)))}; ecrit(); print('::notice::' + nom, len(l), 'stations', json.dumps(o[k], ensure_ascii=False))
        except Exception as e: print(f'::warning::{nom} : {type(e).__name__} {str(e)[:120]}')
    if not o: raise SystemExit('aucune zone')
    ecrit()


if __name__ == '__main__': main(*sys.argv[1:3])
