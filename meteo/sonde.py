import sys,requests
D=sys.argv[1]; O={'Origin':'sentier://localhost','User-Agent':'Mozilla/5.0 neve-app.fr'}
for n,u in (('com','https://www.refuges.info/api/commentaires?id_point=385,10676,121,120&format_texte=texte'),('ct','https://www.refuges.info/api/contributions?format=json&type=commentaires&nombre=40&format_texte=texte&avec_texte=1'),('pol','https://www.refuges.info/api/polygones?bbox=6.8,45.8,7.0,46&type_polygon=1&type_geom=polylines'),('ct2','https://www.refuges.info/api/contributions?format=json&type=points,commentaires&nombre=8&massif=3&format_texte=texte')):
    r=requests.get(u,headers=O,timeout=40); print('##',n,r.status_code,len(r.content),r.headers.get('access-control-allow-origin')); print(r.text[:5000])
