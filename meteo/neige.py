"""Neige vue par satellite à 20 m (Copernicus, produit officiel FSC tiré de Sentinel-2), réduite pour Névé. Usage : neige.py <dossier> <ancien dossier>.

Pour chaque point on garde la dernière vue sans nuage, avec son jour et sa fiabilité. Un octet par point :
0 jamais vu depuis 16 jours, sinon 1 + classe * 48 + (24 si fiabilité minimale) + jour modulo 24.
Classes : 0 sans neige (moins de 5 %), 1 moins de 25 %, 2 moins de 50 %, 3 moins de 75 %, 4 au-delà.
Blocs PNG de 1024 points : niveau 10 (environ 27 m), et niveau 7 pour les vues d'ensemble.
Secrets : COPERNICUS_CLE et COPERNICUS_SECRET (clés S3 du compte dataspace.copernicus.eu).
"""
import concurrent.futures as F, datetime as d, io, json, math, os, re, sys, time
import numpy as np
P, Z, ZL, GARDE, JOURS, MONDE = 1024, 10, 7, 16, 16, 20037508.342789244
ZONES = [[5.3, 43.65, 13.1, 47.75], [-1.9, 42.2, 3.1, 43.3], [8.5, 41.35, 9.6, 43.05], [2.2, 43.9, 4.7, 45.9], [5.4, 45.9, 7.4, 48.25]]
CAT = 'https://catalogue.dataspace.copernicus.eu/odata/v1/Products'
jour = lambda t: (t - d.date(1970, 1, 1)).days
tx = lambda lo, z=Z: (lo + 180) / 360 * 2 ** z
ty = lambda la, z=Z: (1 - math.asinh(math.tan(math.radians(la))) / math.pi) / 2 * 2 ** z


def blocs():
    o = set()
    for a, b, c, e in ZONES: o |= {(x, y) for x in range(int(tx(a)), int(tx(c)) + 1) for y in range(int(ty(e)), int(ty(b)) + 1)}
    return o


def scenes(now):
    """[(nom, instant, chemin S3)] des seize derniers jours, de la plus ancienne à la plus récente."""
    import requests
    o = {}
    for a, b, c, e in ZONES:
        q = {'$filter': f"Collection/Name eq 'CLMS' and startswith(Name,'CLMS_WSI_FSC_020m') and ContentDate/Start gt {now - d.timedelta(days=JOURS):%Y-%m-%dT%H:%M:%SZ} and OData.CSC.Intersects(area=geography'SRID=4326;POLYGON(({a} {b},{c} {b},{c} {e},{a} {e},{a} {b}))')", '$orderby': 'ContentDate/Start asc', '$top': 1000}
        for essai in range(3):
            r = requests.get(CAT, params=q, timeout=120)
            if r.ok: break
            time.sleep(10)
        r.raise_for_status()
        for v in r.json()['value']: o[v['Name']] = (v['Name'], v['ContentDate']['Start'], v['S3Path'].lstrip('/').removeprefix('eodata/'))
    return sorted(o.values(), key=lambda x: x[1])


def client():
    import boto3
    from botocore.config import Config
    c = [re.sub(r'\s|["\']', '', os.environ.get(k, '')) for k in ('COPERNICUS_CLE', 'COPERNICUS_SECRET')]
    if not all(c): raise SystemExit('::warning::Secrets Copernicus absents : pas de neige par satellite.')
    return boto3.client('s3', endpoint_url='https://eodata.dataspace.copernicus.eu', aws_access_key_id=c[0], aws_secret_access_key=c[1], region_name='default', config=Config(connect_timeout=20, read_timeout=120, retries={'max_attempts': 4}, max_pool_connections=12))


def code(v, q, n):
    """Valeurs du produit -> octets de Névé. Nuage, eau et absence de donnée restent à 0."""
    ok = v <= 100; c = np.digitize(v, (5, 25, 50, 75)).astype(np.uint8); return np.where(ok, 1 + c * 48 + (q == 3) * 24 + n % 24, 0).astype(np.uint8)


def age(o, auj):
    """Âge en jours d'un octet non nul."""
    return (auj - (o.astype(np.int16) - 1) % 24) % 24


def fond(a, b, auj):
    """Superpose b (scène) à a (mosaïque) : le plus récent gagne. À jour égal, la mesure la plus fiable."""
    A, B = np.where(a > 0, age(a, auj), 99), np.where(b > 0, age(b, auj), 99); fa, fb = (a.astype(np.int16) - 1) // 24 % 2, (b.astype(np.int16) - 1) // 24 % 2
    return np.where((b > 0) & ((B < A) | (B == A) & (fb < fa)), b, a)


