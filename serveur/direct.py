"""Position en direct de Névé. Garde en mémoire des points chiffrés par le téléphone : le serveur ne peut pas les lire.

POST /v1/direct/<id>   {"s": secret, "m": point chiffré}  ou  {"s": secret, "fin": 1}
GET  /v1/direct/<id>   {"l": [[heure, point chiffré], …], "fin": false}
Le premier envoi fixe le secret. Tout est effacé 12 h après le dernier point, 1 h après la fin. Rien n'est écrit sur le disque ni dans un journal.
"""
import hashlib, hmac, json, os, re, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ID, SECRET, POINT = re.compile(r'/v1/direct/([\w-]{22})'), re.compile(r'[\w-]{22}'), re.compile(r'[\w-]{40,400}')
MAX_SUIVIS, MAX_POINTS, PAS, SILENCE, FIN = 2000, 720, 5, 12 * 3600, 3600
suivis, verrou = {}, threading.Lock()
heure = time.time


def menage(t):
    for k in [k for k, v in suivis.items() if t - v['t'] > (FIN if v['fin'] else SILENCE)]: del suivis[k]


def recoit(i, o):
    s, m = o.get('s'), o.get('m')
    if not isinstance(s, str) or not SECRET.fullmatch(s): return 400
    h, t = hashlib.sha256(s.encode()).digest(), heure()
    with verrou:
        menage(t); v = suivis.get(i)
        if v and not hmac.compare_digest(v['h'], h): return 403
        if o.get('fin'):
            if v: v['fin'] = True; v['t'] = t
            return 200
        if not isinstance(m, str) or not POINT.fullmatch(m): return 400
        if not v:
            if len(suivis) >= MAX_SUIVIS: return 503
            v = suivis[i] = dict(h=h, l=[], fin=False, t=0)
        if v['fin']: return 410
        if t - v['t'] < PAS: return 429
        v['t'] = t; v['l'].append([round(t * 1000), m]); del v['l'][:-MAX_POINTS]; return 200


def donne(i):
    with verrou:
        menage(heure()); v = suivis.get(i); return dict(l=list(v['l']), fin=v['fin']) if v else None


class Guichet(BaseHTTPRequestHandler):
    server_version, sys_version, timeout = 'neve', '', 15
    def rend(s, code, o):
        b = json.dumps(o, separators=(',', ':')).encode(); s.send_response(code); s.send_header('Content-Type', 'application/json'); s.send_header('Content-Length', str(len(b))); s.send_header('Cache-Control', 'no-store')
        if os.environ.get('NEVE_ESSAI'): s.send_header('Access-Control-Allow-Origin', '*')  # en service, Caddy l'ajoute
        s.end_headers(); s.wfile.write(b)
    def do_GET(s):
        m = ID.fullmatch(s.path); r = donne(m[1]) if m else None; s.rend(200 if r else 404, r or dict(ok=False))
    def do_POST(s):
        m = ID.fullmatch(s.path)
        try:
            n = int(s.headers.get('Content-Length') or 0)
            if not m or not 0 < n <= 800: return s.rend(404 if not m else 413, dict(ok=False))
            o = json.loads(s.rfile.read(n))
            if not isinstance(o, dict): raise ValueError
        except (ValueError, UnicodeDecodeError): return s.rend(400, dict(ok=False))
        c = recoit(m[1], o); s.rend(c, dict(ok=c == 200))
    def log_message(s, *a): pass  # aucun suivi n'est écrit dans un journal


if __name__ == '__main__': ThreadingHTTPServer.request_queue_size = 128; ThreadingHTTPServer(('127.0.0.1', int(os.environ.get('NEVE_PORT', 8788))), Guichet).serve_forever()
