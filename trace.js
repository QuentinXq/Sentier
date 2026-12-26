// Tracés : dessin, profil, statistiques, refuges, étapes, météo, export.
'use strict';
const Trace = (() => {
  let T = null, edition = false, libre = false, occupe = 0, calcN = 0, choixC = null, lieux = null, etatLieux = '', wx = null, dl = null, filtre = 'refuges'; const annule = [];
  // en vue satellite, un tracé blanc uni par défaut
  const col = () => choixC || (Carte.habit() === 'satellite' ? 'uni' : 'pente'), UNI = () => Carte.habit() === 'satellite' ? '#ffffff' : Carte.habit() === 'nuit' ? '#4da3ff' : '#0071eb';
  const vide = (act = 'trail') => ({ id: nid(), nom: '', act, cp: [], segs: [], prof: null, ravitos: [], nuits: [], lieux: null, cree: Date.now(), depart: null });
  const ligne = t => { const o = [], tech = [], che = []; (t || T).segs.forEach((s, k) => s.c.forEach((p, i) => { if (k && !i) return; o.push(p); tech.push(s.t ? s.t[i] : 0); che.push(s.ch ? s.ch[i] : 0); })); return { c: o, t: tech, ch: che }; };
  const segLibre = (a, b) => ({ c: [a, b], libre: true });
  /* retire les allers-retours inutiles vers un point de passage */
  function sansEpi(c, t, ch) { const o = [], ot = [], oc = []; for (let i = 0; i < c.length; i++) { o.push(c[i]); ot.push(t[i]); oc.push(ch[i]); while (o.length >= 3 && o[o.length - 1][0] === o[o.length - 3][0] && o[o.length - 1][1] === o[o.length - 3][1]) { o.splice(-2); ot.splice(-2); oc.splice(-2); } } return { c: o, t: ot, ch: oc }; }

  async function segment(a, b, l) { if (l || Calc.dist(a, b) < 8) return segLibre(a, b); const r = await Route.entre([a, b], T.act); const c = r.c, d0 = Calc.dist(a, c[0]), d1 = Calc.dist(b, c[c.length - 1]); if (d0 > 400 || d1 > 400) throw new Error('loin'); return r; }
  function memorise() { annule.push(JSON.stringify({ cp: T.cp, segs: T.segs })); if (annule.length > 40) annule.shift(); }
  async function ajoute(p) {
    if (occupe) return; memorise(); T.nuits = [];
    if (!T.cp.length) { T.cp.push({ p, libre }); dessine(); App.rend(); return; }
    const a = T.cp.length > 1 ? T.segs[T.segs.length - 1].c.at(-1) : T.cp[0].p; occupe++; App.rend(); const t = T;
    try { const s = await segment(a, p, libre); if (t !== T) return; T.segs.push(s); T.cp.push({ p: s.libre ? p : s.c.at(-1).slice(0, 2), libre }); }
    catch (e) { if (t !== T) return; annule.pop(); dit(!navigator.onLine ? 'Sans réseau, je ne peux pas suivre les sentiers. Passe en trait libre.' : e.message === 'loin' || /position not mapped|not reachable|no track|island/i.test((e.texte || '') + e.message) ? 'Aucun chemin trouvé jusqu’à ce point. Rapproche-toi d’un sentier ou passe en trait libre.' : 'Le calcul d’itinéraire ne répond pas. Réessaie dans un instant ou passe en trait libre.'); }
    finally { occupe--; } dessine(); await profil(); }
  async function deplace(i, p) {
    memorise(); occupe++; App.rend(); const t = T, l = T.cp[i].libre, av = i ? T.cp[i - 1].p : null, ap = i < T.cp.length - 1 ? T.cp[i + 1].p : null;
    try { const s1 = av && await segment(av, p, T.cp[i].libre), q = s1 && !s1.libre ? s1.c.at(-1).slice(0, 2) : p, s2 = ap && await segment(q, ap, T.cp[i + 1].libre); if (t !== T) return; if (s1) T.segs[i - 1] = s1; if (s2) T.segs[i] = s2; T.cp[i] = { p: q, libre: l }; }
    catch (e) { annule.pop(); dit('Impossible de passer par là en suivant les sentiers.'); } finally { occupe--; } dessine(); await profil();
  }
  function defait() { const a = annule.pop(); if (!a || occupe) return; Object.assign(T, JSON.parse(a)); T.nuits = []; dessine(); profil(); }

  /* ---------- profil ---------- */
  async function profil() {
    const n = ++calcN, t = T; if (!T.segs.length) { T.prof = null; T.lieux = null; App.rend(); return; }
    const L = ligne(), pas = Math.max(20, Calc.longueur(L.c) / 1100), e = Calc.echantillonne(L.c, pas), monte = (z, src) => { const zl = Calc.lisse(z, 2); t.prof = { pts: e.map((q, i) => ({ p: [+q.p[0].toFixed(6), +q.p[1].toFixed(6)], d: +q.d.toFixed(1), z: +zl[i].toFixed(1), t: Math.max(L.t[q.i] || 0, L.t[Math.min(q.i + 1, L.t.length - 1)] || 0), ch: L.ch[q.i + 1] || 0 })), src }; const D = Calc.denivele(zl); t.prof.dp = D.dp; t.prof.dm = D.dm; t.prof.pts.forEach((q, i) => { q.dp = D.cp[i]; q.dm = D.cm[i]; }); };
    const brut = e.map(q => q.z); if (brut.every(z => z != null)) { monte(brut, 'provisoire'); dessine(); App.rend(); }
    const r = await altitudes(e.map(q => q.p), brut.every(z => z != null) ? brut : null); if (n !== calcN || t !== T) return;
    if (!r) { if (!t.prof) monte(e.map(() => 0), 'aucune'); dit('Altitudes indisponibles : le dénivelé et les temps seront faux tant que le réseau ne revient pas.'); } else monte(r.z, r.src);
    try { const inc = await Dem.inclinaisons(e.map(q => q.p)); if (n !== calcN || t !== T) return; t.prof.pts.forEach((q, i) => q.inc = Math.round(inc[i])); } catch (x) {}
    lieux = null; wx = null; T.lieux = null; dessine(); if (T.garde) sauve(true); App.rend();
  }
  const temps = (t = T) => Calc.temps(t.prof.pts, t.act, Regl.profil()), pas = () => T.prof.pts.length > 1 ? T.prof.pts[1].d : 1;
  function dessine() {
    Carte.pret.then(() => {
      Coach.dessineB(); if (!T) { Carte.pose('trace'); return; } const f = [];
      if (T.prof && T.prof.pts.length > 1) { const q = T.prof.pts, lib = []; let d = 0; T.segs.forEach(s => { const a = d; d += Calc.longueur(s.c); if (s.libre) lib.push([a, d]); }); let deb = 0, cle = null; const kc = i => { const j = Math.min(q.length - 1, i + 1), a = Math.max(0, i - 1), dd = q[j].d - q[a].d, c = col() === 'uni' ? UNI() : col() === 'pente' ? couleurPente(dd ? (q[j].z - q[a].z) / dd : 0) : SACC[q[i].t]; return c + '|' + (lib.some(l => q[i].d >= l[0] && q[i].d < l[1] - 1) ? 1 : 0); }; for (let i = 0; i < q.length; i++) { const k = i < q.length - 1 ? kc(i) : null; if (k !== cle) { if (cle != null && i > deb) { const [c, l] = cle.split('|'); f.push(Carte.li(q.slice(deb, i + 1).map(x => x.p), { c, libre: l === '1' })); } deb = i; cle = k; } } }
      else T.segs.forEach(s => f.push(Carte.li(s.c.map(p => p.slice(0, 2)), { c: UNI(), libre: !!s.libre }))); Carte.pose('trace', f); poignees();
    });
  }
  let poi = [];
  function poignees() { poi.forEach(m => m.remove()); poi = []; if (!T) return; const L = T.cp; if (edition) L.forEach((c, i) => { const e = document.createElement('div'); e.className = 'poignee' + (i === 0 ? ' dep' : i === L.length - 1 ? ' fin' : ''); const m = new maplibregl.Marker({ element: e, draggable: !occupe }).setLngLat(c.p).addTo(Carte.map); e.addEventListener('click', ev => ev.stopPropagation()); m.on('dragend', () => { const q = m.getLngLat(); deplace(i, [q.lng, q.lat]); }); poi.push(m); }); else if (T.prof) { const q = T.prof.pts, bou = Calc.dist(q[0].p, q.at(-1).p) < 60; [[q[0].p, bou ? 'dep fin' : 'dep']].concat(bou ? [] : [[q.at(-1).p, 'fin']]).forEach(([p, c]) => { const e = document.createElement('div'); e.className = 'poignee fixe ' + c; poi.push(new maplibregl.Marker({ element: e }).setLngLat(p).addTo(Carte.map)); }); } Carte.reperes('nuits', T.nuits.map((d, i) => ({ id: 'n' + d, p: T.prof.pts[Math.min(T.prof.pts.length - 1, Math.round(d / pas()))].p, genre: 'nuit', nom: 'Nuit ' + (i + 1) })), () => {}); }

  /* ---------- actions ---------- */
  function nouveau(act = 'trail') { ferme(false); T = vide(act); edition = true; annule.length = 0; dessine(); App.va('carte'); }
  async function depuisLigne(o) { ferme(false); T = { ...vide(o.act || 'trail'), nom: o.nom || '' }; T.segs = o.segs; T.cp = o.cp; if (o.ravitos) T.ravitos = o.ravitos; edition = false; dessine(); App.va('carte'); Carte.cadre(ligne().c); const t = T; await profil(); if (t === T && !edition) Carte.cadre(t.prof.pts.map(q => q.p)); return T; }
  function ouvre(t) { ferme(false); T = structuredClone(t); T.garde = true; lieux = T.lieux; edition = false; annule.length = 0; dessine(); if (lieux) marque(); App.va('carte'); Carte.cadre(T.prof ? T.prof.pts.map(q => q.p) : ligne().c); }
  function ferme(rend = true) { calcN++; T = null; edition = false; occupe = 0; lieux = null; wx = null; etatLieux = ''; dl = null; Carte.pose('trace'); Carte.pose('curseur'); Carte.reperes('nuits', [], () => {}); Carte.reperes('trace', [], () => {}); poignees(); Coach.dessineB(); if (rend) App.rend(); }
  async function sauve(muet) { if (!T || !T.segs.length) return; if (!T.nom) T.nom = ACT[T.act] + ' du ' + dateFr(new Date(), { day: 'numeric', month: 'long' }); T.garde = true; T.maj = Date.now(); T.lieux = lieux; const { garde, ...o } = T; try { await DB.met('traces', structuredClone(o)); if (!muet) { edition = false; poignees(); dit('Tracé enregistré.'); App.rend(); } } catch (e) { dit('Enregistrement impossible : ' + e.message); } }
  async function boucle(mode) {
    if (!T.segs.length || occupe) return; if (mode === 'retour') { memorise(); const L = ligne(), r = { c: [...L.c].reverse(), t: [...L.t].reverse(), ch: [...L.ch].reverse() }; if (T.segs.every(s => s.libre)) r.libre = true; T.segs.push(r); T.cp.push({ p: T.cp[0].p, libre: !!r.libre }); T.nuits = []; dessine(); await profil(); }
    else if (mode === 'inverse') { memorise(); T.segs = T.segs.reverse().map(s => ({ ...s, c: [...s.c].reverse(), t: s.t && [...s.t].reverse(), ch: s.ch && [...s.ch].reverse() })); T.cp.reverse(); T.nuits = []; T.ravitos.forEach(r => r.km = Math.max(0, T.prof.pts.at(-1).d / 1000 - r.km)); T.ravitos.sort((a, b) => a.km - b.km); dessine(); await profil(); }
    else await ajoute(T.cp[0].p);
  }
  async function importe() {
    const f = await choisitFichier('.gpx,application/gpx+xml,text/xml,application/xml'); if (!f) return; const g = Gpx.lit(f.texte); if (!g) return dit('Ce fichier ne contient pas de trace GPX lisible.');
    const c = g.pts.map(q => q.z != null ? [...q.p, q.z] : q.p); await depuisLigne({ nom: g.nom || f.nom.replace(/\.gpx$/i, ''), act: 'trail', segs: [{ c, t: c.map(() => 0), ch: c.map(() => 0) }], cp: [{ p: c[0].slice(0, 2) }, { p: c.at(-1).slice(0, 2) }], ravitos: g.points.map(w => { const e = Calc.echantillonne(c, 40), k = Calc.surTrace(e, w.p); return k.ecart < 400 ? { id: nid(), nom: w.nom, km: +(e[k.i].d / 1000).toFixed(1), eau: true, manger: true, barriere: '' } : null; }).filter(Boolean).sort((a, b) => a.km - b.km) }); dit('Trace importée.');
  }
  const exporte = () => donneFichier(nomFichier(T.nom) + '.gpx', Gpx.ecrit(T.nom || 'Tracé Sentier', T.prof.pts, [...T.ravitos.map(r => ({ nom: r.nom, p: ptKm(r.km).p })), ...(lieux || []).filter(l => /refuge|cabane|gite|eau|source/.test(l.genre)).slice(0, 60)]), 'application/gpx+xml');
  const ptKm = k => T.prof.pts[Calc.borne(Math.round(k * 1000 / pas()), 0, T.prof.pts.length - 1)];

  /* ---------- refuges, eau, villages ---------- */
  async function chercheLieux() {
    if (etatLieux === 'charge') return lieux; etatLieux = 'charge'; App.rend(); const t = T, q = T.prof.pts, l = q.map(x => x.p); let b = [180, 90, -180, -90]; l.forEach(p => { b = [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])]; }); b = [b[0] - .015, b[1] - .01, b[2] + .015, b[3] + .01];
    const [r, o] = await Promise.allSettled([Lieux.refuges(b, true), Lieux.lelong(l)]); if (t !== T) return;
    if (r.status === 'rejected' && o.status === 'rejected') { etatLieux = 'erreur'; App.rend(); return null; }
    lieux = Lieux.fusion(r.value || [], o.value || []).map(x => { const k = Calc.surTrace(q, x.p); return { ...x, km: q[k.i].d / 1000, ecart: k.ecart, z: x.alt || q[k.i].z }; }).filter(x => x.ecart < (/refuge|cabane|gite/.test(x.genre) ? 1000 : 700)).sort((a, b) => a.km - b.km);
    etatLieux = r.status === 'rejected' ? 'sans-ri' : o.status === 'rejected' ? 'sans-osm' : 'ok'; T.lieux = lieux; marque(); if (T.garde) sauve(true); App.rend(); return lieux;
  }
  const G = { refuges: ['Refuges', /refuge|cabane|gite|abri/], eau: ['Eau', /eau|source/], villages: ['Villages', /village|magasin/], cols: ['Cols', /col|sommet/] };
  const marque = () => Carte.reperes('trace', (lieux || []).filter(l => G[filtre][1].test(l.genre)), l => App.fiche(l));

  function plusLoinSansEau(tp) { const e = (lieux || []).filter(l => l.genre === 'eau' && l.ecart < 150).map(l => l.km); if (!lieux) return null; const b = [0, ...e, T.prof.pts.at(-1).d / 1000]; let m = [0, 0, 0]; for (let i = 1; i < b.length; i++) if (b[i] - b[i - 1] > m[0]) m = [b[i] - b[i - 1], b[i - 1], b[i]]; return { km: m[0], a: m[1], b: m[2], n: e.length }; }

  /* ---------- météo le long du parcours ---------- */
  async function chercheMeteo() {
    const d = T.depart || (T.depart = { jour: jourISO(new Date(Date.now() + 864e5)), h: '08:00' }), q = T.prof.pts, tp = temps(), h0 = d.h.split(':').reduce((a, b) => a * 60 + +b, 0); const dans = Calc.jours(new Date(), deISO(d.jour));
    if (dans < 0 || dans > 14) return dit('La météo se prévoit entre aujourd’hui et 14 jours.'); wx = 'charge'; App.rend(); const t = T;
    const ks = new Set([0, q.length - 1]); let hi = 0; q.forEach((x, i) => { if (x.z > q[hi].z) hi = i; }); ks.add(hi); (q.at(-1).d < 6000 ? [] : q.at(-1).d < 15000 ? [.5] : [.25, .5, .75]).forEach(f => { const c = Math.round(f * (q.length - 1)); if ([...ks].every(k => Math.abs(k - c) > q.length * .1)) ks.add(c); });
    try { const nj = Math.min(14 - dans, Math.ceil((h0 + tp.at(-1) / 60) / 1440)); const r = await meteo([...ks].sort((a, b) => a - b).map(k => ({ p: q[k].p, z: q[k].z, km: q[k].d / 1000, min: h0 + tp[k] / 60, nom: k === 0 ? 'Départ' : k === hi ? 'Point haut' : k === q.length - 1 ? 'Arrivée' : 'Km ' + nf(q[k].d / 1000) })), d.jour, Math.max(0, nj)); if (t === T) wx = r; } catch (e) { if (t === T) wx = 'erreur'; } App.rend();
  }
  /* ---------- rendu ---------- */
  function svgProfil(o = {}) {
    const q = T.prof.pts, W = 340, H = o.h || 118, B = 16, z = q.map(x => x.z), lo = Math.min(...z), hi = Math.max(...z), e = Math.max(60, hi - lo), D = q.at(-1).d, X = d => d / D * W, Y = v => 14 + (1 - (v - lo) / e) * (H - B - 18), n = Math.max(1, Math.floor(q.length / 170)); let s = '';
    for (let i = 0; i < q.length - 1; i += n) { const j = Math.min(q.length - 1, i + n), g = (q[j].z - q[i].z) / (q[j].d - q[i].d || 1); s += `<path d="M${X(q[i].d).toFixed(1)} ${H - B}V${Y(q[i].z).toFixed(1)}L${(X(q[j].d) + .4).toFixed(1)} ${Y(q[j].z).toFixed(1)}V${H - B}Z" fill="${col() !== 'sac' ? couleurPente(g) : SACC[q[i].t]}"/>`; }
    let l = ''; for (let i = 0; i < q.length; i += n) l += (l ? 'L' : 'M') + X(q[i].d).toFixed(1) + ' ' + Y(q[i].z).toFixed(1);
    const p = [1, 2, 5, 10, 20, 50].find(v => D / 1000 / v <= 6) || 100; let a = ''; for (let k = p; k < D / 1000 * .96; k += p) a += `<text x="${X(k * 1000)}" y="${H - 3}" text-anchor="middle">${k}</text>`;
    const r = T.ravitos.filter(r => r.km * 1000 < D).map(r => `<path d="M${X(r.km * 1000)} 12V${H - B}" stroke="#e8590c" stroke-width="1.5" stroke-dasharray="3 2"/>`).join('') + T.nuits.map(d => `<path d="M${X(d)} 12V${H - B}" stroke="#40407f" stroke-width="2"/>`).join('');
    return `<svg class="profil" id="profil" viewBox="0 0 ${W} ${H}" role="img" aria-label="Profil : de ${Math.round(lo)} à ${Math.round(hi)} mètres">${s}<path d="${l}" fill="none" stroke="currentColor" stroke-width="1.6"/>${r}<text x="2" y="11">${met(hi)}</text><text x="${W - 2}" y="11" text-anchor="end">min ${met(lo)}</text>${a}<path id="pcur" d="" stroke="currentColor" stroke-width="1.5"/></svg>`;
  }
  function lieProfil() {
    const s = $('#profil'); if (!s) return; const q = T.prof.pts, tp = temps(), lis = $('#plu'), f = e => { const b = s.getBoundingClientRect(), i = Calc.borne(Math.round((e.clientX - b.left) / b.width * (q.length - 1)), 0, q.length - 1), x = q[i], a = q[Math.max(0, i - 2)], c = q[Math.min(q.length - 1, i + 2)], g = c.d > a.d ? (c.z - a.z) / (c.d - a.d) * 100 : 0; $('#pcur').setAttribute('d', `M${x.d / q.at(-1).d * 340} 12V102`); Carte.pose('curseur', [Carte.pt(x.p)]); lis.textContent = `Km ${nf(x.d / 1000, 1)} · ${met(x.z)} · pente ${nf(g)} % · après ${Calc.hm(tp[i])}`; };
    s.onpointerdown = e => { try { s.setPointerCapture(e.pointerId); } catch (x) {} f(e); }; s.onpointermove = e => { if (e.pointerType === 'mouse' || e.buttons) f(e); }; s.onpointerleave = () => { Carte.pose('curseur'); $('#pcur').setAttribute('d', ''); lis.textContent = 'Fais glisser ton doigt sur le profil.'; };
  }
  const tuile = (l, v, s = '') => `<div><span>${l}</span><b>${v}</b>${s ? `<small>${s}</small>` : ''}</div>`;
  function alertes(tp) {
    const q = T.prof.pts, o = [], part = f => q.filter(f).length * pas(), raide = part(x => x.inc >= 30), t4 = part(x => x.t >= 4), t3 = part(x => x.t === 3), hiver = [10, 11, 0, 1, 2, 3, 4].includes((T.depart ? deISO(T.depart.jour) : new Date()).getMonth()), haut = Math.max(...q.map(x => x.z));
    if (raide > 100 && haut > 1000) o.push([hiver ? 'bad' : 'org', `${km(raide)} sur des pentes de 30° ou plus`, hiver ? 'Avec de la neige, risque d’avalanche. Ce calcul ignore les pentes qui te dominent : lis le bulletin du jour et la couche des pentes.' : 'Terrain raide : prudence en cas de névé, de pluie ou de chute de pierres.']);
    if (t4 > 30) o.push(['bad', `${km(t4)} en terrain alpin (T4 ou plus)`, 'Passages exposés où il faut parfois poser les mains. Expérience et bonne météo nécessaires.']); else if (t3 > 100) o.push(['org', `${km(t3)} en rando exigeante (T3)`, 'Sentier parfois étroit ou exposé : pied sûr et bonnes chaussures.']);
    if (T.act === 'alpi') o.push(['bad', 'Itinéraire d’alpinisme', 'L’appli ne connaît ni les crevasses, ni la cotation, ni l’état du glacier. Vérifie un topo récent et pars encordé avec les compétences ou un guide.']);
    if (T.segs.some(s => s.libre && Calc.longueur(s.c) > 60) && T.act !== 'alpi') o.push(['org', 'Portions hors sentier', 'En trait libre, rien ne garantit que le passage existe.']);
    if (T.depart && !T.nuits.length) { const s = Calc.soleil(deISO(T.depart.jour), q[0].p[1], q[0].p[0]), h0 = T.depart.h.split(':').reduce((a, b) => a * 60 + +b, 0), fin = h0 + tp.at(-1) / 60; if (s && fin > s.coucher - 30) o.push(['org', `Arrivée ${Calc.heure(fin)}, soleil couché à ${Calc.heure(s.coucher)}`, 'Pars plus tôt, raccourcis ou prends une frontale.']); }
    return o.map(([c, t, d]) => `<div class="alerte ${c}"><b>${esc(t)}</b><span>${esc(d)}</span></div>`).join('');
  }
  function etapes(tp) {
    const D = T.prof.pts.at(-1).d, b = [0, ...T.nuits, D], q = T.prof.pts, k = d => Calc.borne(Math.round(d / pas()), 0, q.length - 1); if (!T.nuits.length) return '';
    return `<h3>Étapes</h3><div class="bloc">${b.slice(1).map((d, i) => { const a = k(b[i]), c = k(d), l = lieux && lieux.find(x => Math.abs(x.km * 1000 - d) < 60 && /refuge|cabane|gite/.test(x.genre)); return `<div class="ligne"><span class="grow"><b>Jour ${i + 1}${l && i < b.length - 2 ? ' : ' + esc(l.nom) : ''}</b><small>${km(q[c].d - q[a].d)} · +${met(q[c].dp - q[a].dp)} · −${met(q[c].dm - q[a].dm)} · ${Calc.hm(tp[c] - tp[a])}</small></span>${i < b.length - 2 ? `<button class="mini" data-a="nuit" data-d="${d}">Retirer</button>` : ''}</div>`; }).join('')}</div>`;
  }
  const MAT = { route: ['Chaussures', 'Clé, téléphone', 'Eau au-delà de 1 h 15'], trail: ['Chaussures de trail', 'Sac ou ceinture, flasques', 'Veste imperméable', 'Couverture de survie, sifflet', 'Téléphone chargé', 'Frontale'], rando: ['Chaussures montantes ou à bonne accroche', 'Veste imperméable, couche chaude', 'Carte hors ligne téléchargée', 'Trousse de secours, couverture de survie, sifflet', 'Frontale, crème solaire, chapeau', 'Pique-nique et en-cas'], alpi: ['Casque, baudrier, corde', 'Crampons, piolet', 'Broches, sangles, mousquetons', 'Matériel de mouflage', 'Gants chauds, veste, lunettes de glacier', 'Topo récent et carte', 'Trousse de secours, frontale'] };
  function rendu() {
    if (!T) return null;
    if (edition) { const q = T.prof, dd = T.segs.reduce((s, x) => s + Calc.longueur(x.c), 0); return { bas: true, h: `<div class="row"><h2 class="grow">${T.segs.length ? km(dd) + (q ? ` · +${met(q.dp)}` : '') : 'Nouveau tracé'}</h2><button id="x" class="rondb" data-a="fermeTrace" aria-label="Fermer le tracé">✕</button></div>${occupe ? '<p class="soft attend">Je cherche le chemin…</p>' : `<p class="soft">${!T.cp.length ? 'Touche la carte pour placer le départ.' : !T.segs.length ? 'Touche la carte pour le point suivant.' : q ? 'Durée estimée ' + Calc.hm(temps().at(-1)) + '. Glisse un point pour le déplacer.' : ''}</p>`}
      <div class="opt" role="group" aria-label="Mode de tracé"><button data-a="libre" data-v="" aria-pressed="${!libre}">Suivre les sentiers</button><button data-a="libre" data-v="1" aria-pressed="${libre}">Trait libre</button></div><div class="opt">${Object.entries(ACT).map(([k, v]) => `<button data-a="act" data-v="${k}" aria-pressed="${T.act === k}">${v}</button>`).join('')}</div>
      <div class="defile row"><button data-a="defait" ${annule.length ? '' : 'disabled'}>Annuler</button><button data-a="boucle" data-v="ferme" ${T.segs.length ? '' : 'disabled'}>Fermer la boucle</button><button data-a="boucle" data-v="retour" ${T.segs.length ? '' : 'disabled'}>Aller-retour</button><button data-a="boucle" data-v="inverse" ${T.prof ? '' : 'disabled'}>Inverser</button></div><button class="go" data-a="finTrace" ${T.prof && !occupe ? '' : 'disabled'}>Terminer</button>` }; }
    if (!T.prof) return { h: `<h2>${esc(T.nom || 'Tracé')}</h2><p class="soft attend">Calcul du relief…</p>` };
    const q = T.prof.pts, tp = temps(), z = q.map(x => x.z), tm = Math.max(...q.map(x => x.t)), che = q.filter(x => x.ch).length / q.length, li = (lieux || []).filter(l => G[filtre][1].test(l.genre)), sec = plusLoinSansEau(tp), d = T.depart || {};
    return { apres: lieProfil, h: `<button id="x" class="rondb" data-a="fermeTrace" aria-label="Fermer le tracé">✕</button><div class="tete"><h2>${esc(T.nom || 'Nouveau tracé')}</h2><p class="soft">${ACT[T.act]}${tm ? ' · ' + SAC[tm] + ' au plus dur' : ''}</p></div>
      <div class="tuiles">${tuile('Distance', km(q.at(-1).d))}${tuile('Montée', '+' + met(T.prof.dp), '−' + met(T.prof.dm))}${tuile('Durée', Calc.hm(tp.at(-1)), T.act === 'route' || T.act === 'trail' ? Calc.allure(tp.at(-1) / (q.at(-1).d / 1000)) + '/km' : 'sans pause')}</div>
      <div>${svgProfil()}<p class="soft" id="plu">Fais glisser ton doigt sur le profil.</p></div>
      <div class="opt"><button data-a="colore" data-v="pente" aria-pressed="${col() === 'pente'}">Pente</button><button data-a="colore" data-v="sac" aria-pressed="${col() === 'sac'}">Difficulté</button><button data-a="colore" data-v="uni" aria-pressed="${col() === 'uni'}">Uni</button></div>${col() !== 'sac' ? `<p class="leg">${[['5 %', .02], ['10 %', .07], ['15 %', .12], ['25 %', .2], ['35 %', .3], ['+', .4]].map(([t, g]) => `<i style="background:${couleurPente(g)}"></i>${t}`).join(' ')}</p>` : `<p class="leg">${[...new Set(q.map(x => x.t))].sort().map(t => `<i style="background:${SACC[t]}"></i>${SAC[t]}`).join(' ')}</p>`}
      <div class="defile row"><button data-a="partir">Partir</button><button data-a="planCourse">Mode course</button><button data-a="modifie">Modifier</button><button data-a="gpx">GPX</button><button data-a="horsligne">Hors ligne</button></div>
      <button class="go" data-a="sauveTrace">${T.garde ? 'Mettre à jour' : 'Enregistrer'}</button>${dl ? `<div><p class="soft">${esc(dl.t)}</p><div class="bar"><i style="width:${dl.p * 100}%"></i></div></div>` : ''}${alertes(tp)}
      <dl><dt>Point haut</dt><dd>${met(Math.max(...z))}</dd><dt>Point bas</dt><dd>${met(Math.min(...z))}</dd>${che ? `<dt>Sur sentier</dt><dd>${nf(che * 100)} %</dd>` : ''}<dt>Altitudes</dt><dd>${esc({ provisoire: 'provisoires', trace: 'fichier ou itinéraire', aucune: 'indisponibles' }[T.prof.src] || T.prof.src)}</dd></dl>
      ${etapes(tp)}
      <h3>Sur le parcours</h3>${lieux ? `<div class="opt">${Object.entries(G).map(([k, v]) => `<button data-a="filtre" data-v="${k}" aria-pressed="${filtre === k}">${v[0]} ${lieux.filter(l => v[1].test(l.genre)).length}</button>`).join('')}</div>${etatLieux === 'sans-ri' || etatLieux === 'sans-osm' ? '<p class="soft">Une des deux bases ne répond pas : liste incomplète.</p>' : ''}<div class="bloc">${li.map((l, i) => `<button class="ligne" data-a="lieu" data-i="${esc(l.id)}">${Carte.icone(l.genre)}<span class="grow"><b>${esc(l.nom)}</b><small>Km ${nf(l.km, 1)} · ${met(l.z)}${l.ecart > 60 ? ` · à ${met(l.ecart)} du tracé` : ''}${l.places ? ` · ${l.places} places` : ''}</small></span></button>`).join('') || '<p class="ligne soft">Rien de recensé à proximité.</p>'}</div>${filtre === 'eau' ? `<p class="soft">${sec.n ? `Plus long tronçon sans eau potable recensée : ${nf(sec.km, 1)} km, du km ${nf(sec.a, 1)} au km ${nf(sec.b, 1)}.` : 'Aucun point d’eau potable recensé : pars avec toute ton eau.'} Une source peut être à sec ou non potable : traite l’eau.</p>` : ''}` : etatLieux === 'charge' ? '<p class="soft attend">Je cherche refuges, eau et villages…</p>' : `${etatLieux === 'erreur' ? '<p class="bad">Les bases de refuges ne répondent pas. Réessaie dans un instant.</p>' : ''}<button data-a="lieux">Chercher refuges, eau et villages</button>`}
      <h3>Départ et météo</h3><div class="deux"><label>Jour<input type="date" id="dj" data-c="depart" value="${esc(d.jour || '')}"></label><label>Heure<input type="time" id="dh" data-c="depart" value="${esc(d.h || '')}"></label></div>
      ${Array.isArray(wx) ? `<div class="bloc">${wx.map(w => `<div class="ligne"><span class="grow"><b>${esc(w.nom)} · ${Calc.heure(w.min)}</b><small>${met(w.z)} · ${TEMPS(w.code)}${w.mm > .05 ? ` · ${nf(w.mm, 1)} mm` : ''}${w.neige > .05 ? ` · ${nf(w.neige, 1)} cm de neige` : ''} · rafales ${nf(w.raf || 0)} km/h${w.iso != null ? ` · 0 °C à ${met(w.iso)}` : ''}</small></span><b class="deg">${nf(w.t)}°<small>ressenti ${nf(w.r)}°</small></b></div>`).join('')}</div>` : wx === 'charge' ? '<p class="soft attend">Je lis la météo…</p>' : wx === 'erreur' ? '<p class="bad">Météo indisponible pour l’instant.</p>' : ''}<button data-a="meteo">${Array.isArray(wx) ? 'Actualiser la météo' : 'Voir la météo aux heures de passage'}</button>
      <details><summary>Matériel conseillé</summary><ul>${MAT[T.act].concat(T.act !== 'route' && q.some(x => x.inc >= 30) && [10, 11, 0, 1, 2, 3, 4].includes((d.jour ? deISO(d.jour) : new Date()).getMonth()) ? ['Neige : DVA, pelle, sonde, et savoir s’en servir'] : []).map(m => `<li>${esc(m)}</li>`).join('')}</ul></details>
      <p class="soft">Bulletins d’avalanche : <a href="https://meteofrance.com/meteo-montagne" target="_blank" rel="noopener">France</a>, <a href="https://www.slf.ch/fr/bulletin-davalanches-et-situation-nivologique/" target="_blank" rel="noopener">Suisse</a>, <a href="https://www.avalanches.org/" target="_blank" rel="noopener">Italie, Espagne et autres</a>. Secours : 112.</p>` };
  }
  Object.assign(App.actions, {
    fermeTrace: async () => { if (T && T.segs.length && !T.garde) { const r = await demande('Fermer ce tracé ?', 'Il n’est pas enregistré.', [['oui', 'Enregistrer', 'go'], ['non', 'Fermer sans enregistrer']]); if (!r) return; if (r === 'oui') await sauve(true); } ferme(); },
    libre: b => { libre = !!b.dataset.v; App.rend(); }, act: b => { T.act = b.dataset.v; App.rend(); }, defait, boucle: b => boucle(b.dataset.v), finTrace: () => { edition = false; poignees(); App.rend(); Carte.cadre(T.prof.pts.map(q => q.p)); }, modifie: () => { edition = true; poignees(); App.rend(); },
    colore: b => { choixC = b.dataset.v; dessine(); App.rend(true); }, gpx: () => exporte(), lieux: () => chercheLieux(), filtre: b => { filtre = b.dataset.v; marque(); App.rend(true); }, lieu: b => { const l = lieux.find(x => x.id === b.dataset.i); if (l) App.fiche(l); }, meteo: chercheMeteo,
    sauveTrace: async () => { if (!T.garde) { const n = await App.saisie('Nom du tracé', T.nom || ACT[T.act] + ' de ' + km(T.prof.pts.at(-1).d, 0)); if (n === null) return; T.nom = n; } await sauve(); },
    nuit: b => { const d = +b.dataset.d; T.nuits = T.nuits.includes(d) ? T.nuits.filter(x => x !== d) : [...T.nuits, d].sort((a, b) => a - b); poignees(); if (T.garde) sauve(true); App.rend(true); },
    horsligne: async () => { if (!('caches' in window)) return dit('Ce navigateur ne permet pas le hors ligne.'); const l = T.prof.pts.map(q => q.p); let zm = 14, u = Carte.tuiles(l, zm); while (u.urls.length > 3500 && zm > 11) u = Carte.tuiles(l, --zm); const r = await demande('Télécharger la carte autour du tracé ?', `Environ ${nf(Math.max(1, u.urls.length * .07))} Mo, à faire en Wi-Fi.`, [['oui', 'Télécharger', 'go']]); if (!r) return; await sauve(true); const t = T; dl = { p: 0, t: 'Téléchargement de la carte…' }; App.rend(); const f = await Carte.telecharge(u.urls, p => { if (t !== T) return; dl = { p, t: 'Téléchargement de la carte… ' + nf(p * 100) + ' %' }; const i = $('#panel .bar i'); if (i) { i.style.width = p * 100 + '%'; i.parentElement.previousElementSibling.textContent = dl.t; } }); if (t !== T) return; dl = null; T.hl = f.rate < u.urls.length * .05 ? 2 : 0; sauve(true); dit(f.rate > u.urls.length * .05 ? `${f.rate} morceaux de carte n’ont pas pu être téléchargés. Relance pour compléter.` : 'Carte prête hors ligne pour ce tracé.', 6000); App.rend(); }
  });
  App.changements.depart = () => { T.depart = { jour: $('#dj').value || jourISO(), h: $('#dh').value || '08:00' }; wx = null; if (T.garde) sauve(true); App.rend(true); };
  Carte.map.on('click', e => { if (edition && T) ajoute([+e.lngLat.lng.toFixed(6), +e.lngLat.lat.toFixed(6)]); });
  return { rendu, nouveau, ouvre, ferme, importe, sauve, depuisLigne, sansEpi, chercheLieux, ptKm, temps, svgProfil, lieProfil, dessine, get t() { return T; }, get edition() { return edition; }, get lieux() { return lieux; }, set wx(v) { wx = v; } };
})();
