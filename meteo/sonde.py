"""Essai ponctuel : forme des réponses observations et radar (données publiques). À retirer ensuite."""
import gzip, io, sys, requests
import alertes as A
A.TETE.update(A.cle())
def g(c, **q):
    try: r = requests.get(A.API + c, params=q, headers={**A.TETE, 'accept': '*/*'}, timeout=60)
    except Exception as e: return None, type(e).__name__
    return r, f"{c} {q or ''} -> {r.status_code} {r.headers.get('content-type')} {len(r.content)}"
def note(t): print('::notice::' + t.replace('%', '%25').replace('\n', '%0A')[:3500])
o = []
import datetime as d
H = d.datetime.now(d.timezone.utc).replace(minute=0, second=0, microsecond=0).strftime('%Y-%m-%dT%H:%M:%SZ')
for c, q in [('DPPaquetObs/v2/paquet/stations/infrahoraire-6m', {'format': 'csv'}), ('DPPaquetObs/v2/paquet/infrahoraire-6m', {'format': 'csv'}), ('DPPaquetObs/v2/paquet/stations/horaire', {'date': H, 'format': 'csv'}), ('DPPaquetObs/v2/paquet/horaire', {'id-departement': '74', 'format': 'csv'}), ('DPPaquetObs/v2/liste-stations', {}), ('DPObs/v2/liste-stations', {}), ('DPObs/v2/station/horaire', {'id_station': '74056001', 'format': 'json'})]:
    r, t = g(c, **q); o.append(t + ('\n   ' + r.text[:420].replace('\n', ' // ') if r is not None else ''))
note('\n'.join(o)); o = []
for c in ('DPRadar/v1/mosaiques/METROPOLE/observations', 'DPRadar/v1/mosaiques/METROPOLE/observations/REFLECTIVITE', 'DPRadar/v1/mosaiques/METROPOLE/observations/LAME_D_EAU'):
    r, t = g(c); o.append(t + ('\n   ' + r.text[:700] if r is not None else ''))
note('\n'.join(o))
for n, m in (('REFLECTIVITE', 1000), ('LAME_D_EAU', 1000), ('LAME_D_EAU', 500)):
    r, t = g(f'DPRadar/v1/mosaiques/METROPOLE/observations/{n}/produit', maille=m); o = [t]
    if r is not None and r.status_code == 200:
        b = r.content; o.append(f"{b[:8]!r} {r.headers.get('content-disposition')}")
        if b[:2] == b'\x1f\x8b': b = gzip.decompress(b)
        if b[:4] == b'\x89HDF':
            import h5py
            def v(k, x):
                a = {i: (j if not hasattr(j, 'tolist') else j.tolist()) for i, j in x.attrs.items()}; o.append(f"{k} {getattr(x, 'shape', '')} {getattr(x, 'dtype', '')} {str(a)[:520]}")
            h5py.File(io.BytesIO(b)).visititems(v)
    elif r is not None: o.append(r.text[:300])
    note('\n'.join(o))
