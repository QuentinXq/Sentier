"""Compare les images fabriquées aux prévisions de l'API Open-Meteo, au même endroit et à la même heure."""
import json, sys, urllib.request, cv2, numpy as np
D = sys.argv[1]; I = json.load(open(D + '/index.json'))
P = [('Chamonix', 45.92, 6.87), ('Cagire', 42.95, .71), ('Corte', 42.31, 9.15), ('Zermatt', 46.02, 7.75), ('Brest', 48.39, -4.49), ('Nice', 43.70, 7.27)]
car = lambda h: (lambda q: (q / 254.) ** 2 * h)
DEC = {'vent': lambda q: q * .4 - 50.8, 'rafales': lambda q: q * .4, 'temp': lambda q: q * .4 - 50, 'neige': car(6), 'chute': car(15), 'pluie': car(60), 'nuages': lambda q: q * .5, 'etages': lambda q: q * .5, 'uv': lambda q: q * .1}
API = {'vent': 'wind_speed_10m,wind_direction_10m', 'rafales': 'wind_gusts_10m', 'temp': 'temperature_2m', 'neige': 'snow_depth', 'chute': 'snowfall', 'pluie': 'precipitation', 'nuages': 'cloud_cover', 'etages': 'cloud_cover_low', 'uv': 'uv_index'}
NOM = {'dwd_icon_eu_native': 'dwd_icon_eu', 'ncep_gfs013': 'ncep_gfs013', 'ncep_gfs025': 'ncep_gfs025'}
def lit(m, c, it, la, lo):
    x, y = round((lo - m['lon']) / m['dx']), round((m['lat'] - la) / m['dy']); L = m['couches'][c]; nb = -(-m['nx'] // m['bloc']); nh = -(-m['ny'] // m['bloc']); k = it * nb * nh + y // m['bloc'] * nb + x // m['bloc']
    with open(D + '/' + L['f'], 'rb') as f: f.seek(sum(L['n'][:k])); b = f.read(L['n'][k])
    a = cv2.imdecode(np.frombuffer(b, 'u1'), cv2.IMREAD_UNCHANGED)[y % m['bloc'], x % m['bloc']]
    return DEC[c](np.array(a, 'f8'))
P0 = P
for nom, m in I['modeles'].items():
    P = [(n, m['lat'] - round((m['lat'] - la) / m['dy']) * m['dy'], m['lon'] + round((lo - m['lon']) / m['dx']) * m['dx']) for n, la, lo in P0]
    v = ','.join(API[c] for c in m['couches'])
    u = 'https://api.open-meteo.com/v1/forecast?latitude=' + ','.join(f'{p[1]:.5f}' for p in P) + '&longitude=' + ','.join(f'{p[2]:.5f}' for p in P) + '&elevation=' + ','.join(['nan'] * len(P)) + f'&hourly={v}&models={NOM.get(nom, nom)}&timeformat=unixtime&wind_speed_unit=ms&forecast_days=3&cell_selection=nearest'
    try: J = json.load(urllib.request.urlopen(u, timeout=40))
    except Exception as e: print(nom, 'API', e, getattr(e, 'read', lambda: b'')()[:200]); continue
    for c, L in m['couches'].items():
        E = []; ex = ''
        for (n, la, lo), j in zip(P, J):
            h = j['hourly']; ti = {t: i for i, t in enumerate(h['time'])}
            for it, t in enumerate(L['t']):
                if t not in ti or it % 3 or it > 45: continue
                try: a = lit(m, c, it, la, lo)
                except IndexError: continue
                if c == 'vent':
                    s, d = h['wind_speed_10m'][ti[t]], h['wind_direction_10m'][ti[t]]
                    if s is None: continue
                    r = np.radians(d); e = np.hypot(a[2] + s * np.sin(r), a[1] + s * np.cos(r)); w = f'{a[2]:.1f}/{a[1]:.1f} contre {-s*np.sin(r):.1f}/{-s*np.cos(r):.1f}'
                else:
                    s = h[API[c]][ti[t]]
                    if s is None: continue
                    if c == 'etages': a = a[2]
                    e = abs(float(a) - s); w = f'{float(a):.2f} contre {s}'
                E.append(e)
                if it in (6, 9) and n in ('Chamonix', 'Corte', 'Brest'): ex += f' | {n} {w}'
        print(f'{nom} {c} : {len(E)} valeurs, écart moyen {np.mean(E) if E else -1:.2f}, 90 % sous {np.quantile(E, .9) if E else -1:.2f}, max {max(E) if E else -1:.2f}{ex}')
