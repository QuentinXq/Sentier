// Carte : fonds, couches, relief 3D, position, repères.
'use strict';
const Carte = (() => {
  const C_IGN = '© IGN', R = (tiles, minzoom, maxzoom, attribution, tileSize = 256) => ({ type: 'raster', tiles: [tiles], minzoom, maxzoom, tileSize, attribution });
  const OFFICIELS = ['scan', 'plan', 'suisse', 'espagne'], NATIONALES = { scan: ['IGN 1:25 000', 'France'], plan: ['Plan IGN', 'France'], suisse: ['Swisstopo', 'Suisse'], espagne: ['IGN España', 'Espagne'] };
  const FR = [-5.3, 41.2, 9.7, 51.2], CH = [5.9, 45.8, 10.6, 47.9], ES = [-9.5, 35.8, 4.5, 43.9]; if (Regl.base === 'photo') Regl.base = 'satellite'; if (!Fond.HABITS[Regl.base] && !NATIONALES[Regl.base]) Regl.base = 'sentier';
  const sources = {
    ...Fond.sources, plan: { ...R(ADR.ign('GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2'), 0, 18, C_IGN), bounds: FR }, scan: { ...R(ADR.scan, 6, 16, C_IGN), bounds: FR }, suisse: { ...R(ADR.suisse, 0, 18, '© swisstopo'), bounds: CH }, espagne: { ...R(ADR.espagne, 5, 17, '© IGN España'), bounds: ES },
    sentiers: R(ADR.sentiers, 10, 17, '© Waymarked Trails'), pentes: { ...R(ADR.ign('GEOGRAPHICALGRIDSYSTEMS.SLOPES.MOUNTAIN'), 0, 17, C_IGN), bounds: [-5.3, 41.2, 9.7, 51.2] }, pentesCH: { ...R(ADR.suissePentes, 0, 17, '© swisstopo'), bounds: [5.9, 45.8, 10.6, 47.9] },
    dem: { type: 'raster-dem', tiles: [ADR.dem], tileSize: 512, maxzoom: 13, encoding: 'terrarium' },
    trace: { type: 'geojson', data: vide() }, candidats: { type: 'geojson', data: vide() }, enreg: { type: 'geojson', data: vide() }, moi: { type: 'geojson', data: vide() }, curseur: { type: 'geojson', data: vide() }, zones: { type: 'geojson', data: vide() }, zone: { type: 'geojson', data: vide() }, passages: { type: 'geojson', data: vide() }, activite: { type: 'geojson', data: vide() }, echap: { type: 'geojson', data: vide() }
  };
  function vide() { return { type: 'FeatureCollection', features: [] }; }
  const ras = (id, v = 'none', o = 1) => ({ id, type: 'raster', source: id, layout: { visibility: v }, paint: { 'raster-opacity': o, 'raster-fade-duration': 150 } }), larg = (a, b) => ['interpolate', ['linear'], ['zoom'], 8, a, 16, b], rond = { 'line-cap': 'round', 'line-join': 'round' };
  let vue; try { vue = JSON.parse(localStorage.getItem('sentier.vue')); } catch (e) {}
  maplibregl.setWorkerUrl('maplibre-worker.js');
  const map = new maplibregl.Map({
    container: 'stage', attributionControl: false, center: vue ? vue.c : [6.6, 45.6], zoom: vue ? vue.z : 7.2, maxPitch: 78, maxZoom: 18.4, minZoom: 3, renderWorldCopies: false, dragRotate: true, pitchWithRotate: true, fadeDuration: 0,
    style: { version: 8, sources, layers: [
      ...Fond.couches, ...OFFICIELS.map(i => ras(i)),
      ras('pentes', 'none', .55), ras('pentesCH', 'none', .55), { ...ras('sentiers', 'none', .62), minzoom: 10 },
      { id: 'pas-h', type: 'line', source: 'passages', layout: rond, paint: { 'line-color': '#ff6a00', 'line-width': larg(4, 14), 'line-blur': larg(3, 9), 'line-opacity': .22 } }, { id: 'pas-l', type: 'line', source: 'passages', layout: rond, paint: { 'line-color': '#ff3d00', 'line-width': larg(1, 3), 'line-opacity': .5 } },
      { id: 'ech-b', type: 'line', source: 'echap', layout: rond, paint: { 'line-color': '#fff', 'line-width': larg(4, 8), 'line-opacity': .8 } }, { id: 'ech-l', type: 'line', source: 'echap', paint: { 'line-color': '#1b9e4b', 'line-width': larg(2, 5), 'line-dasharray': [2, 1] } },
      { id: 'act-b', type: 'line', source: 'activite', layout: rond, paint: { 'line-color': '#fff', 'line-width': larg(6, 12) } }, { id: 'act-l', type: 'line', source: 'activite', layout: rond, paint: { 'line-color': ['get', 'c'], 'line-width': larg(3.5, 7) } },
      ...['zones', 'zone'].flatMap(s => [{ id: s + '-f', type: 'fill', source: s, filter: ['match', ['geometry-type'], ['Polygon', 'MultiPolygon'], true, false], paint: { 'fill-color': ['get', 'c'], 'fill-opacity': .14 } }, { id: s + '-l', type: 'line', source: s, layout: rond, paint: { 'line-color': ['get', 'c'], 'line-width': 3 } }]),
      { id: 'cand-b', type: 'line', source: 'candidats', layout: rond, paint: { 'line-color': '#fff', 'line-width': larg(5, 10) } }, { id: 'cand', type: 'line', source: 'candidats', layout: rond, paint: { 'line-color': ['get', 'c'], 'line-width': larg(3, 6), 'line-opacity': ['get', 'o'] } },
      { id: 'trace-b', type: 'line', source: 'trace', layout: rond, paint: { 'line-color': '#fff', 'line-width': larg(6, 12) } }, { id: 'trace-l', type: 'line', source: 'trace', filter: ['!', ['get', 'libre']], layout: rond, paint: { 'line-color': ['get', 'c'], 'line-width': larg(3.5, 7) } }, { id: 'trace-p', type: 'line', source: 'trace', filter: ['get', 'libre'], paint: { 'line-color': ['get', 'c'], 'line-width': larg(3.5, 7), 'line-dasharray': [1.6, 1] } },
      { id: 'enreg-l', type: 'line', source: 'enreg', layout: rond, paint: { 'line-color': '#ff2d92', 'line-width': larg(3, 6) } },
      { id: 'cur', type: 'circle', source: 'curseur', paint: { 'circle-radius': 8, 'circle-color': '#1c1c1e', 'circle-stroke-color': '#fff', 'circle-stroke-width': 3 } },
      { id: 'moi-h', type: 'circle', source: 'moi', paint: { 'circle-radius': 22, 'circle-color': '#0a7aff', 'circle-opacity': .18, 'circle-pitch-alignment': 'map' } }, { id: 'moi-p', type: 'circle', source: 'moi', paint: { 'circle-radius': 8, 'circle-color': '#0a7aff', 'circle-stroke-color': '#fff', 'circle-stroke-width': 3 } }
    ] }
  });
  map.addControl(new maplibregl.AttributionControl({ compact: true }), 'top-left'); map.touchZoomRotate.enableRotation();
  map.once('idle', () => { const a = $('.maplibregl-ctrl-attrib'); if (a) { a.classList.remove('maplibregl-compact-show'); a.removeAttribute('open'); } });
  const pret = new Promise(ok => map.once('styledata', () => { Fond.images(map); ok(); })); let actif = '', vetu = '', marques = new Map();
  const vis = (id, v) => map.getLayer(id) && map.setLayoutProperty(id, 'visibility', v ? 'visible' : 'none');
  // la carte Sentier reste toujours dessous : une carte nationale s'arrête à sa frontière sans laisser de blanc
  const habit = () => Fond.HABITS[Regl.base] && (navigator.onLine || Regl.base !== 'satellite' || (c => Zones.satIci([c.lng, c.lat]))(map.getCenter())) ? Regl.base : 'sentier';
  function applique() { const f = navigator.onLine || !NATIONALES[Regl.base] ? Regl.base : 'sentier', h = habit(), cle = h + Regl.couches.courbes + !!NATIONALES[f]; if (f !== actif) { actif = f; OFFICIELS.forEach(k => vis(k, k === f)); } if (cle !== vetu) { vetu = cle; document.documentElement.dataset.theme = !NATIONALES[f] && (h === 'satellite' || h === 'nuit') ? 'dark' : 'light'; Fond.habille(map, h, Regl.couches.courbes); map.setPaintProperty('trace-b', 'line-color', h === 'satellite' || h === 'nuit' ? '#0b1a10' : '#ffffff'); map.setPaintProperty('trace-b', 'line-blur', h === 'satellite' ? 3 : 0); map.setPaintProperty('trace-b', 'line-opacity', h === 'satellite' ? .55 : 1); } const c = Regl.couches; vis('sentiers', c.sentiers); vis('pentes', c.pentes); vis('pentesCH', c.pentes); }
  function relief() { const on = Regl.relief3d; if (!on) Bous.arrete(); try { map.setTerrain(on ? { source: 'dem', exaggeration: 1.25 } : null); if (map.setSky) map.setSky(on ? { 'sky-color': '#7fb4e6', 'horizon-color': '#dfeaf2', 'fog-color': '#dfe6ea', 'sky-horizon-blend': .6, 'horizon-fog-blend': .5, 'fog-ground-blend': .75 } : undefined); } catch (e) {} map.easeTo({ pitch: on ? 62 : 0, bearing: on ? map.getBearing() : 0, duration: 900 }); $('#b3d').setAttribute('aria-pressed', on); }
  const pose = (s, f) => { const o = map.getSource(s); o && o.setData(f ? (Array.isArray(f) ? { type: 'FeatureCollection', features: f } : f) : vide()); };
  const pt = p => ({ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: p } }), li = (c, properties = {}) => ({ type: 'Feature', properties, geometry: { type: 'LineString', coordinates: c } });
  // cadre la vue en tenant compte du panneau
  function marge() { const t = innerWidth >= 820, d = $('#dock').getBoundingClientRect(), h = $('#hud').getBoundingClientRect(); return t ? { left: 420, right: 70, top: 50, bottom: 50 } : { left: 34, right: 64, top: Math.min(h.bottom + 24, innerHeight * .17), bottom: Math.min(innerHeight - d.top + 26, innerHeight * .7) }; }
  /* ---------- boussole : l'aiguille montre le nord ; un appui remet le nord en haut, un autre oriente la carte avec le téléphone ---------- */
  const Bous = (() => {
    let suit = false, cap = null, lisse = null, EV = '', garde = 0; const montre = () => { const b = map.getBearing(); $('#aig').style.transform = `rotate(${-b}deg)`; $('#bous').classList.toggle('suit', suit); $('#bous').setAttribute('aria-label', suit ? 'Boussole : la carte suit le téléphone. Remettre le nord en haut' : Math.abs(b) > .5 ? 'Boussole : remettre le nord en haut' : 'Boussole : orienter la carte avec le téléphone'); };
    const lit = e => { let h = e.webkitCompassHeading; if (h == null && (e.absolute || EV === 'deviceorientationabsolute') && e.alpha != null) h = 360 - e.alpha; if (h == null || Number.isNaN(h) || e.webkitCompassAccuracy < 0) return; cap = (h + ((screen.orientation && screen.orientation.angle) || 0)) % 360; };
    const tour = () => { if (!suit) return; if (cap != null && !map.isMoving()) { if (lisse == null) lisse = map.getBearing(); const d = ((cap - lisse + 540) % 360) - 180; lisse = (lisse + d * .16 + 360) % 360; const r = ((lisse - map.getBearing() + 540) % 360) - 180; if (Math.abs(r) > .4) map.easeTo({ bearing: lisse, duration: 0, ...(posD && map.getBounds().contains(posD) ? { around: posD } : {}) }); } else lisse = null; requestAnimationFrame(tour); };
    function arrete() { if (!suit) return; suit = false; clearTimeout(garde); removeEventListener(EV, lit); montre(); }
    async function appuie() {
      if (suit || Math.abs(map.getBearing()) > .5) { arrete(); return map.easeTo({ bearing: 0, duration: 400 }); }
      const D = window.DeviceOrientationEvent; if (!D) return dit('Cet appareil n’a pas de boussole. L’aiguille montre quand même le nord de la carte.'); if (D.requestPermission) { let r = ''; try { r = await D.requestPermission(); } catch (e) {} if (r !== 'granted') return dit('Accès à la boussole refusé. Ferme l’appli puis rouvre-la pour l’autoriser.', 6000); }
      EV = 'ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation'; cap = lisse = null; suit = true; addEventListener(EV, lit); montre(); requestAnimationFrame(tour); garde = setTimeout(() => { if (suit && cap == null) { arrete(); dit('La boussole du téléphone ne répond pas. Éloigne-le du métal et fais un huit avec.', 6000); } }, 2500);
    }
    map.on('rotate', montre); map.on('rotatestart', e => { if (e.originalEvent) arrete(); }); montre(); return { appuie, arrete, get suit() { return suit; } };
  })();
  App.actions.boussole = Bous.appuie;
  function cadre(l, plat) { if (!l.length) return; Bous.arrete(); const b = new maplibregl.LngLatBounds(l[0], l[0]); l.forEach(p => b.extend([p[0], p[1]])); map.fitBounds(b, { padding: marge(), maxZoom: 15.5, duration: 900, pitch: plat ? 0 : map.getPitch(), bearing: plat ? 0 : map.getBearing() }); }
  // retour à plat, vu du dessus, cadré sur ces points
  function aPlat(l) { if (Regl.relief3d) { Regl.relief3d = false; Regl.sauve(); try { map.setTerrain(null); if (map.setSky) map.setSky(undefined); } catch (e) {} $('#b3d').setAttribute('aria-pressed', false); } cadre(l, true); }
  const ICO = { refuge: ['#a5522f', 'M4 13 12 5l8 8M6.5 11.500V19h11v-7.500M10 19v-4h4v4'], cabane: ['#7d6148', 'M4 13 12 5l8 8M6.500 11.500V19h11v-7.500'], gite: ['#b8431a', 'M4 13 12 5l8 8M6.500 11.500V19h11v-7.500M10 19v-4h4v4'], abri: ['#7d6148', 'M4 12 12 6l8 6M7 11v8M17 11v8'], eau: ['#0a84d6', 'M12 4c3.500 4.500 5.500 7.300 5.500 10a5.500 5.500 0 0 1-11 0c0-2.700 2-5.500 5.500-10Z'], source: ['#2b9fc4', 'M12 4c3.500 4.500 5.500 7.300 5.500 10a5.500 5.500 0 0 1-11 0c0-2.700 2-5.500 5.500-10Z'], village: ['#5d5d63', 'M4 19V11l4-3 4 3v8M12 19v-6h8v6M4 19h16'], magasin: ['#1b7a36', 'M5 9h14l-1 10H6ZM9 9a3 3 0 0 1 6 0'], col: ['#6b5ca5', 'M3 18c4 0 4-9 9-3 5-6 5 3 9 3'], sommet: ['#6b5ca5', 'm3 19 6-11 4 6 2-3 6 8Z'], ravito: ['#e8590c', 'M7 4v7a2 2 0 0 0 4 0V4M9 11v9M16 4c-2 2-2 7 0 8v8'], nuit: ['#40407f', 'M18 14A7 7 0 0 1 10 5a7.500 7.500 0 1 0 8 9Z'] };
  const icone = (g, t = 18) => { const i = ICO[g] || ICO.village; return `<span class="rond" style="background:${i[0]}"><svg width="${t}" height="${t}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${i[1]}"/></svg></span>`; };
  // repères cliquables par groupe ; ne recrée que ceux qui changent
  function reperes(groupe, liste, clic) { const g = marques.get(groupe) || new Map(), ids = new Set(liste.map(l => l.id)); for (const [id, m] of g) if (!ids.has(id)) { m.remove(); g.delete(id); } for (const l of liste) if (!g.has(l.id)) { const e = document.createElement('button'); e.className = 'repere'; e.innerHTML = icone(l.genre); e.setAttribute('aria-label', l.nom); e.title = l.nom; e.onclick = ev => { ev.stopPropagation(); clic(l); }; g.set(l.id, new maplibregl.Marker({ element: e }).setLngLat(l.p).addTo(map)); } marques.set(groupe, g); }
  map.on('moveend', () => { const c = map.getCenter(); try { localStorage.setItem('sentier.vue', JSON.stringify({ c: [+c.lng.toFixed(5), +c.lat.toFixed(5)], z: +map.getZoom().toFixed(2) })); } catch (e) {} if (!navigator.onLine) applique(); });
  pret.then(async () => { await chargePays; applique(); if (Regl.relief3d) relief(); }); addEventListener('online', () => applique()); addEventListener('offline', () => applique());
  // en 3D, MapLibre garde parfois une altitude de centre périmée (caméra sous le terrain) : on la recale à l'arrêt
  const recale = () => { if (!map.getTerrain() || map.isMoving()) return; const e = map.queryTerrainElevation(map.getCenter()); if (e != null && Math.abs(e - map.getCenterElevation()) > 8) map.setCenterElevation(e); }; map.on('idle', recale); map.on('moveend', () => setTimeout(recale)); map.on('sourcedata', e => { if (e.sourceId === 'dem') recale(); });
  let nbErr = 0, dernErr = 0; map.on('error', e => { if ((e.sourceId === actif || !NATIONALES[actif] && e.sourceId === 'monde') && navigator.onLine && ++nbErr > 7 && Date.now() - dernErr > 6e4) { dernErr = Date.now(); nbErr = 0; dit(!NATIONALES[actif] ? 'La carte répond mal pour l’instant. Réessaie dans un moment.' : 'Cette carte ne répond pas. Le plan Sentier reste disponible dans Couches.'); } });

  let posD = 0; function position(precis = true) { return new Promise((ok, ko) => { if (!navigator.geolocation) return ko(new Error('Ce navigateur ne donne pas la position.')); navigator.geolocation.getCurrentPosition(g => { const p = [g.coords.longitude, g.coords.latitude]; moi(p); ok(p); }, e => ko(new Error(e.code === 1 ? 'Accès à la position refusé. Autorise-le dans Réglages > Confidentialité > Service de localisation > Safari.' : 'Position introuvable pour l’instant. Réessaie à ciel ouvert.')), { enableHighAccuracy: precis, timeout: 15000, maximumAge: 20000 }); }); }
  const moi = p => { posD = p; pret.then(() => pose('moi', p ? [pt(p)] : null)); };

  /* ---------- hors ligne : tuiles d'un couloir autour de la trace ---------- */
  function tuiles(ligne, zmax = 14) {
    const s = new Set(), pts = Calc.echantillonne(ligne, 250).map(q => q.p), T = (p, z) => { const n = 2 ** z, si = Math.sin(p[1] * Math.PI / 180); return [(p[0] + 180) / 360 * n, (.5 - Math.log((1 + si) / (1 - si)) / (4 * Math.PI)) * n]; };
    for (let z = 5; z <= zmax; z++) { const r = z < 11 ? 9000 : 3000; for (const p of pts) { const a = T(Calc.vers(p, r * 1.41, 315), z), b = T(Calc.vers(p, r * 1.41, 135), z); for (let x = Math.floor(a[0]); x <= Math.floor(b[0]); x++) for (let y = Math.floor(a[1]); y <= Math.floor(b[1]); y++) { s.add(`${Fond.PLANETE}/${z}/${x}/${y}.pbf`); if (z <= 13) s.add(ADR.dem.replace('{z}', z).replace('{x}', x).replace('{y}', y)); } } }
    return { urls: [...s] };
  }
  async function telecharge(urls, suivi) {
    const c = await caches.open('sentier-cartes'); let n = 0, rate = 0, i = 0; const tj = await (await va(Fond.PLANETE)).json(), gab = tj.tiles[0]; await c.put(Fond.PLANETE, new Response(JSON.stringify(tj), { headers: { 'Content-Type': 'application/json' } }));
    // les tuiles sont rangées sans leur numéro de version, pour rester valables après une mise à jour des données
    const vraie = u => { const m = /planet\/(\d+)\/(\d+)\/(\d+)\.pbf$/.exec(u); return m ? gab.replace('{z}', m[1]).replace('{x}', m[2]).replace('{y}', m[3]) : u; };
    await Promise.all(Array.from({ length: 6 }, async () => { while (i < urls.length) { const u = urls[i++]; try { if (!await c.match(u)) { const r = await va(vraie(u), { ms: 20000 }), b = await r.blob(); await c.put(u, new Response(b, { headers: { 'Content-Type': b.type || 'application/octet-stream' } })); } } catch (e) { if (e.name === 'QuotaExceededError') { i = urls.length; dit('Plus assez de place sur le téléphone.'); } if (e.statut !== 404) rate++; } n++; if (n % 8 === 0 || n === urls.length) suivi(n / urls.length); } }));
    try { navigator.storage && navigator.storage.persist && await navigator.storage.persist(); } catch (e) {} return { rate };
  }
  return { map, pret, boussole: Bous, NATIONALES, habit, applique, relief, pose, pt, li, cadre, aPlat, icone, reperes, position, moi, tuiles, telecharge, get ici() { return posD; }, get fond() { return actif; }, ICO };
})();