def lis(s3, sc, B):
    """Une scène projetée sur les blocs qu'elle touche : { bloc : octets }."""
    import rasterio
    from rasterio.transform import from_bounds
    from rasterio.warp import Resampling, reproject, transform_bounds
    nom, t, ch = sc; g = lambda f: rasterio.open(io.BytesIO(s3.get_object(Bucket='eodata', Key=f'{ch}/{nom}_{f}.tif')['Body'].read())); a, q = g('FSCOG'), g('FSCOG-QA'); V, Q = a.read(1), q.read(1)
    if V.shape != Q.shape or not set(np.unique(V[V > 100])) <= {205, 210, 255}: raise ValueError('codes inattendus')
    v = code(V, Q, jour(d.date.fromisoformat(t[:10]))); o = {}; W = 2 * MONDE / 2 ** Z; x0, y0, x1, y1 = transform_bounds(a.crs, 'EPSG:4326', *a.bounds)
    for x in range(int(tx(x0)), int(tx(x1)) + 1):
        for y in range(int(ty(y1)), int(ty(y0)) + 1):
            if (x, y) not in B: continue
            r = np.zeros((P, P), np.uint8); reproject(v, r, src_transform=a.transform, src_crs=a.crs, dst_transform=from_bounds(x * W - MONDE, MONDE - (y + 1) * W, (x + 1) * W - MONDE, MONDE - y * W, P, P), dst_crs='EPSG:3857', resampling=Resampling.nearest, src_nodata=0, dst_nodata=0)
            if r.any(): o[x, y] = r
    return o


def ensemble(M):
    """Niveau 7 : un point sur huit de chaque bloc."""
    o = {}
    for (x, y), a in M.items(): b = o.setdefault((x >> 3, y >> 3), np.zeros((P, P), np.uint8)); i, j = (y & 7) * 128, (x & 7) * 128; b[i:i + 128, j:j + 128] = a[4::8, 4::8]
    return o


def main(sortie, ancien):
    import cv2
    now = d.datetime.now(d.timezone.utc); auj = jour(now.date()); B = blocs(); A = None; M = {}
    try: A = json.load(open(f'{ancien}/neige20.json'))
    except (OSError, ValueError): pass
    if A and A['v'] == 1 and os.environ.get('TOUT_DE_SUITE') != 'true' and now - d.datetime.fromisoformat(A['lu']) < d.timedelta(hours=3): print('fait il y a moins de trois heures'); return
    S = scenes(now); vues = set(A['scenes']) if A else set(); N = [s for s in S if s[0] not in vues]; print(len(S), 'scènes sur seize jours,', len(N), 'nouvelles')
    if not S: raise SystemExit('::warning::Catalogue Copernicus vide')
    if not N: return
    s3 = client()
    if A:
        d0 = open(f'{ancien}/neige20.bin', 'rb').read()
        for k, (a, n) in A['b'].items():
            z, x, y = map(int, k.split('/'))
            if z == Z and (x, y) in B:
                m = cv2.imdecode(np.frombuffer(d0[a:a + n], np.uint8), cv2.IMREAD_UNCHANGED); m[(m > 0) & (age(m, auj) > GARDE)] = 0; M[x, y] = m
    rate, lues, plus = [], [], None
    with F.ThreadPoolExecutor(6) as ex:
        for i in range(0, len(N), 12):  # par paquets : une scène dépliée pèse 60 Mo
            for s, f in [(s, ex.submit(lis, s3, s, B)) for s in N[i:i + 12]]:
                try: r = f.result()
                except Exception as e:
                    rate.append(s[0]); print('raté', s[0], type(e).__name__)
                    if len(rate) == 5 and not lues: raise SystemExit('::warning::Copernicus refuse les clés ou ne répond pas.')
                    continue
                for k, v in r.items(): M[k] = fond(M.get(k, np.zeros((P, P), np.uint8)), v, auj)
                lues.append(s[0]); plus = s[1]
    if not lues: raise SystemExit('::warning::Aucune scène lue')
    t = max([plus] + ([A['t']] if A else [])); os.makedirs(f'{sortie}/site', exist_ok=True); f = f'neige20-{now:%Y%m%d%H%M}.bin'; I, n = {}, 0
    with open(f'{sortie}/{f}', 'wb') as g:
        for z, L in ((ZL, ensemble(M)), (Z, M)):
            for (x, y), a in sorted(L.items()):
                if not a.any(): continue
                b = cv2.imencode('.png', a, [cv2.IMWRITE_PNG_COMPRESSION, 9])[1].tobytes(); g.write(b); I[f'{z}/{x}/{y}'] = [n, len(b)]; n += len(b); open(f'{sortie}/site/{z}-{x}-{y}.png', 'wb').write(b)
    # une scène ratée n'est pas retenue : elle sera relue au prochain passage
    json.dump({'v': 1, 'lu': now.isoformat(timespec='seconds'), 't': t, 'f': f, 'scenes': sorted((vues & {s[0] for s in S}) | set(lues)), 'b': I}, open(f'{sortie}/neige20.json', 'w'), separators=(',', ':'))
    v = np.concatenate([a[::16, ::16].ravel() for a in M.values()]); w = v[v > 0]; ag = age(w, auj)
    print(f'::notice::Neige : {len(lues)} scènes, {len(rate)} ratées, dernière {t}, {len(I)} blocs, {n / 1e6:.1f} Mo ; vu {100 * len(w) / len(v):.0f} %25, enneigé {100 * np.mean((w - 1) // 48 > 0):.0f} %25, âge moyen {ag.mean():.1f} j')


if __name__ == '__main__': main(sys.argv[1], sys.argv[2])
