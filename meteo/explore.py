from playwright.sync_api import sync_playwright
L={'cervin':([7.655,45.988],12.2,68,195),'annecy':([6.215,45.84],12.4,62,150),'mtblanc':([6.88,45.90],12,66,215),'plat_annecy':([6.225,45.835],11.6,0,0),'plat_cervin':([7.665,45.985],12.6,0,0),'oeschinen':([7.735,46.495],13,60,150)}
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    for f in('sentier','satellite','relief','nuit'):
        g=b.new_context(viewport={'width':760,'height':760},locale='fr-FR').new_page();g.on('pageerror',lambda e:print('ERR',str(e)[:150]))
        g.goto('https://neve-app.fr/tracer/');g.wait_for_timeout(9000);g.evaluate("f=>void App.actions.fond({dataset:{v:f}})",f);g.wait_for_timeout(5000)
        g.add_style_tag(content="body>*:not(#map):not(:has(#map)),.maplibregl-control-container,.maplibregl-marker{visibility:hidden!important}")
        for n,(c,z,pi,be) in L.items():
            try:
                g.evaluate("""([c,z,pi,be])=>{const m=Carte.map;m.setMaxPitch(80);const s=Object.entries(m.getStyle().sources).filter(e=>e[1].type==='raster-dem');window.S=s.map(e=>e[0]);if(pi&&s.length)m.setTerrain({source:s[0][0],exaggeration:1.25});else m.setTerrain(null);for(const l of m.getStyle().layers)if(l.type==='symbol')m.setLayoutProperty(l.id,'visibility','none');m.jumpTo({center:c,zoom:z,pitch:pi,bearing:be})}""",[c,z,pi,be]);g.wait_for_timeout(9000)
                try:g.wait_for_function("Carte.map.areTilesLoaded()",timeout=25000)
                except Exception:print('lent',f,n)
                g.evaluate("(()=>{const m=Carte.map;for(const l of m.getStyle().layers)if(l.type==='symbol')m.setLayoutProperty(l.id,'visibility','none')})()");g.wait_for_timeout(1500);g.screenshot(path=f'sortie/{n}-{f}.png');print(f,n,g.evaluate("[S,!!Carte.map.getTerrain()]"),flush=True)
            except Exception as e:print('KO',f,n,str(e)[:200],flush=True)
