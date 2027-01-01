"""Vigilance et bulletins d'avalanche, lus chez Météo-France avec la clé du dépôt (secret METEOFRANCE_CLE).

Usage : alertes.py <dossier>. Écrit vigilance.json et avalanche.json, seulement si la réponse est complète :
en cas de panne l'ancien fichier reste en ligne, et l'appli voit à son heure de lecture (« lu ») qu'il a vieilli.
"""
import base64, csv, datetime as d, io, json, os, re, sys, time, xml.etree.ElementTree as E
import requests
from zoneinfo import ZoneInfo
API = 'https://public-api.meteofrance.fr/public/'
PM = {1: 'neige fraîche', 2: 'neige soufflée', 3: 'couche fragile persistante', 4: 'neige humide', 5: 'avalanches de fond'}


class Refus(Exception): pass


TETE = {}
def cle(dit=True):
    """La clé peut être une « API Key », un jeton ou l'identifiant de l'application : on reconnaît laquelle, sans rien en écrire."""
    c = os.environ['METEOFRANCE_CLE'].strip().strip('\'"').strip(); c = re.sub(r'(?i)^(apikey|authorization)\s*:\s*', '', c); c = re.sub(r'(?i)^(basic|bearer)\s+', '', c); c = re.sub(r'\s+', '', c)
    try:
        q = c.split('.')[1]; q = json.loads(base64.b64decode(q + '=' * (-len(q) % 4), altchars=b'-_')) if c.count('.') == 2 else None
    except Exception: q = None
    if isinstance(q, dict):
        fin = q.get('exp'); dit and print('::notice::Forme : API Key ou jeton,', 'périmé' if fin and fin < time.time() else 'en cours de validité' if fin else 'sans date de fin', '; abonnements :', ', '.join(sorted(f"{a.get('name')} {a.get('version')}" for a in q.get('subscribedAPIs') or [])) or 'aucun indiqué')
        return {'apikey': c} if 'subscribedAPIs' in q else {'Authorization': 'Bearer ' + c}
    try: r = requests.post('https://portail-api.meteofrance.fr/token', data={'grant_type': 'client_credentials'}, headers={'Authorization': 'Basic ' + c}, timeout=30); j = r.json().get('access_token') if r.status_code == 200 else None
    except Exception: r = j = None
    if j: print('::notice::Forme : identifiant de l’application, jeton obtenu'); return {'Authorization': 'Bearer ' + j}
    if c.startswith('eyJ') and c.count('.') < 2: print('::warning::La clé est coupée : il manque un morceau après un point.')
    n = len(c); print('::notice::Aspect :', 'commence comme une API Key' if c.startswith('eyJ') else 'ne commence pas par eyJ', f'; {c.count(".")} point(s) sur 2 ;', 'courte (moins de 100 signes)' if n < 100 else 'moyenne (100 à 600 signes)' if n < 600 else 'longue (plus de 600 signes)')
    print('::notice::Forme : non reconnue, ni API Key ni identifiant d’application (réponse', r.status_code if r is not None else 'aucune', ')'); return {'apikey': c}


def lit(chemin, **q):
    for essai in range(3):
        try: r = requests.get(API + chemin, params=q, headers={**TETE, 'accept': '*/*'}, timeout=30)
        except requests.RequestException as e: r = None; mot = type(e).__name__  # jamais le détail : le journal est public
        if r is not None:
            if r.status_code == 200: return r
            mot = f'réponse {r.status_code}'
            if r.status_code in (401, 403): raise Refus(mot)
            if r.status_code == 404: return None
        time.sleep(5 * (essai + 1))
    raise RuntimeError(mot)


def vigilance(j):
    """{ emis, d: { département: [[phénomène, couleur, début, fin]] } } ; les verts sont comptés, pas listés."""
    p = j['product']; o, vus = {}, set()
    for x in p['periods']:
        for m in x['timelaps']['domain_ids']:
            n = str(m['domain_id']); n, cote = (n[:2], True) if re.fullmatch(r'(\d\d|2[AB])10', n) else (n, False)
            if not re.fullmatch(r'\d\d|2[AB]', n): continue
            if not cote: vus.add((x['echeance'], n))
            for f in m.get('phenomenon_items', []):
                t = f.get('timelaps_items') or [{'begin_time': x['begin_validity_time'], 'end_time': x['end_validity_time'], 'color_id': f['phenomenon_max_color_id']}]
                for y in t:
                    if int(y['color_id']) >= 2: o.setdefault(n, []).append([int(f['phenomenon_id']), int(y['color_id']), y['begin_time'], y['end_time']])
    if len({n for e, n in vus if e == 'J'}) < 96: raise ValueError(f'{len(vus)} départements lus seulement')
    return {'emis': p['update_time'], 'n': 96, 'd': o}


