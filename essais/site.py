"""Ouvre le vrai site, avec la vraie carte et les vraies données, et garde des captures."""
import sys,os
from playwright.sync_api import sync_playwright
U=sys.argv[1];os.makedirs('captures',exist_ok=True);ko=0
def v(n,c,d=''):
    global ko;ko+=not c;l=('ok  ' if c else 'KO  ')+n+(' '+str(d) if d!='' else '');print(l,flush=True);open('captures/resultat.txt','a').write(l+'\n')
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']);c=b.new_context(viewport={'width':1440,'height':860},locale='fr-FR',timezone_id='Europe/Paris');g=c.new_page();err=[];rate=[]
    g.on('pageerror',lambda e:err.append(str(e)[:200]));g.on('requestfailed',lambda r:rate.append(r.url[:110]+' '+str(r.failure)[:50]));P=lambda n:g.screenshot(path=f'captures/{n}.png')
    g.goto(U);g.wait_for_timeout(12000);v('site ouvert',g.evaluate("document.querySelector('#load').hidden&&document.querySelectorAll('#nav button').length===2"))
    g.evaluate("Carte.map.jumpTo({center:[6.87,45.93],zoom:12})");g.wait_for_timeout(15000);v('vraie carte',g.evaluate("Carte.map.areTilesLoaded()"));P('carte')
    w=g.evaluate("""async()=>{const at=async f=>{const t=performance.now();while(!f()&&performance.now()-t<60000)await new Promise(k=>setTimeout(k,10));return Math.round(performance.now()-t)};Trace.nouveau('rando');await Trace.ajoute([6.8694,45.9237]);await new Promise(k=>setTimeout(k,2500));const o=[];for(const p of[[6.8870,45.9400],[6.8990,45.9560]]){Trace.ajoute(p);const s=Trace.t.segs.at(-1),a=await at(()=>s.prov!==1),b=await at(()=>!s.prov);o.push([a,a+b,s.prov||0])}App.actions.finTrace();return o}""");v('chemin immédiat, puis confirmé (ms)',all(x[0]<2500 for x in w),w);g.wait_for_timeout(15000)
    v('tracé sur les sentiers',g.evaluate("!!Trace.t.prof"),g.evaluate("Trace.t.prof&&[Math.round(Trace.t.prof.pts.at(-1).d),Math.round(Trace.t.prof.dp)]"));P('trace')
    g.evaluate("App.actions.volet({dataset:{v:'cond'},classList:{contains:()=>false}})");g.wait_for_timeout(6000);P('conditions');v('prévision aux heures de passage',g.evaluate("Array.isArray(Trace.wx)&&Trace.wx.length"))
    w=g.evaluate("Frais.verifie().then(()=>Frais.E.map(x=>[x[0],x[1]&&x[1].ok?'à jour':x[1]&&x[1].t?'en retard':'illisible']))")
    for n,e in w: v('source '+n,e!='illisible',e)
    # chaque prévision, au même moment, à des endroits très différents
    for n,q,z,mini in(('Chamonix',[6.869,45.924],1035,7),('Refuge du Goûter',[6.8306,45.8508],3817,6),('Barre des Écrins',[6.36,44.922],4102,5),('Luchon',[.59,42.79],630,5)):
        w=g.evaluate("""async([p,z])=>{const f=new Date();f.setDate(f.getDate()+1);const x=await Croise.point(p,z,jourISO(),jourISO(f)),k=x.heures.findIndex(h=>h===jourISO(f)+'T12:00'),r=v=>v==null?'-':Math.round(v*10)/10;return Object.entries(x.src).map(([n,s])=>`${n} : ${r(s.t[k])}°, vent ${r(s.v[k])}, raf ${r(s.raf[k])}, ${r(s.mm[k])} mm, iso ${r(s.iso[k])}, code ${s.code[k]}`)}""",[q,z]);v(f'{n}, demain midi : {len(w)} prévisions',len(w)>=mini,'\n   '+'\n   '.join(w))
    for n,q,z,mini in(('Goûter',[6.8306,45.8508],3817,4),('Chamonix',[6.869,45.924],1035,4),('Chamechaude',[5.788,45.288],2082,4),('Grenoble',[5.72,45.19],240,4),('Pic du Midi',[.1426,42.9372],2877,3),('Monte Cinto',[8.945,42.38],2706,3)):
        w=g.evaluate("""async([p,z])=>{const E=await Etages.etudie(p,z),J=new Date();J.setDate(J.getDate()+1);return [E.noms.length,Etages.phrase(E.h[0].a),Etages.journee(E,jourISO(J)),E.h.filter((x,i)=>i%6===0).map(x=>new Date(x.t).getHours()+'h '+x.l.map(l=>[l.nom.slice(0,3),l.e,Math.round(l.base??-1),Math.round(l.haut??-1),Math.round(l.plaf??-1)].join('/')).join(' ')).join(String.fromCharCode(10)+'      ')]}""",[q,z]);v(f'nuages {n} ({z} m)',w[0]>=mini,'\n   '+'\n   '.join(map(str,w)))
    g.evaluate("App.fiche({genre:'sommet',nom:'Chamechaude',p:[5.788,45.288],alt:2082,src:'essai'})");g.wait_for_timeout(9000);g.evaluate("(()=>{const e=document.querySelector('.etg');if(e)e.previousElementSibling.previousElementSibling.scrollIntoView({block:'start'})})()");g.wait_for_timeout(700);P('etages')
    g.evaluate("App.fiche({genre:'refuge',nom:'Refuge du Goûter',p:[6.8306,45.8508],alt:3817,src:'essai'})");g.wait_for_timeout(9000);g.evaluate("(()=>{const d=[...document.querySelectorAll('#panel details')].find(e=>/km\\/h/.test(e.textContent));if(d){d.open=true;d.scrollIntoView({block:'start'})}})()");g.wait_for_timeout(800);P('sources')
    g.evaluate("App.actions.fermeTrace&&void 0");g.reload();g.wait_for_timeout(9000)
    for k in('vent','temp','pluie','neige','nuages','avalanche','radar'):
        g.evaluate("k=>void App.actions.cx({dataset:{k}})",k);g.wait_for_timeout(20000);t=g.inner_text('#panel').replace('\n',' ')[:160];v('carte '+k,not any(m in t for m in('ne répond','indisponible','Réessa','charge')),t);P('meteo-'+k)
    g.evaluate("void App.actions.cx({dataset:{k:'nuages'}})");g.wait_for_timeout(9000);g.evaluate("Carte.map.jumpTo({center:[6.3,45.6],zoom:7.2});void App.actions.cxEtg({dataset:{i:1}})");g.wait_for_timeout(4000);g.evaluate("(e=>{e.value=30;e.dispatchEvent(new Event('input',{bubbles:true}))})(document.querySelector('#cxt'))");g.wait_for_timeout(15000);t=g.inner_text('#panel').replace('\n',' ')[:200];v('carte nuages bas','bas' in t and 'ne répond' not in t,t);P('nuages-bas')
    v('aucune erreur',not err,err[:4]);open('captures/resultat.txt','a').write('requêtes ratées :\n'+'\n'.join(sorted(set(rate))[:40])+'\n')
sys.exit(ko>0)
