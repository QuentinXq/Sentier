import sys
from playwright.sync_api import sync_playwright
L={'a1':([6.215,45.835],11.3,0,0),'a2':([6.21,45.825],12,0,0),'a3':([6.195,45.86],11.2,0,0),'a4':([6.235,45.815],11.7,0,0)}
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    f=sys.argv[1]
    for n,(c,z,pi,be) in L.items():
        try:
            w=420 if pi else 640;x=b.new_context(viewport={'width':w,'height':w},locale='fr-FR');g=x.new_page();g.set_default_timeout(90000);g.goto('https://neve-app.fr/tracer/');g.wait_for_timeout(6000);g.evaluate("f=>{Object.assign(Regl.couches,{sentiers:false,refuges:false,parkings:false,courbes:false});App.actions.fond({dataset:{v:f}})}",f);g.wait_for_timeout(3000)
            g.evaluate("""([c,z,pi,be])=>{const m=Carte.map;m.setMaxPitch(80);if(pi)m.setTerrain({source:'dem',exaggeration:1.25});m.jumpTo({center:c,zoom:z,pitch:pi,bearing:be})}""",[c,z,pi,be]);g.wait_for_timeout(8000)
            try:g.wait_for_function("Carte.map.areTilesLoaded()",timeout=60000)
            except Exception:print('lent',f,n)
            d=g.evaluate("""()=>new Promise(k=>{const m=Carte.map;for(const l of m.getStyle().layers)if(l.type==='symbol')m.setLayoutProperty(l.id,'visibility','none');setTimeout(()=>{m.once('render',()=>k(m.getCanvas().toDataURL('image/png')));m.triggerRepaint()},2500)})""")
            import base64;open(f'sortie/{n}-{f}.png','wb').write(base64.b64decode(d.split(',')[1]));print(f,n,len(d),flush=True);x.close()
        except Exception as e:print('KO',f,n,str(e)[:200],flush=True)