def bra(xml):
    r = E.fromstring(xml); k = r.find('.//RISQUE')
    if r.tag != 'BULLETINS_NEIGE_AVALANCHE' or k is None: return None
    def g(a):
        v = re.match(r'[1-5]$', (k.get(a) or '').strip()); return int(v.group()) if v else 0
    bas, haut = max(g('RISQUE1'), g('EVOLURISQUE1')), max(g('RISQUE2'), g('EVOLURISQUE2')); n = max(g('RISQUEMAXI'), bas, haut)
    if not n: return None
    s = r.find('.//SitAvalTyp'); alt = re.match(r'\d+', k.get('ALTITUDE') or '')
    pb = [PM.get(int(s.get(a))) for a in ('SAT1', 'SAT2') if (s.get(a) or '').isdigit()] if s is not None else []
    return {'n': n, 'bas': bas if haut else 0, 'haut': haut, 'alt': int(alt.group()) if alt else None, 'jour': (r.get('DATEVALIDITE') or r.get('DATEECHEANCE') or '')[:10], 'pb': [{'t': t, 'e': []} for t in pb if t]}


ROSE = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']


def bulletin(xml):
    """Le bulletin entier d'un massif, pour être lu dans l'appli : textes d'origine, versants, neige au sol et neige tombée."""
    r = E.fromstring(xml); k = r.find('.//CARTOUCHERISQUE/RISQUE')
    if r.tag != 'BULLETINS_NEIGE_AVALANCHE' or k is None: return None
    def tx(c, n=3500):
        x = r.find(c); v = re.sub(r'[ \t\xa0]+', ' ', (x.text or '') if x is not None else '').replace('\r', ''); return re.sub(r'\n{3,}', '\n\n', v).strip()[:n]
    def nb(v):
        m = re.match(r'-?\d+', (v or '').strip()); return int(m.group()) if m else None
    o = {'nom': r.get('MASSIF') or '', 'emis': r.get('DATEDIFFUSION') or r.get('DATEBULLETIN') or '', 'jour': (r.get('DATEVALIDITE') or r.get('DATEECHEANCE') or '')[:10]}
    q = r.find('.//CARTOUCHERISQUE/PENTE'); o['v'] = [a for a in ROSE if q is not None and q.get(a) == 'true']; o['vt'] = (q.get('COMMENTAIRE') or '').strip() if q is not None else ''
    o['r'] = [nb(k.get(a)) or 0 for a in ('RISQUE1', 'EVOLURISQUE1', 'RISQUE2', 'EVOLURISQUE2')]; o['alt'] = nb(k.get('ALTITUDE')); o['rt'] = (k.get('COMMENTAIRE') or '').strip(); o['j2'] = nb(k.get('RISQUEMAXIJ2')) or 0
    o['nat'], o['acc'], o['j2t'] = tx('.//CARTOUCHERISQUE/NATUREL', 600), tx('.//CARTOUCHERISQUE/ACCIDENTEL', 600), tx('.//CARTOUCHERISQUE/CommentaireRisqueJ2', 1200)
    o['titre'], o['texte'], o['neige'] = tx('.//STABILITE/TITRE', 300), tx('.//STABILITE/TEXTESANSTITRE') or tx('.//STABILITE/TEXTE'), tx('.//QUALITE/TEXTE')
    n = r.find('ENNEIGEMENT')
    if n is not None: o['lim'] = [nb(n.get('LimiteNord')), nb(n.get('LimiteSud'))]; o['sol'] = [[nb(x.get('ALTI')), nb(x.get('N')), nb(x.get('S'))] for x in n.findall('NIVEAU')]
    n = r.find('NEIGEFRAICHE')
    if n is not None: o['fa'] = nb(n.get('ALTITUDESS')); o['fr'] = [[x.get('DATE', '')[:10], nb(x.get('SS24Min')), nb(x.get('SS24Max'))] for x in n.findall('NEIGE24H')]
    return o if o['texte'] else None


