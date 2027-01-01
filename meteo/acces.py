"""Routes de montagne fermées. Usage : acces.py <dossier> <ancien acces.json>.

Deux origines, jamais confondues :
 f : fermetures annoncées en ce moment par les directions interdépartementales des routes (Bison Futé, données ouvertes)
 h : fermetures saisonnières habituelles notées dans OpenStreetMap (ODbL), relues une fois par semaine
Les routes départementales n'ont pas de source nationale en direct : l'appli le dit.
"""
import calendar, datetime as d, json, os, re, sys, time, xml.etree.ElementTree as E
import requests
UA = {'User-Agent': 'Neve (https://neve-app.fr)'}
# ouest, sud, est, nord
MASSIFS = [(5.6, 43.6, 7.8, 46.5), (-1.6, 42.3, 3.1, 43.3), (8.5, 41.3, 9.6, 43.1), (5.5, 46.1, 7.1, 47.5), (6.7, 47.7, 7.5, 48.6), (2.3, 44.0, 4.7, 46.0)]
dans = lambda lo, la: any(a <= lo <= c and b <= la <= e for a, b, c, e in MASSIFS)
loc = lambda t: t.rsplit('}', 1)[-1]


def direct(xml, now):
    o, n = [], 0
    for s in E.fromstring(xml).iter():
        if loc(s.tag) != 'situation': continue
        n += 1
        for r in s:
            if loc(r.tag) != 'situationRecord': continue
            v, com = {}, []
            for x in r.iter():
                k, t = loc(x.tag), (x.text or '').strip()
                if k == 'comment': com.append(' '.join((y.text or '').strip() for y in x.iter() if loc(y.tag) == 'value'))
                elif t and k not in v: v[k] = t
            if 'latitude' not in v or not dans(float(v['longitude']), float(v['latitude'])): continue
            dit = re.sub(r'\s+', ' ', com[0]).strip() if com else ''
            # une voie fermée ou une bretelle n'empêche pas de passer
            if not (v.get('roadOrCarriagewayOrLaneManagementType') == 'roadClosed' or re.search(r'\bcol\b.*\bferm', dit, re.I)): continue
            if re.search(r'\b\d+([.,]\d)? ?t(onnes)?\b', dit) and not re.search('ferm', dit, re.I): continue  # interdit aux camions seulement
            a, b = (d.datetime.fromisoformat(v[k].replace('Z', '+00:00')) if k in v else None for k in ('overallStartTime', 'overallEndTime'))
            if a and a > now or b and b < now: continue
            o.append({'p': [round(float(v['longitude']), 4), round(float(v['latitude']), 4)], 't': dit[:260], 'r': v.get('roadNumber', ''), 'a': a.isoformat() if a else None, 'b': b.isoformat() if b else None})
    if n < 50: raise ValueError(f'{n} évènements seulement')
    vus, u = set(), []
    for x in sorted(o, key=lambda x: -len(x['t'])):
        k = (round(x['p'][0], 2), round(x['p'][1], 2))
        if k not in vus: vus.add(k); u.append(x)
    return u


def altitudes(l):
    """Altitude de chaque point, relief Copernicus par Open-Meteo ; None si le service ne répond pas."""
    o = []
    for i in range(0, len(l), 90):
        q = l[i:i + 90]
        try: r = requests.get('https://api.open-meteo.com/v1/elevation', params={'latitude': ','.join(str(p[1]) for p in q), 'longitude': ','.join(str(p[0]) for p in q)}, headers=UA, timeout=60); r.raise_for_status(); o += r.json()['elevation']
        except Exception as x: print('altitudes', type(x).__name__, str(x)[:80]); o += [None] * len(q)
    return o


# Une grande route qui ferme tout l'hiver passe un col. Plus bas, c'est une erreur de saisie ou une déviation : la D 1506 de Chamonix à Argentière reste ouverte.
# Sans altitude, une grande route n'est pas annoncée fermée.
PLANCHER = {'primary': 1500, 'secondary': 900}
def plausible(h, z): return h not in PLANCHER or z is not None and z >= PLANCHER[h]


