"""Serveur de comptes : inscription, connexion, données, abus. Usage : python3 essais/comptes.py"""
import gzip, io, json, os, sys, threading, time, urllib.error, urllib.parse, urllib.request, zipfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import psycopg
from base import Banc
b = Banc(); rate = 0; U = f'http://127.0.0.1:{b.port}'
def ok(n, c, x=''):
    global rate; rate += not c; print('OK  ' if c else 'RATÉ', n, '' if c else str(x)[:400])
def va(m, p, o=None, j=None, ip='10.0.0.1', brut=False, **h):
    d = o if isinstance(o, bytes) else None if o is None else json.dumps(o).encode(); r = urllib.request.Request(U + p, d, {'X-Forwarded-For': ip, **({'Authorization': 'Bearer ' + j} if j else {}), **h}, method=m)
    try: x = urllib.request.urlopen(r, timeout=30); c, t, H = x.status, x.read(), x.headers
    except urllib.error.HTTPError as e: c, t, H = e.code, e.read(), e.headers
    va.h = H; return c, t if brut else json.loads(t or b'{}')
poste = lambda: [json.loads(l) for l in open(b.poste)]
code = lambda m: [x for x in poste() if x['mail'] == m and x['code']][-1]['code']
sql = lambda q, *a: psycopg.connect(b.dsn, autocommit=True).execute(q, a or None)
C = '/v1/compte/'; M = 'une phrase de montagne 74'
def compte(m, mdp=M, ip='10.0.0.9'):
    va('POST', C + 'cree', dict(mail=m, mdp=mdp), ip=ip); return va('POST', C + 'confirme', dict(mail=m, mdp=mdp, code=code(m), appareil='iPhone'), ip=ip)[1]['jeton']
