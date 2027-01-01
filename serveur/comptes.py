"""Comptes de Névé : connexion par adresse et mot de passe, et rangement des données de chacun. Écoute en local, derrière Caddy.

POST /v1/compte/cree      {mail, mdp, langue}           envoie un code à six chiffres ; même réponse si l'adresse est déjà prise
POST /v1/compte/confirme  {mail, mdp, code, appareil}   → {jeton}
POST /v1/compte/entre     {mail, mdp, appareil}         → {jeton}
POST /v1/compte/oublie    {mail}                        envoie un code ; même réponse si l'adresse est inconnue
POST /v1/compte/refait    {mail, code, mdp, appareil}   → {jeton} ; tous les autres appareils sont déconnectés
Avec « Authorization: Bearer <jeton> » :
GET  /v1/compte                                         adresse, place prise, appareils
GET  /v1/compte/export                                  tout, dans une archive zip
POST /v1/compte/mdp       {ancien, mdp}                 change le mot de passe ; les autres appareils sont déconnectés
POST /v1/compte/sort      {} ou {"autres": 1}           déconnecte cet appareil, ou tous les autres
POST /v1/compte/supprime  {mdp}                         efface le compte et toutes ses données, tout de suite
GET  /v1/donnees?depuis=N                               ce qui a changé depuis la révision N, sans le contenu
GET  /v1/donnee?nom=…                                   un objet, compressé
PUT  /v1/donnee?nom=…&base=N&maj=ms[&ote=1]             range un objet ; refusé (409) si un autre appareil l'a changé depuis la révision N

Le contenu des objets n'est jamais ouvert ni écrit dans un journal. Les mots de passe, jetons et codes ne sont gardés que sous forme d'empreinte.
"""
import hashlib, hmac, io, ipaddress, json, os, re, secrets, smtplib, sys, tempfile, threading, time, zipfile
from contextlib import contextmanager
from email.message import EmailMessage
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit
import argon2
from psycopg_pool import ConnectionPool, PoolTimeout

E = os.environ.get
SECRET = E('NEVE_SECRET', '').encode()
if len(SECRET) < 32: sys.exit('NEVE_SECRET manque ou est trop court (32 caractères au moins)')
ESSAI = E('NEVE_ESSAI')  # essais : les courriels vont dans ce fichier au lieu de partir
ORIGINES = set(E('NEVE_ORIGINES', 'https://neve-app.fr sentier://localhost https://appassets.androidplatform.net').split())
CORPS, OBJET, PAGE, SESSION, CODE = 4096, 3_000_000, 500, '180 days', 15
NOM = re.compile(r"(?:reglages|montees)\.json|(?:traces|sorties|photos)/[\w.%~!*'()-]{1,160}\.json", re.ASCII)
MAIL = re.compile(r"[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[a-z0-9](?:[a-z0-9-]{0,62})(?:\.[a-z0-9-]{1,63})+", re.ASCII)
BANALS = {'motdepasse', 'password', 'azertyuiop', 'qwertyuiop', '1234567890', '0123456789', 'randonnee', 'montagne', 'chamonix'}

bassin = ConnectionPool(E('NEVE_BASE', 'dbname=neve'), min_size=1, max_size=8, timeout=8, open=False)
empreinte = argon2.PasswordHasher(time_cost=3, memory_cost=32768, parallelism=1)  # 32 Mo par calcul
fente = threading.BoundedSemaphore(3)  # trois calculs à la fois, pour qu'une rafale de connexions ne vide pas la mémoire


class Refus(Exception):
    def __init__(s, code, e, **o): s.code, s.o = code, dict(e=e, **o)


# ---------- freins : en mémoire, par adresse réseau et par compte ----------
class Frein:
    def __init__(s): s.l, s.v, s.n = {}, threading.Lock(), 0
    def compte(s, cle, n, duree):
        """Note un essai ; refuse au-delà de n pendant « duree » secondes."""
        t = time.monotonic()
        with s.v:
            s.n += 1
            if s.n % 2000 == 0: s.l = {k: q for k, q in s.l.items() if q and t - q[-1] < 86400}
            q = [x for x in s.l.get(cle, []) if t - x < duree]
            if len(q) >= n: s.l[cle] = q; raise Refus(429, 'trop', attente=int(duree - (t - q[0])) + 1)
            q.append(t); s.l[cle] = q
    def oublie(s, cle):
        with s.v: s.l.pop(cle, None)