M = {m: i for i, m in enumerate('Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(), 1)}
def saison(c):
    """« no @ (Nov-May) » -> [11, 1, 5, 31] ; None si ce n'est pas une saison simple."""
    m = re.fullmatch(r'no\s*@\s*\(?\s*(.+?)\s*\)?', c.strip())
    if not m: return None
    t = m.group(1); j = r'(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\w*(?:\s+(\d{1,2}))?'
    x = re.fullmatch(j + r'\s*-\s*' + j, t)
    if x: a, b, e, f = x.groups(); o = [M[a], int(b or 1), M[e], int(f or calendar.monthrange(2027, M[e])[1])]
    else:
        x = re.fullmatch(r'week (\d+)\s*-\s*(\d+)', t)
        if not x: return None
        a, e = d.date.fromisocalendar(2026, int(x[1]), 1), d.date.fromisocalendar(2027, int(x[2]), 7); o = [a.month, a.day, e.month, e.day]
    return o if o[0] > o[2] or o[0] <= 3 and o[2] <= 6 else None  # une fermeture d'hiver, pas une piétonnisation d'été


def habituel():
    o = {}
    for a, b, c, e in MASSIFS:
        q = '[out:json][timeout:60];(' + ''.join(f'way["{k}:conditional"~"no *@"][highway~"^(primary|secondary|tertiary|unclassified)$"]({b},{a},{e},{c});' for k in ('access', 'motor_vehicle', 'vehicle')) + ');out tags center 900;'
        l = None
        for essai in range(3):
            try: r = requests.post('https://overpass-api.de/api/interpreter', data={'data': q}, headers=UA, timeout=90); r.raise_for_status(); l = r.json()['elements']; break
            except Exception as x: print('overpass', type(x).__name__, str(x)[:80]); time.sleep(20)
        if l is None: raise RuntimeError('OpenStreetMap muet')
        for w in l:
            t = w['tags']; s = next((s for k in ('access', 'motor_vehicle', 'vehicle') if (s := saison(t.get(k + ':conditional', '')))), None)
            if not s: continue
            k = (t.get('ref') or t.get('name') or str(w['id'])), round(w['center']['lat'] * 8), round(w['center']['lon'] * 8)
            o.setdefault(k, {'r': t.get('ref', ''), 'n': t.get('name', ''), 's': s, 'k': t.get('highway'), 'c': next(v for c, v in t.items() if c.endswith(':conditional') and saison(v)), 'w': w['id'], 'p': [round(w['center']['lon'], 4), round(w['center']['lat'], 4)]})
    if len(o) < 15: raise ValueError(f'{len(o)} routes seulement')
    l, g = list(o.values()), []
    for x, z in zip(l, altitudes([x['p'] for x in l])):
        k, c, w = x.pop('k'), x.pop('c'), x.pop('w')
        if k in PLANCHER: print(('garde ' if plausible(k, z) else 'ÉCARTE'), k, x['r'] or x['n'], x['p'], z, 'm,', c, f'way/{w}')
        if plausible(k, z): g.append(x)
    print(f'::notice::{len(l) - len(g)} fermetures habituelles invraisemblables écartées sur {len(l)}')
    return g


def main(sortie, vieux):
    now = d.datetime.now(d.timezone.utc); os.makedirs(sortie, exist_ok=True)
    try: V = json.load(open(vieux))
    except Exception: V = {}
    neuf = V.get('hv') == 2  # 2 : grandes routes vérifiées par l'altitude
    x = {'v': 1, 'hv': V.get('hv'), 'lu': now.isoformat(timespec='seconds'), 'h': V.get('h', []), 'hlu': V.get('hlu')}
    if not neuf or not x['hlu'] or now - d.datetime.fromisoformat(x['hlu']) > d.timedelta(days=7):
        try: x['h'], x['hlu'], x['hv'] = habituel(), x['lu'], 2
        except Exception as e:
            if not neuf: x['h'] = [h for h in x['h'] if h['r'] != 'D 1506']
            print('::warning::fermetures habituelles :', type(e).__name__, str(e)[:120])
    r = requests.get('http://tipi.bison-fute.gouv.fr/bison-fute-ouvert/publicationsDIR/Evenementiel-DIR/grt/RRN/content.xml', headers=UA, timeout=60); r.raise_for_status()
    x['f'] = direct(r.content, now)
    json.dump(x, open(f'{sortie}/acces.json', 'w'), ensure_ascii=False, separators=(',', ':'))
    print(f"::notice::routes : {len(x['f'])} fermetures en cours, {len(x['h'])} saisonnières ;", ' | '.join(f["t"][:60] for f in x['f'][:6]))


if __name__ == '__main__': main(*sys.argv[1:3])
