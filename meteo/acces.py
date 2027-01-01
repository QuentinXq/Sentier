"""Routes de montagne fermées. Usage : acces.py <dossier> <ancien acces.json>.

Deux origines, jamais confondues :
 f : fermetures annoncées en ce moment par les directions interdépartementales des routes (Bison Futé, données ouvertes)
 h : fermetures saisonnières habituelles notées dans OpenStreetMap (ODbL), relues une fois par semaine
Les routes départementales n'ont pas de source nationale en direct : l'appli le dit.
"""
import calendar, datetime as d, json, math, os, re, sys, time, xml.etree.ElementTree as E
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


def metres(a, b):
    k = math.cos(math.radians(a[1])) * 111320
    return math.hypot((a[0] - b[0]) * k, (a[1] - b[1]) * 110540)


def au_trait(p, l):
    """Distance en mètres d'un point à une ligne."""
    k, m = math.cos(math.radians(p[1])) * 111320, 1e9
    for a, b in zip(l, l[1:]):
        ax, ay, bx, by = (a[0] - p[0]) * k, (a[1] - p[1]) * 110540, (b[0] - p[0]) * k, (b[1] - p[1]) * 110540
        dx, dy = bx - ax, by - ay; n = dx * dx + dy * dy; u = max(0, min(1, -(ax * dx + ay * dy) / n)) if n else 0
        m = min(m, math.hypot(ax + u * dx, ay + u * dy))
    return m


def milieu(l):
    d = [metres(a, b) for a, b in zip(l, l[1:])]; r = sum(d) / 2
    for a, b, x in zip(l, l[1:], d):
        if r <= x and x: return [a[0] + (b[0] - a[0]) * r / x, a[1] + (b[1] - a[1]) * r / x]
        r -= x
    return l[len(l) // 2]


def doublee(ferme, ouvertes):
    """Vrai si la même route passe juste à côté sans fermer : à Chamonix, l'hiver, la D 1506 emprunte le paravalanche du Lavancher."""
    t, l = ferme; nom = t.get('ref') or t.get('name')
    if not nom or sum(metres(a, b) for a, b in zip(l, l[1:])) < 120: return False
    m = milieu(l); return any((u.get('ref') or u.get('name')) == nom and au_trait(m, g) < 45 for u, g in ouvertes)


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
        gr, k3 = '[highway~"^(primary|secondary|tertiary|unclassified)$"]', ('access', 'motor_vehicle', 'vehicle')
        q = '[out:json][timeout:80];(' + ''.join(f'way["{k}:conditional"~"no *@"]{gr}({b},{a},{e},{c});' for k in k3) + ')->.f;.f out tags geom 900;way(around.f:60)' + gr + ''.join(f'[!"{k}:conditional"]' for k in k3) + ';out tags geom 3000;'
        l = None
        for essai in range(3):
            try: r = requests.post('https://overpass-api.de/api/interpreter', data={'data': q}, headers=UA, timeout=90); r.raise_for_status(); l = r.json()['elements']; break
            except Exception as x: print('overpass', type(x).__name__, str(x)[:80]); time.sleep(20)
        if l is None: raise RuntimeError('OpenStreetMap muet')
        lig = [(w['tags'], [[x['lon'], x['lat']] for x in w['geometry']]) for w in l if w.get('geometry') and w.get('tags')]
        sais = lambda t: next((s for k in ('access', 'motor_vehicle', 'vehicle') if (s := saison(t.get(k + ':conditional', '')))), None)
        libres = [x for x in lig if not any(k.endswith(':conditional') for k in x[0])]
        for t, geo in lig:
            s = sais(t)
            if not s: continue
            if doublee((t, geo), libres): print('ÉCARTE, voie ouverte à côté :', t.get('ref') or t.get('name'), milieu(geo)); continue
            lo, la = milieu(geo)
            k = (t.get('ref') or t.get('name') or f'{la:.4f}'), round(la * 8), round(lo * 8)
            o.setdefault(k, {'r': t.get('ref', ''), 'n': t.get('name', ''), 's': s, 'p': [round(lo, 4), round(la, 4)]})
    if len(o) < 15: raise ValueError(f'{len(o)} routes seulement')
    return list(o.values())


def main(sortie, vieux):
    now = d.datetime.now(d.timezone.utc); os.makedirs(sortie, exist_ok=True)
    try: V = json.load(open(vieux))
    except Exception: V = {}
    neuf = V.get('hv') == 3  # 3 : sans les routes doublées par une voie ouverte
    x = {'v': 1, 'hv': V.get('hv'), 'lu': now.isoformat(timespec='seconds'), 'h': V.get('h', []), 'hlu': V.get('hlu')}
    if not neuf or not x['hlu'] or now - d.datetime.fromisoformat(x['hlu']) > d.timedelta(days=7):
        try: x['h'], x['hlu'], x['hv'] = habituel(), x['lu'], 3
        except Exception as e:
            if not neuf: x['h'] = [h for h in x['h'] if h['r'] != 'D 1506']
            print('::warning::fermetures habituelles :', type(e).__name__, str(e)[:120])
    r = requests.get('http://tipi.bison-fute.gouv.fr/bison-fute-ouvert/publicationsDIR/Evenementiel-DIR/grt/RRN/content.xml', headers=UA, timeout=60); r.raise_for_status()
    x['f'] = direct(r.content, now)
    json.dump(x, open(f'{sortie}/acces.json', 'w'), ensure_ascii=False, separators=(',', ':'))
    print(f"::notice::routes : {len(x['f'])} fermetures en cours, {len(x['h'])} saisonnières ;", ' | '.join(f["t"][:60] for f in x['f'][:6]))


if __name__ == '__main__': main(*sys.argv[1:3])