frein = Frein()


@contextmanager
def calcul():
    if not fente.acquire(timeout=6): raise Refus(503, 'occupe')
    try: yield
    finally: fente.release()


def hache(m):
    with calcul(): return empreinte.hash(m)


def juste(h, m):
    with calcul():
        try: return empreinte.verify(h, m)
        except argon2.exceptions.Argon2Error: return False


LEURRE = empreinte.hash(secrets.token_hex(16))  # une adresse inconnue demande le même temps qu'un mot de passe faux
cle = lambda *x: hmac.new(SECRET, '\0'.join(map(str, x)).encode(), hashlib.sha256).digest()


def texte(o, k, n=200):
    v = o.get(k)
    if not isinstance(v, str) or not 0 < len(v) <= n or '\0' in v: raise Refus(400, 'forme')
    return v


def adresse(o):
    m = texte(o, 'mail', 254).strip().lower()
    if not MAIL.fullmatch(m): raise Refus(400, 'mail')
    return m


def nouveau(o, mail):
    m = texte(o, 'mdp')
    if len(m) < 10: raise Refus(400, 'court')
    b = m.lower()
    if len(set(b)) < 5 or b in BANALS or b.strip('0123456789!.?') in BANALS or b == mail or b == mail.split('@')[0]: raise Refus(400, 'banal')
    return m


# ---------- courriels ----------
TEXTES = {
    'confirme': {'fr': ('Ton code Névé : {c}', 'Voici ton code pour ouvrir ton compte Névé : {c}\n\nIl est valable {n} minutes. Si tu n’as rien demandé, ignore ce message : sans ce code, le compte n’est pas créé.'), 'en': ('Your Névé code: {c}', 'Here is the code to open your Névé account: {c}\n\nIt is valid for {n} minutes. If you did not ask for it, ignore this message: without the code, no account is created.')},
    'mdp': {'fr': ('Ton code Névé : {c}', 'Voici ton code pour choisir un nouveau mot de passe Névé : {c}\n\nIl est valable {n} minutes. Si tu n’as rien demandé, ignore ce message : ton mot de passe ne change pas.'), 'en': ('Your Névé code: {c}', 'Here is the code to choose a new Névé password: {c}\n\nIt is valid for {n} minutes. If you did not ask for it, ignore this message: your password does not change.')},
    'deja': {'fr': ('Ton compte Névé existe déjà', 'Quelqu’un, sans doute toi, a voulu créer un compte Névé avec cette adresse. Tu en as déjà un : connecte-toi, ou touche « Mot de passe oublié » dans l’appli.\n\nSi ce n’est pas toi, tu n’as rien à faire.'), 'en': ('You already have a Névé account', 'Someone, probably you, tried to create a Névé account with this address. You already have one: sign in, or tap “Forgot password” in the app.\n\nIf it was not you, there is nothing to do.')},
    'change': {'fr': ('Ton mot de passe Névé a changé', 'Le mot de passe de ton compte Névé vient d’être changé, et tes autres appareils ont été déconnectés.\n\nSi ce n’est pas toi, touche tout de suite « Mot de passe oublié » dans l’appli.'), 'en': ('Your Névé password has changed', 'The password of your Névé account has just been changed, and your other devices were signed out.\n\nIf it was not you, tap “Forgot password” in the app right away.')},
}


def ecrit(mail, quoi, langue, code=''):
    sujet, t = (x.format(c=code, n=CODE) for x in TEXTES[quoi]['en' if langue == 'en' else 'fr'])
    if ESSAI:
        with open(ESSAI, 'a') as f: f.write(json.dumps(dict(mail=mail, quoi=quoi, code=code, sujet=sujet)) + '\n')
        return
    def part():
        try:
            m = EmailMessage(); m['Subject'], m['From'], m['To'] = sujet, E('NEVE_SMTP_DE', 'Névé <ne-pas-repondre@neve-app.fr>'), mail; m.set_content(t)
            with smtplib.SMTP_SSL(E('NEVE_SMTP', ''), int(E('NEVE_SMTP_PORT', 465)), timeout=20) as s: s.login(E('NEVE_SMTP_NOM', ''), E('NEVE_SMTP_MDP', '')); s.send_message(m)
        except Exception as e: print('courriel non parti :', type(e).__name__, file=sys.stderr, flush=True)
    threading.Thread(target=part, daemon=True).start()


