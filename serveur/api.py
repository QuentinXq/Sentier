"""API météo de Névé. Lit les cartes préparées par meteo/convertit.py ; écoute seulement en local, derrière Caddy.

/v1/etat                        fraîcheur de chaque modèle
/v1/point?lat=45.92&lon=6.87    valeurs heure par heure, modèle par modèle (option : heures=48, modele=…)
Les cartes elles-mêmes (/v1/cartes/…) sont servies directement par Caddy.
"""
import json, os, sys, threading, time
from collections import OrderedDict
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from itertools import accumulate
from math import atan2, degrees, hypot, isfinite
from urllib.parse import parse_qs, urlsplit
import cv2, numpy as np

DOSSIER = os.environ.get('NEVE_CARTES', '/srv/neve/cartes')
VIDE = 255
car = lambda h: (lambda q: (q / 254.) ** 2 * h)
DEC = {'vent': lambda q: q * .4 - 50.8, 'rafales': lambda q: q * .4, 'temp': lambda q: q * .4 - 50, 'neige': car(6), 'chute': car(15), 'pluie': car(60), 'nuages': lambda q: q * .5, 'uv': lambda q: q * .1}
UNITES = {'vent': 'm/s', 'direction': '° (provenance)', 'rafales': 'm/s', 'temp': '°C', 'neige': 'm au sol', 'chute': 'cm/h', 'pluie': 'mm/h', 'nuages': '%', 'uv': 'indice'}
SOURCE = "Données Open-Meteo.com (CC BY 4.0) : Météo-France, ECMWF, DWD, NOAA"
memoire, verrou, places = OrderedDict(), threading.Lock(), threading.BoundedSemaphore(2)


class Refus(Exception):
    def __init__(s, code, mot): s.code, s.mot = code, mot


def index():
    try:
        with open(os.path.join(DOSSIER, 'index.json')) as f: return json.load(f)
    except (OSError, ValueError): raise Refus(503, 'cartes pas encore prêtes')


def etat():
    I, t = index(), time.time()
    return dict(ok=True, fait=I['fait'], modeles={n: dict(calcul=m['ref'], age_h=round((t - m['ref']) / 3600, 1), fin=max(c['t'][-1] for c in m['couches'].values())) for n, m in I['modeles'].items()}, source=SOURCE)


def serie(m, c, x, y, fin):
    L, B = m['couches'][c], m['bloc']; nb, nh = -(-m['nx'] // B), -(-m['ny'] // B); D = [0, *accumulate(L['n'])]; r = []
    with open(os.path.join(DOSSIER, L['f']), 'rb') as f:
        for i, t in enumerate(L['t']):
            if t > fin: break
            k = i * nb * nh + y // B * nb + x // B; f.seek(D[k])
            p = np.atleast_1d(cv2.imdecode(np.frombuffer(f.read(L['n'][k]), 'u1'), cv2.IMREAD_UNCHANGED)[y % B, x % B])
            if c == 'vent':
                n, e = int(p[1]), int(p[2])
                v = None if VIDE in (n, e) else (DEC[c](e), DEC[c](n))
            else: v = None if int(p[0]) == VIDE else round(DEC[c](int(p[0])), 2)
            r.append(v)
    return L['t'][:len(r)], r


def point(la, lo, heures, seul):
    I = index(); cle = (I['fait'], round(la, 3), round(lo, 3), heures, seul, int(time.time() // 3600))
    with verrou:
        if cle in memoire: memoire.move_to_end(cle); return memoire[cle]
    if not places.acquire(timeout=20): raise Refus(503, 'serveur occupé')
    try:
        S, fin = {}, time.time() + heures * 3600
        for nom, m in I['modeles'].items():
            if seul and nom != seul: continue
            x, y = round((lo - m['lon']) / m['dx']), round((m['lat'] - la) / m['dy'])
            if not (0 <= x < m['nx'] and 0 <= y < m['ny']): continue
            C = {}
            for c in m['couches']:
                if c not in DEC: continue
                t, v = serie(m, c, x, y, fin)
                if all(q is None for q in v): continue
                if c == 'vent':
                    C['vent'] = dict(t=t, v=[q and round(hypot(*q), 1) for q in v])
                    C['direction'] = dict(t=t, v=[q and round(degrees(atan2(-q[0], -q[1]))) % 360 for q in v])
                else: C[c] = dict(t=t, v=v)
            if C: S[nom] = dict(calcul=m['ref'], lat=round(m['lat'] - y * m['dy'], 4), lon=round(m['lon'] + x * m['dx'], 4), valeurs=C)
    finally: places.release()
    if not S: raise Refus(404, 'point hors des cartes')
    r = dict(lat=la, lon=lo, unites=UNITES, note="Maille la plus proche, sans correction d'altitude", modeles=S, source=SOURCE)
    with verrou:
        memoire[cle] = r
        while len(memoire) > 300: memoire.popitem(last=False)
    return r


def nombre(q, n, bas, haut, defaut=None):
    try: v = float(q[n][0]) if n in q else defaut
    except ValueError: v = None
    if v is None or not isfinite(v) or not bas <= v <= haut: raise Refus(400, f'{n} attendu entre {bas} et {haut}')
    return v


class Guichet(BaseHTTPRequestHandler):
    server_version, sys_version, timeout = 'neve', '', 30
    def do_GET(s):
        u = urlsplit(s.path)
        try:
            q = parse_qs(u.query)
            if u.path == '/v1/etat': code, r = 200, etat()
            elif u.path == '/v1/point': code, r = 200, point(nombre(q, 'lat', -90, 90), nombre(q, 'lon', -180, 180), int(nombre(q, 'heures', 1, 240, 48)), q.get('modele', [None])[0])
            else: raise Refus(404, 'adresse inconnue')
        except Refus as e: code, r = e.code, dict(ok=False, erreur=e.mot)
        except Exception as e: print('ERREUR', repr(e)[:300], file=sys.stderr, flush=True); code, r = 500, dict(ok=False, erreur='erreur interne')
        b = json.dumps(r, ensure_ascii=False, separators=(',', ':')).encode()
        s.send_response(code); s.send_header('Content-Type', 'application/json; charset=utf-8'); s.send_header('Content-Length', str(len(b)))
        s.send_header('Cache-Control', 'no-cache' if u.path == '/v1/etat' or code != 200 else 'max-age=600'); s.end_headers(); s.wfile.write(b)
    def log_message(s, *a): pass  # aucune position n'est écrite dans un journal


if __name__ == '__main__':
    cv2.setNumThreads(1); ThreadingHTTPServer.request_queue_size = 128; ThreadingHTTPServer(('127.0.0.1', int(os.environ.get('NEVE_PORT', 8787))), Guichet).serve_forever()