TEXTES = {}
def avalanche():
    o, rate = {}, []
    for i in [*range(1, 24), *range(40, 42), *range(64, 75)]:
        try: r = lit('DPBRA/v1/massif/BRA', **{'id-massif': i, 'format': 'xml'})
        except Refus: raise
        except RuntimeError: rate.append(i); continue
        x = bra(r.content) if r is not None else None
        if x: o[f'FR-{i:02}'] = x
        try: t = bulletin(r.content) if r is not None else None
        except Exception as e: t = None; print(f'::warning::texte du massif {i} : {type(e).__name__}')
        if t: TEXTES[f'FR-{i:02}'] = t
        time.sleep(1.1)
    return {'rate': [f'FR-{i:02}' for i in rate], 'm': o}


def feux(texte):
    """Météo des forêts : { emis, j: [demain, après-demain], d: { département: [niveau, niveau] } }, niveaux 1 à 4. Séparateur variable selon les années."""
    l = list(csv.DictReader(io.StringIO(texte.lstrip('\ufeff')), delimiter=';' if ';' in texte.split('\n')[0] else ',')); o = {}
    for x in l:
        n = (x.get('dep_code') or '').strip().upper().zfill(2); v = [int(x[k]) if (x.get(k) or '').strip() in ('1', '2', '3', '4') else 0 for k in ('niveau_j1', 'niveau_j2')]
        for q in ('2A', '2B') if n == '20' else (n,): o[q] = v
    if not l: return {'emis': None, 'j': [], 'd': {}}
    if len(o) < 90: raise ValueError(f'{len(o)} départements lus seulement')
    # la carte paraît vers 17 h : le premier niveau vaut pour le lendemain de sa parution
    e = max(x['reference_time'] for x in l); t = d.datetime.fromisoformat(e.replace('Z', '+00:00')).astimezone(ZoneInfo('Europe/Paris')).date()
    return {'emis': e, 'j': [str(t + d.timedelta(days=k)) for k in (1, 2)], 'd': o}


def litFeux():
    # hors saison (octobre à mai) le service ne répond rien : c'est normal, et dit comme tel
    r = lit('DPMeteoForets/v1/carte/encours'); return feux(r.content.decode('utf-8') if r is not None else '')


def main(sortie):
    if not os.environ.get('METEOFRANCE_CLE', '').strip(): print('::warning::Secret METEOFRANCE_CLE absent : pas d’alertes Météo-France.'); return 1
    TETE.update(cle()); os.makedirs(sortie, exist_ok=True); ko = 0
    for nom, f in (('vigilance', lambda: vigilance(lit('DPVigilance/v1/cartevigilance/encours').json())), ('avalanche', avalanche), ('bulletins', lambda: {'m': TEXTES} if len(TEXTES) > 20 else {}['aucun texte']), ('feux', litFeux)):
        try:
            x = {'v': 1, 'lu': d.datetime.now(d.timezone.utc).isoformat(timespec='seconds'), **f()}
            json.dump(x, open(f'{sortie}/{nom}.json', 'w'), ensure_ascii=False, separators=(',', ':'))
            print('::notice::' + nom, 'lu,', f"émis {x['emis']}, {len(x['d'])} départements en vigilance" if nom == 'vigilance' else f"émis {x['emis'] or 'rien (hors saison)'}, {len(x['d'])} départements" if nom == 'feux' else f"{len(x['m'])} massifs en entier" if nom == 'bulletins' else f"{len(x['m'])} massifs, jours {sorted({m['jour'] for m in x['m'].values()})}, ratés {x['rate']}")
        except Refus as e: ko = 1; print(f'::warning::{nom} : {e}, clé refusée ou abonnement manquant à cette API.')
        except Exception as e: ko = 1; print(f'::warning::{nom} : {type(e).__name__} {str(e)[:120]}')
    return ko


if __name__ == '__main__': sys.exit(main(sys.argv[1]))