def envoie_code(c, compte, mail, usage, langue):
    code = f'{secrets.randbelow(10 ** 6):06}'
    c.execute("insert into codes (compte, usage, code, expire) values (%s, %s, %s, now() + make_interval(mins => %s)) on conflict (compte, usage) do update set code = excluded.code, expire = excluded.expire, essais = 0", (compte, usage, cle(compte, usage, code), CODE))
    return lambda: ecrit(mail, usage, langue, code)


def verifie_code(compte, usage, code):
    """L'essai est compté dans sa propre transaction : un refus ensuite ne l'annule pas."""
    with bassin.connection() as c: r = c.execute('update codes set essais = essais + 1 where compte = %s and usage = %s and expire > now() and essais < 5 returning code', (compte, usage)).fetchone()
    if not r or not hmac.compare_digest(bytes(r[0]), cle(compte, usage, code)): raise Refus(400, 'code')


def ouvre(c, compte, o):
    j = secrets.token_urlsafe(32); a = o.get('appareil'); a = re.sub(r'[^\w .,()\'’-]', '', a)[:60] if isinstance(a, str) else ''
    c.execute('insert into sessions (jeton, compte, appareil) values (%s, %s, %s)', (hashlib.sha256(j.encode()).digest(), compte, a))
    c.execute('delete from sessions where compte = %s and jeton not in (select jeton from sessions where compte = %s order by vu desc limit 20)', (compte, compte))
    return dict(jeton=j, id=str(compte))


# ---------- sans être connecté ----------
def cree(o, ip):
    mail = adresse(o); mdp = nouveau(o, mail); lg = 'en' if o.get('langue') == 'en' else 'fr'
    frein.compte(('cree', ip), 10, 3600); frein.compte(('poste', mail), 5, 3600); frein.compte('courriels', 300, 3600); h = hache(mdp)
    with bassin.connection() as c:
        r = c.execute('insert into comptes (mail, mdp, langue) values (%s, %s, %s) on conflict (mail) do update set mdp = case when comptes.confirme is null then excluded.mdp else comptes.mdp end returning id, confirme, langue', (mail, h, lg)).fetchone()
        part = (lambda: ecrit(mail, 'deja', r[2])) if r[1] else envoie_code(c, r[0], mail, 'confirme', lg)
    part(); return dict(ok=True)


def confirme(o, ip):
    mail, mdp, code = adresse(o), texte(o, 'mdp'), texte(o, 'code', 6); frein.compte(('code', ip), 30, 3600)
    with bassin.connection() as c: r = c.execute('select id, mdp from comptes where mail = %s and confirme is null', (mail,)).fetchone()
    # le mot de passe est redemandé : quelqu'un d'autre a pu en proposer un autre pour cette adresse entre-temps
    if not juste(r[1] if r else LEURRE, mdp) or not r: raise Refus(400, 'code')
    verifie_code(r[0], 'confirme', code)
    with bassin.connection() as c:
        if not c.execute('update comptes set confirme = now() where id = %s and mdp = %s and confirme is null returning id', (r[0], r[1])).fetchone(): raise Refus(400, 'code')
        c.execute('delete from codes where compte = %s', (r[0],)); return ouvre(c, r[0], o)


def entre(o, ip):
    mail, mdp = adresse(o), texte(o, 'mdp'); frein.compte(('entre', ip), 40, 3600); frein.compte(('entre', ip, mail), 8, 900); frein.compte(('entre', mail), 60, 3600)
    with bassin.connection() as c: r = c.execute('select id, mdp, confirme, langue from comptes where mail = %s', (mail,)).fetchone()
    if not juste(r[1] if r else LEURRE, mdp) or not r: raise Refus(401, 'faux')
    frein.oublie(('entre', ip, mail))
    if not r[2]:
        frein.compte(('poste', mail), 5, 3600)
        with bassin.connection() as c: part = envoie_code(c, r[0], mail, 'confirme', r[3])
        part(); raise Refus(403, 'confirme')
    neuf = hache(mdp) if empreinte.check_needs_rehash(r[1]) else None
    with bassin.connection() as c:
        if neuf: c.execute('update comptes set mdp = %s where id = %s and mdp = %s', (neuf, r[0], r[1]))
        return ouvre(c, r[0], o)


