"""Stations automatiques suisses (réseau IMIS), lues chez l'institut des avalanches SLF, sans clé. Usage : slf.py <dossier>.

Écrit suisse-obs.json. Données SLF, licence CC BY 4.0. Vent en m/s chez eux, en km/h ici. La neige fraîche n'est pas mesurée
mais calculée par le SLF (modèle SNOWPACK) à partir de la hauteur de neige.
"""
import datetime as d, json, os, sys
import requests
API = 'https://measurement-api.slf.ch/public/api/imis/'


def lit(c): r = requests.get(API + c, timeout=60, headers={'User-Agent': 'Neve (https://neve-app.fr)'}); r.raise_for_status(); return r.json()


def heure(s):
    t = d.datetime.fromisoformat(s.replace('Z', '+00:00')); return t if t.tzinfo else t.replace(tzinfo=d.timezone.utc)


def prepare(S, M, N, now):
    """Dernière mesure de chaque station, si elle a moins de trois heures et reste plausible."""
    der, neuf, o = {}, {}, []
    for m in M:
        if m.get('TA_30MIN_MEAN') is None and m.get('VW_30MIN_MEAN') is None and m.get('HS') is None: continue
        if m['station_code'] not in der or m['measure_date'] > der[m['station_code']]['measure_date']: der[m['station_code']] = m
    for x in N:
        if x['station_code'] not in neuf or x['measure_date'] > neuf[x['station_code']]['measure_date']: neuf[x['station_code']] = x
    v = lambda m, k, a, b, g=1, n=0: None if m.get(k) is None or not a <= m[k] <= b else round(m[k] * g, n) + 0. if n else round(m[k] * g)
    for s in S:
        m = der.get(s['code'])
        if not m or not d.timedelta(0) <= now - heure(m['measure_date']) + d.timedelta(minutes=5) < d.timedelta(hours=3): continue
        f = neuf.get(s['code'], {}); hn = v(f, 'HN_1D', 0, 200) if f and now - heure(f['measure_date']) < d.timedelta(hours=36) else None
        l = [v(m, 'TA_30MIN_MEAN', -45, 40, n=1), v(m, 'VW_30MIN_MEAN', 0, 80, 3.6), v(m, 'VW_30MIN_MAX', 0, 100, 3.6), v(m, 'DW_30MIN_MEAN', 0, 360), None, v(m, 'HS', 0, 900), v(m, 'RH_30MIN_MEAN', 0, 100)]
        # un anémomètre pris dans la glace reste à zéro : un vent nul n'est pas annoncé comme mesuré
        if l[2] == 0: l[1] = l[2] = None
        if any(q is not None for q in (l[0], l[2], l[5])): o.append([s['code'], s['label'], round(s['lat'], 3), round(s['lon'], 3), round(s['elevation']), *l, heure(m['measure_date']).strftime('%Y-%m-%dT%H:%M:%SZ'), hn])
    return o


def main(sortie):
    now = d.datetime.now(d.timezone.utc); os.makedirs(sortie, exist_ok=True); S, M = lit('stations'), lit('measurements')
    try: N = lit('daily-snow')
    except Exception as e: N = []; print('::warning::Neige fraîche SLF :', type(e).__name__)
    o = prepare(S, M, N, now)
    if len(o) < 80: raise SystemExit(f'::warning::{len(o)} stations suisses seulement')
    t = max(x[12] for x in o); json.dump({'v': 1, 'lu': now.isoformat(timespec='seconds'), 't': t, 'c': ['id', 'nom', 'lat', 'lon', 'alt', 't', 'ff', 'raf', 'dd', 'rr', 'sss', 'u', 'h', 'neuf'], 's': o}, open(f'{sortie}/suisse-obs.json', 'w'), ensure_ascii=False, separators=(',', ':'))
    print(f'::notice::{len(o)} stations suisses, {sum(x[7] is not None for x in o)} vents, {sum(x[10] is not None for x in o)} hauteurs de neige, dernière mesure {t}')


if __name__ == '__main__': main(sys.argv[1])
