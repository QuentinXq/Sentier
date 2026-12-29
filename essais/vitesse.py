"""Mesure le temps de réponse des services utilisés pour un tracé."""
import time,urllib.request as R,urllib.parse as U,json,statistics as S
def t(u):
    a=time.time()
    try:
        r=R.Request(u,headers={'User-Agent':'Neve-essai'});n=len(R.urlopen(r,timeout=40).read());return time.time()-a,n
    except Exception as e:return time.time()-a,str(e)[:60]
B=lambda *p:'https://brouter.de/brouter?'+U.urlencode({'lonlats':'|'.join(f'{x:.6f},{y:.6f}' for x,y in p),'profile':'hiking-mountain','alternativeidx':0,'format':'geojson'})
C=(0.75,42.98)
for nom,d in(('300 m',.003),('1 km',.01),('5 km',.045),('15 km',.13)):
    l=[t(B(C,(C[0]+d,C[1]-d*.4))) for _ in range(5)];print('BRouter',nom,[f'{x[0]:.2f}' for x in l],l[0][1])
for n in(50,150):
    p=[(6.87+i*.0002,45.92) for i in range(n)];u='https://data.geopf.fr/altimetrie/1.0/calcul/alti/rest/elevation.json?'+U.urlencode({'lon':'|'.join(f'{x:.6f}' for x,_ in p),'lat':'|'.join(f'{y:.6f}' for _,y in p),'resource':'ign_rge_alti_wld','delimiter':'|','indent':'false','measures':'false','zonly':'true'})
    l=[t(u) for _ in range(4)];print('IGN',n,[f'{x[0]:.2f}' for x in l],l[0][1])