def oublie(o, ip):
    mail = adresse(o); frein.compte(('oublie', ip), 10, 3600); frein.compte(('poste', mail), 5, 3600); frein.compte('courriels', 300, 3600)
    with bassin.connection() as c:
        r = c.execute('select id, langue from comptes where mail = %s and confirme is not null', (mail,)).fetchone(); part = envoie_code(c, r[0], mail, 'mdp', r[1]) if r else None
    if part: part()
    return dict(ok=True)


def refait(o, ip):
    mail, code = adresse(o), texte(o, 'code', 6); mdp = nouveau(o, mail); frein.compte(('code', ip), 30, 3600)
    with bassin.connection() as c: r = c.execute('select id, langue from comptes where mail = %s and confirme is not null', (mail,)).fetchone()
    if not r: raise Refus(400, 'code')
    verifie_code(r[0], 'mdp', code); h = hache(mdp)
    with bassin.connection() as c:
        c.execute('update comptes set mdp = %s where id = %s', (h, r[0])); c.execute('delete from codes where compte = %s', (r[0],)); c.execute('delete from sessions where compte = %s', (r[0],)); j = ouvre(c, r[0], o)
    frein.oublie(('entre', mail)); ecrit(mail, 'change', r[1]); return j


# ---------- connecté : s = (jeton, compte) ----------
def moi(s):
    with bassin.connection() as c:
        r = c.execute('select mail, cree, octets, quota, rev from comptes where id = %s', (s[1],)).fetchone()
        l = c.execute('select appareil, extract(epoch from vu), jeton = %s from sessions where compte = %s order by vu desc', s).fetchall()
    return dict(mail=r[0], id=str(s[1]), cree=int(r[1].timestamp()), octets=r[2], quota=r[3], rev=r[4], appareils=[dict(nom=a, vu=int(v), ici=i) for a, v, i in l])


def prouve(s, mdp):
    frein.compte(('prouve', s[1]), 8, 900)
    with bassin.connection() as c: r = c.execute('select mdp, mail, langue from comptes where id = %s', (s[1],)).fetchone()
    if not r or not juste(r[0], mdp): raise Refus(403, 'faux')
    return r


def change(s, o):
    r = prouve(s, texte(o, 'ancien')); h = hache(nouveau(o, r[1]))
    with bassin.connection() as c: c.execute('update comptes set mdp = %s where id = %s', (h, s[1])); c.execute('delete from sessions where compte = %s and jeton <> %s', (s[1], s[0]))
    ecrit(r[1], 'change', r[2]); return dict(ok=True)


def sort(s, o):
    with bassin.connection() as c: c.execute('delete from sessions where compte = %s and (jeton = %s) <> %s', (s[1], s[0], bool(o.get('autres'))))
    return dict(ok=True)


def supprime(s, o):
    prouve(s, texte(o, 'mdp'))
    with bassin.connection() as c: c.execute('delete from comptes where id = %s', (s[1],))
    return dict(ok=True)


def donnees(s, q):
    try: depuis = int(q.get('depuis', '0'))
    except ValueError: raise Refus(400, 'forme')
    with bassin.connection() as c: l = c.execute('select nom, rev, maj, ote from objets where compte = %s and rev > %s order by rev limit %s', (s[1], depuis, PAGE)).fetchall()
    return dict(l=[[n, r, m, int(o)] for n, r, m, o in l], rev=l[-1][1] if l else depuis, suite=len(l) == PAGE)


def nom(q):
    n = q.get('nom', '')
    if not NOM.fullmatch(n): raise Refus(400, 'nom')
    return n


def donnee(s, q):
    with bassin.connection() as c: r = c.execute('select contenu from objets where compte = %s and nom = %s and not ote', (s[1], nom(q))).fetchone()
    if not r: raise Refus(404, 'absent')
    return bytes(r[0])