def put(j, n, o, base=0, maj=None, **k): return va('PUT', f"/v1/donnee?nom={urllib.parse.quote(n, safe='')}&base={base}&maj={maj or int(time.time() * 1000)}" + ('&ote=1' if o is None else ''), b'' if o is None else gzip.compress(json.dumps(o).encode()), j, **k)
try:
    # inscription
    for n, o, e in (('adresse fausse', dict(mail='pas une adresse', mdp=M), 'mail'), ('mot de passe court', dict(mail='a@b.fr', mdp='court'), 'court'), ('mot de passe banal', dict(mail='a@b.fr', mdp='motdepasse1'), 'banal'), ('son adresse en mot de passe', dict(mail='quentin.test@b.fr', mdp='quentin.test@b.fr'), 'banal'), ('champ manquant', dict(mail='a@b.fr'), 'forme'), ('type faux', dict(mail=['a'], mdp=M), 'forme')):
        c, r = va('POST', C + 'cree', o, ip='10.1.0.1'); ok('refus : ' + n, c == 400 and r['e'] == e, (c, r))
    c, r = va('POST', C + 'cree', dict(mail=' Quentin@Exemple.fr ', mdp=M)); ok('inscription', c == 200 and r == {'ok': True}, r); k = code('quentin@exemple.fr')
    c, r = va('POST', C + 'entre', dict(mail='quentin@exemple.fr', mdp=M)); ok('pas de connexion sans confirmer', c == 403 and r['e'] == 'confirme', r); k = code('quentin@exemple.fr')
    c, r = va('POST', C + 'confirme', dict(mail='quentin@exemple.fr', mdp=M, code='000000' if k != '000000' else '111111')); ok('code faux refusé', c == 400 and r['e'] == 'code', r)
    c, r = va('POST', C + 'confirme', dict(mail='quentin@exemple.fr', mdp=M, code=k, appareil='iPhone de Quentin <b>')); ok('code juste : connecté', c == 200 and len(r['jeton']) == 43, r); j1 = r['jeton']
    ok('le code ne sert qu’une fois', va('POST', C + 'confirme', dict(mail='quentin@exemple.fr', mdp=M, code=k))[0] == 400)
    a = va('POST', C + 'cree', dict(mail='quentin@exemple.fr', mdp='autre phrase longue')); ok('adresse déjà prise : même réponse, rien ne change', a == (200, {'ok': True}) and poste()[-1]['quoi'] == 'deja' and va('POST', C + 'entre', dict(mail='quentin@exemple.fr', mdp='autre phrase longue'))[0] == 401)
    # quelqu'un s'inscrit avec l'adresse d'un autre, avant ou après lui
    va('POST', C + 'cree', dict(mail='vise@exemple.fr', mdp=M)); va('POST', C + 'cree', dict(mail='vise@exemple.fr', mdp='mot du pirate 99'), ip='6.6.6.6'); c, r = va('POST', C + 'confirme', dict(mail='vise@exemple.fr', mdp=M, code=code('vise@exemple.fr'))); ok('un compte ne se confirme jamais avec le mot de passe d’un autre', c == 400, r)
    va('POST', C + 'cree', dict(mail='devine@exemple.fr', mdp=M), ip='10.3.0.1'); k = code('devine@exemple.fr'); r = [va('POST', C + 'confirme', dict(mail='devine@exemple.fr', mdp=M, code=f'{(int(k) + i) % 10 ** 6:06}'), ip='10.3.0.1')[0] for i in range(1, 6)]; ok('cinq codes faux : même le bon ne passe plus', r == [400] * 5 and va('POST', C + 'confirme', dict(mail='devine@exemple.fr', mdp=M, code=k), ip='10.3.0.1')[0] == 400, r)
    va('POST', C + 'cree', dict(mail='tard@exemple.fr', mdp=M), ip='10.3.0.2'); sql("update codes set expire = now() - interval '1 second' where compte = (select id from comptes where mail = 'tard@exemple.fr')"); ok('code périmé refusé', va('POST', C + 'confirme', dict(mail='tard@exemple.fr', mdp=M, code=code('tard@exemple.fr')))[0] == 400)
    # connexion
    c, r = va('POST', C + 'entre', dict(mail='QUENTIN@exemple.fr', mdp=M, appareil='iPad'), ip='10.0.0.2'); j2 = r.get('jeton'); ok('deuxième appareil', c == 200 and j2 != j1, r); c, r = va('GET', '/v1/compte', j=j1); ok('mes appareils', c == 200 and len(r['appareils']) == 2 and sum(x['ici'] for x in r['appareils']) == 1 and not any('<' in x['nom'] for x in r['appareils']), r)
    def duree(m): t = time.perf_counter(); va('POST', C + 'entre', dict(mail=m, mdp='une autre phrase'), ip=f'10.8.{int(time.time() * 1000) % 250}.{hash(m) % 250}'); return time.perf_counter() - t
    x, y = sorted(duree('quentin@exemple.fr') for _ in range(7))[3], sorted(duree(f'inconnu{i}@exemple.fr') for i in range(7))[3]; ok('adresse connue ou non : même réponse, même durée', .5 < x / y < 2, (x, y))
    r = [va('POST', C + 'entre', dict(mail='quentin@exemple.fr', mdp='faux faux faux'), ip='7.7.7.7')[0] for _ in range(10)]; ok('essais en rafale bloqués', r[:8] == [401] * 8 and r[8:] == [429] * 2 and int(va.h['Retry-After']) > 0, r); ok('sans gêner les autres', va('POST', C + 'entre', dict(mail='quentin@exemple.fr', mdp=M), ip='10.0.0.3')[0] == 200)
    for n, j in (('sans jeton', None), ('jeton inventé', 'A' * 43), ('jeton malformé', "x' or '1'='1")): ok(n + ' : refusé', va('GET', '/v1/donnees', j=j)[0] == 401)
    sql("update sessions set vu = now() - interval '181 days' where appareil = 'iPad'"); ok('appareil oublié depuis six mois : déconnecté', va('GET', '/v1/compte', j=j2)[0] == 401)
    t = sql('select string_agg(mdp, $$ $$) || (select string_agg(encode(jeton, $$hex$$), $$ $$) from sessions) from comptes').fetchone()[0]; ok('ni mot de passe ni jeton lisible dans la base', M not in t and j1 not in t and '$argon2id$' in t)
    # données
    j2 = va('POST', C + 'entre', dict(mail='quentin@exemple.fr', mdp=M, appareil='iPad'), ip='10.0.0.4')[1]['jeton']
    c, r = put(j1, 'sorties/Été%20n°1.json', {'v': 1}); ok('nom inattendu refusé', c == 400, r); c, r = put(j1, 'sorties/s%C3%A91.json', {'maj': 5, 'v': {'nom': 'Lac Blanc'}}); ok('rangé', c == 200 and r['rev'] == 1, r); R1 = r['rev']
    c, t = va('GET', '/v1/donnee?nom=' + urllib.parse.quote('sorties/s%C3%A91.json', safe=''), j=j2, brut=True); ok('relu à l’identique sur l’autre appareil', c == 200 and json.loads(gzip.decompress(t))['v']['nom'] == 'Lac Blanc')
    c, r = put(j2, 'sorties/s%C3%A91.json', {'v': 2}, base=R1); ok('modifié ailleurs', c == 200 and r['rev'] == 2); c, r = put(j1, 'sorties/s%C3%A91.json', {'v': 3}, base=R1); ok('modification sur une version dépassée : refusée', c == 409 and r['rev'] == 2, r)
    for n in ('../etc/passwd', 'sorties/../x.json', 'autre/x.json', 'sorties/a/b.json', 'sorties/' + 'a' * 300 + '.json', "sorties/x'; drop table comptes;--.json"): ok('nom refusé : ' + n[:28], put(j1, n, {})[0] == 400)
    ok('contenu non compressé refusé', va('PUT', '/v1/donnee?nom=sorties%2Fz.json&base=0&maj=5', b'{"a":1}', j1)[0] == 400); ok('trop gros refusé', va('PUT', '/v1/donnee?nom=sorties%2Fz.json&base=0&maj=5', b'\x1f\x8b' + b'0' * 3_000_001, j1)[0] == 413)
    jv = compte('voisin@exemple.fr'); ok('le voisin ne voit rien', va('GET', '/v1/donnees', j=jv)[1]['l'] == [] and va('GET', '/v1/donnee?nom=sorties%2Fs%25C3%25A91.json', j=jv)[0] == 404)
    L = []; T = [threading.Thread(target=lambda i=i: L.append(put(j1, f'traces/t{i}.json', {'i': i})[1].get('rev'))) for i in range(30)]; [x.start() for x in T]; [x.join() for x in T]; ok('trente envois en même temps : aucune révision perdue ni double', sorted(L) == list(range(3, 33)), L)
    L = []; T = [threading.Thread(target=lambda i=i: L.append(put(j1, 'traces/course.json', {'i': i})[0])) for i in range(8)]; [x.start() for x in T]; [x.join() for x in T]; ok('huit écritures du même objet : une seule gagne', sorted(L) == [200] + [409] * 7, L)
    r = va('GET', '/v1/donnees?depuis=30', j=j1)[1]; ok('seulement les nouveautés', [x[1] for x in r['l']] == [31, 32, 33] and r['rev'] == 33, r)
    c, r = put(j1, 'traces/t1.json', None, base=next(x[1] for x in va('GET', '/v1/donnees', j=j1)[1]['l'] if x[0] == 'traces/t1.json')); ok('suppression signalée aux autres', c == 200 and va('GET', '/v1/donnees?depuis=33', j=j2)[1]['l'][0][3] == 1 and va('GET', '/v1/donnee?nom=traces%2Ft1.json', j=j2)[0] == 404)
    o = sql("select octets, (select sum(taille) from objets where compte = comptes.id) from comptes where mail = 'quentin@exemple.fr'").fetchone(); ok('place comptée juste', o[0] == o[1], o); sql("update comptes set quota = octets + 10 where mail = 'quentin@exemple.fr'"); ok('place pleine : dit clairement', put(j1, 'photos/p.json', {'d': 'x' * 400})[0] == 507); sql("update comptes set quota = 1e9 where mail = 'quentin@exemple.fr'")
    c, t = va('GET', C + 'export', j=j1, brut=True); z = zipfile.ZipFile(io.BytesIO(t)); ok('export complet', c == 200 and len(z.namelist()) == 32 and json.loads(gzip.decompress(z.read('sorties/s%C3%A91.json.gz')))['v'] == 2, z.namelist()[:3])
    b.lance(); ok('redémarrage : toujours connecté, rien perdu', len(va('GET', '/v1/donnees', j=j1)[1]['l']) == 32)
    # mot de passe
    ok('changer demande l’ancien', va('POST', C + 'mdp', dict(ancien='faux faux faux', mdp='nouvelle phrase 1'), j1)[0] == 403); ok('changé', va('POST', C + 'mdp', dict(ancien=M, mdp='nouvelle phrase 1'), j1)[0] == 200 and va('GET', '/v1/compte', j=j1)[0] == 200 and va('GET', '/v1/compte', j=j2)[0] == 401 and poste()[-1]['quoi'] == 'change')
    n = len(poste()); ok('oubli, adresse inconnue : même réponse, aucun courriel', va('POST', C + 'oublie', dict(mail='personne@exemple.fr')) == (200, {'ok': True}) and len(poste()) == n); va('POST', C + 'oublie', dict(mail='quentin@exemple.fr')); c, r = va('POST', C + 'refait', dict(mail='quentin@exemple.fr', code=code('quentin@exemple.fr'), mdp='encore une phrase 2')); ok('mot de passe refait, anciens appareils déconnectés', c == 200 and va('GET', '/v1/compte', j=j1)[0] == 401, r); j1 = r['jeton']; ok('les données sont toujours là', len(va('GET', '/v1/donnees', j=j1)[1]['l']) == 32)
    j3 = va('POST', C + 'entre', dict(mail='quentin@exemple.fr', mdp='encore une phrase 2'), ip='10.0.0.5')[1]['jeton']; va('POST', C + 'sort', dict(autres=1), j1); ok('déconnecter les autres', va('GET', '/v1/compte', j=j3)[0] == 401 and va('GET', '/v1/compte', j=j1)[0] == 200); va('POST', C + 'sort', {}, jv); ok('se déconnecter', va('GET', '/v1/compte', j=jv)[0] == 401)
    # pages d'autres sites
    va('OPTIONS', C + 'entre', Origin='https://pirate.example', brut=True); x = va.h['Access-Control-Allow-Origin']; va('OPTIONS', C + 'entre', Origin='https://neve-app.fr', brut=True); ok('seuls l’appli et le site peuvent appeler', x is None and va.h['Access-Control-Allow-Origin'] == 'https://neve-app.fr')
    ok('suppression : mot de passe demandé', va('POST', C + 'supprime', dict(mdp='faux faux faux'), j1)[0] == 403 and va('POST', C + 'supprime', dict(mdp='encore une phrase 2'), j1)[0] == 200); ok('plus aucune trace', sql("select (select count(*) from comptes where mail = 'quentin@exemple.fr') + (select count(*) from objets o join comptes c on c.id = o.compte where c.mail = 'quentin@exemple.fr') + (select count(*) from objets where nom like 'traces/%')").fetchone()[0] == 0 and va('GET', '/v1/compte', j=j1)[0] == 401)
    for n, m, p, d in (('page inconnue', 'GET', '/v1/autre', None), ('texte illisible', 'POST', C + 'entre', b'\xff\xfe'), ('liste', 'POST', C + 'entre', b'[1]'), ('énorme', 'POST', C + 'entre', b'{"a":"' + b'x' * 9000 + b'"}')): c, r = va(m, p, d); ok(n + ' : erreur propre', c in (400, 404, 413), (c, r))
    # la copie de nuit se restaure pour de vrai
    import subprocess, tempfile, shutil
    from base import B
    jr = compte('copie@exemple.fr', ip='10.0.9.9'); put(jr, 'sorties/c.json', {'v': 'gardé'}); d = tempfile.mkdtemp(); subprocess.run([os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'serveur', 'copie.sh')], env={**os.environ, 'NEVE_COPIES': d, 'NEVE_BASE': b.dsn, 'PATH': B + ':' + os.environ['PATH']}, check=True); sql('create database retour'); subprocess.run([B + '/pg_restore', '-d', b.dsn.replace('dbname=postgres', 'dbname=retour'), os.path.join(d, os.listdir(d)[0])], check=True)
    r = psycopg.connect(b.dsn.replace('dbname=postgres', 'dbname=retour')).execute("select contenu from objets where nom = 'sorties/c.json'").fetchone(); ok('copie de nuit restaurée', json.loads(gzip.decompress(r[0]))['v'] == 'gardé'); shutil.rmtree(d)
    print('RATÉS', rate)
finally: b.fin()
sys.exit(bool(rate))
