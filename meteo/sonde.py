import sys, os, json, datetime as d, requests, alertes as A
D=sys.argv[1]; os.makedirs(D,exist_ok=True); J=d.date.today()
O={'Origin':'sentier://localhost','User-Agent':'Mozilla/5.0 neve-app.fr'}
def g(n,u,max=400000,**k):
    try:
        r=requests.get(u,headers=O,timeout=40,**k); open(f'{D}/{n}','wb').write(r.content[:max]); print(n,r.status_code,len(r.content),r.headers.get('content-type'),'ACAO',r.headers.get('access-control-allow-origin')); return r
    except Exception as e: print(n,'ECHEC',type(e).__name__,str(e)[:150])
A.TETE.update(A.cle(False))
for i in (3,1,66,40):
    try:
        r=A.lit('DPBRA/v1/massif/BRA',**{'id-massif':i,'format':'xml'}); open(f'{D}/bra{i}.xml','wb').write(r.content) if r is not None else print('bra',i,'vide')
    except Exception as e: print('bra',i,type(e).__name__,e)
g('eaws-fr.json',f'https://static.avalanche.report/eaws_bulletins/{J}/{J}-FR.json')
g('eaws-it.json',f'https://static.avalanche.report/eaws_bulletins/{J}/{J}-IT-23.json',60000)
g('slf.json','https://aws.slf.ch/api/bulletin/caaml/fr/json',60000)
x=g('c2c.json','https://api.camptocamp.org/outings?bbox=730000,5740000,790000,5800000&limit=10&pl=fr',60000)
try:
    i=x.json()['documents'][0]['document_id']; g('c2c1.json',f'https://api.camptocamp.org/outings/{i}?cook=fr')
except Exception as e: print(e)
g('c2c-lic.json','https://api.camptocamp.org/articles/106728?cook=fr')
g('c2c-cgu.json','https://api.camptocamp.org/articles/106727?cook=fr')
g('dialog.xml','https://dialog.beta.gouv.fr/api/regulations.xml',300000)
g('dialog-stat.json','https://dialog.beta.gouv.fr/api/doc.json',80000)
g('dir.xml','http://tipi.bison-fute.gouv.fr/bison-fute-ouvert/publicationsDIR/Evenementiel-DIR/grt/RRN/content.xml',300000)
g('prev.json','https://previous-runs-api.open-meteo.com/v1/forecast?latitude=45.9,45.4&longitude=6.9,6.1&elevation=2500,1800&hourly=temperature_2m,temperature_2m_previous_day1,wind_gusts_10m,wind_gusts_10m_previous_day1,precipitation_previous_day1&models=meteofrance_seamless,icon_seamless,ecmwf_ifs025,gfs_seamless&past_days=3&forecast_days=1')
g('dg-h.json','https://www.data.gouv.fr/api/1/datasets/donnees-climatologiques-de-base-horaires/',900000)
g('refuges.json','https://www.refuges.info/api/bbox?bbox=6.8,45.8,7.1,46&nb_points=30&format=geojson&detail=complet',90000)
for nom,q in (('ov-glace','[out:json][timeout:30];nwr[natural=glacier](around:30,45.9100,6.9280,45.8326,6.8652);out tags 10;'),('ov-gue','[out:json][timeout:30];nwr[ford](45.0,6.0,45.4,6.6);out tags center 10;'),('ov-col','[out:json][timeout:50];way[highway~"^(primary|secondary|tertiary)$"][~"(conditional|snowplowing|winter)"~"."](44.0,5.8,46.3,7.1);out tags center 60;')):
    try: r=requests.post('https://overpass-api.de/api/interpreter',data={'data':q},headers={'User-Agent':'neve-app.fr'},timeout=60); open(f'{D}/{nom}.json','wb').write(r.content[:60000]); print(nom,r.status_code,len(r.content))
    except Exception as e: print(nom,e)