def range_(s, q, b):
    n, ote = nom(q), q.get('ote') == '1'
    try: base, maj = int(q.get('base', '0')), int(q['maj'])
    except (KeyError, ValueError): raise Refus(400, 'forme')
    if not 0 < maj < 2 ** 53 or ote and b or not ote and b[:2] != b'\x1f\x8b': raise Refus(400, 'forme')
    with bassin.connection() as c:
        # la ligne du compte sert de verrou : les écritures d'un même compte se suivent, sans trou dans les révisions
        rev, oct, quota = c.execute('select rev, octets, quota from comptes where id = %s for update', (s[1],)).fetchone()
        v = c.execute('select rev, taille from objets where compte = %s and nom = %s', (s[1], n)).fetchone()
        if (v[0] if v else 0) != base: raise Refus(409, 'conflit', rev=v[0] if v else 0)
        plus = len(b) - (v[1] if v else 0)
        if plus > 0 and oct + plus > quota: raise Refus(507, 'plein')
        c.execute('insert into objets (compte, nom, rev, maj, ote, taille, contenu) values (%s, %s, %s, %s, %s, %s, %s) on conflict (compte, nom) do update set rev = excluded.rev, maj = excluded.maj, ote = excluded.ote, taille = excluded.taille, contenu = excluded.contenu', (s[1], n, rev + 1, maj, ote, len(b), None if ote else b))
        c.execute('update comptes set rev = rev + 1, octets = octets + %s where id = %s', (plus, s[1]))
    return dict(rev=rev + 1)


def exporte(s):
    frein.compte(('export', s[1]), 5, 86400); f = tempfile.SpooledTemporaryFile(8_000_000)
    with bassin.connection() as c, zipfile.ZipFile(f, 'w', zipfile.ZIP_STORED) as z:
        z.writestr('compte.json', json.dumps(moi(s), ensure_ascii=False, indent=1))
        with c.cursor('export') as k:
            k.itersize = 20; k.execute('select nom, contenu from objets where compte = %s and not ote', (s[1],))
            for n, b in k: z.writestr(n + '.gz', bytes(b))
    return f


LIBRES = {'cree': cree, 'confirme': confirme, 'entre': entre, 'oublie': oublie, 'refait': refait}
LIES = {'mdp': change, 'sort': sort, 'supprime': supprime}


class Guichet(BaseHTTPRequestHandler):
    server_version, sys_version, timeout = 'neve', '', 30

    def tete(s, code, n, t='application/json', **h):
        s.send_response(code); s.send_header('Content-Type', t); s.send_header('Content-Length', str(n)); s.send_header('Cache-Control', 'no-store'); s.send_header('X-Content-Type-Options', 'nosniff'); s.send_header('Vary', 'Origin')
        o = s.headers.get('Origin') if s.headers else None
        if o in ORIGINES or ESSAI and o and o.startswith('http://127.0.0.1:'): s.send_header('Access-Control-Allow-Origin', o)
        for k, v in h.items(): s.send_header(k.replace('_', '-'), v)
        s.end_headers()

    def rend(s, code, o, **h): b = json.dumps(o, separators=(',', ':'), ensure_ascii=False).encode(); s.tete(code, len(b), **h); s.wfile.write(b)

    def ip(s):
        """L'adresse du visiteur, donnée par Caddy. En IPv6, tout un foyer partage les 64 premiers bits."""
        try: a = ipaddress.ip_address((s.headers.get('X-Forwarded-For') or s.client_address[0]).split(',')[-1].strip())
        except ValueError: return '?'
        return str(ipaddress.ip_network((a, 64), False)) if a.version == 6 else str(a)

    def session(s):
        j = re.fullmatch(r'Bearer ([\w-]{43})', s.headers.get('Authorization') or '')
        if not j: raise Refus(401, 'session')
        h = hashlib.sha256(j[1].encode()).digest()
        with bassin.connection() as c:
            r = c.execute('select compte, vu < now() - interval \'12 hours\' from sessions where jeton = %s and vu > now() - %s::interval', (h, SESSION)).fetchone()
            if r and r[1]: c.execute('update sessions set vu = now() where jeton = %s', (h,))
        if not r: raise Refus(401, 'session')
        return h, r[0]

    def corps(s, n_max):
        try: n = int(s.headers.get('Content-Length') or 0)
        except ValueError: raise Refus(400, 'forme')
        if n < 0 or n > n_max: raise Refus(413, 'gros')
        b = s.rfile.read(n)
        if len(b) != n: raise Refus(400, 'forme')
        return b

    def traite(s, f):
        try: f()
        except Refus as r: s.rend(r.code, r.o, **({'Retry_After': str(r.o['attente'])} if 'attente' in r.o else {}))
        except PoolTimeout: s.rend(503, dict(e='occupe'))
        except (BrokenPipeError, ConnectionResetError, TimeoutError): pass
        except Exception as e:  # le détail peut contenir des données : seul le genre d'erreur est noté
            t = e.__traceback__
            while t.tb_next: t = t.tb_next
            print('erreur', type(e).__name__, t.tb_frame.f_code.co_name, t.tb_lineno, file=sys.stderr, flush=True); s.rend(500, dict(e='panne'))

    def voie(s): u = urlsplit(s.path); return u.path, {k: v[0] for k, v in parse_qs(u.query, max_num_fields=8).items()}

    def do_OPTIONS(s): s.tete(204, 0, Access_Control_Allow_Methods='GET, POST, PUT', Access_Control_Allow_Headers='Authorization, Content-Type', Access_Control_Max_Age='86400')

    def do_GET(s):
        def f():
            p, q = s.voie()
            if p == '/v1/compte/sante':
                with bassin.connection() as c: c.execute('select 1')
                return s.rend(200, dict(ok=True))
            if p not in ('/v1/compte', '/v1/compte/export', '/v1/donnees', '/v1/donnee'): raise Refus(404, 'absent')
            x = s.session()
            if p == '/v1/compte': return s.rend(200, moi(x))
            if p == '/v1/donnees': return s.rend(200, donnees(x, q))
            if p == '/v1/donnee': b = donnee(x, q); s.tete(200, len(b), 'application/octet-stream'); return s.wfile.write(b)
            with exporte(x) as z:
                n = z.seek(0, io.SEEK_END); z.seek(0); s.tete(200, n, 'application/zip', Content_Disposition='attachment; filename="neve.zip"')
                while b := z.read(65536): s.wfile.write(b)
        s.traite(f)

    def do_POST(s):
        def f():
            p = s.voie()[0].removeprefix('/v1/compte/')
            if p not in LIBRES and p not in LIES: raise Refus(404, 'absent')
            try: o = json.loads(s.corps(CORPS) or b'{}')
            except (ValueError, UnicodeDecodeError): raise Refus(400, 'forme')
            if not isinstance(o, dict): raise Refus(400, 'forme')
            s.rend(200, LIBRES[p](o, s.ip()) if p in LIBRES else LIES[p](s.session(), o))
        s.traite(f)

    def do_PUT(s):
        def f():
            p, q = s.voie()
            if p != '/v1/donnee': raise Refus(404, 'absent')
            x = s.session(); frein.compte(('range', x[1]), 6000, 3600); s.rend(200, range_(x, q, s.corps(OBJET)))
        s.traite(f)

    def log_message(s, *a): pass  # ni adresse, ni page demandée


def menage():
    while True:
        try:
            with bassin.connection() as c:
                c.execute('delete from sessions where vu < now() - %s::interval', (SESSION,)); c.execute("delete from codes where expire < now() - interval '1 day'")
                c.execute("delete from comptes where confirme is null and cree < now() - interval '7 days'")
        except Exception as e: print('ménage :', type(e).__name__, file=sys.stderr, flush=True)
        time.sleep(6 * 3600)


if __name__ == '__main__':
    bassin.open(wait=True, timeout=60)
    with bassin.connection() as c: c.execute('select pg_advisory_xact_lock(7310)'); c.execute(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'comptes.sql')).read())
    threading.Thread(target=menage, daemon=True).start()
    ThreadingHTTPServer.request_queue_size = 128  # cinq par défaut : une rafale coupait des connexions
    ThreadingHTTPServer(('127.0.0.1', int(E('NEVE_PORT', 8789))), Guichet).serve_forever()
