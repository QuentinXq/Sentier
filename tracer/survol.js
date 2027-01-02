// Survol d'un tracé : la caméra suit le parcours sur la photo satellite en relief. Derrière le marcheur, elle se baisse quand ça monte et prend de la hauteur quand ça descend.
'use strict';
const Survol = (() => {
  const EX = 1.25, RAD = Math.PI / 180, borne = (a, b, v) => Math.max(a, Math.min(b, v)), TUT = new Set(['movestart', 'moveend', 'zoomstart', 'zoomend', 'rotatestart', 'rotateend', 'pitchstart', 'pitchend']);
  let S = null;
  // points à pas régulier, avec la direction et la pente adoucies : les lacets ne font pas tourner la tête
  function prepare(pts) {
    const L = pts.at(-1).d, n = borne(60, 4000, Math.round(L / 20)), R = borne(950, 2500, L * .135), P = []; let i = 1;
    for (let k = 0; k <= n; k++) { const d = L * k / n; while (i < pts.length - 1 && pts[i].d < d) i++; const a = pts[i - 1], b = pts[i], f = borne(0, 1, (d - a.d) / Math.max(.01, b.d - a.d)); P.push({ d, x: a.p[0] + (b.p[0] - a.p[0]) * f, y: a.p[1] + (b.p[1] - a.p[1]) * f, z: (a.z || 0) + ((b.z || 0) - (a.z || 0)) * f }); }
    const pas = L / n, kx = Math.cos(P[0].y * RAD), moy = (k, m, q) => { let s = 0, c = 0; for (let j = Math.max(0, k - m); j <= Math.min(n, k + m); j++) { s += P[j][q]; c++; } return s / c; }, m = Math.max(1, Math.round(R * .08 / pas)), v = Math.max(2, Math.round(R * .19 / pas));
    for (let k = 0; k <= n; k++) { P[k].cx = moy(k, m, 'x'); P[k].cy = moy(k, m, 'y'); P[k].cz = moy(k, m, 'z'); }
    for (let k = 0; k <= n; k++) { const a = P[Math.max(0, k - v)], b = P[Math.min(n, k + v)], dx = (b.cx - a.cx) * kx, dy = b.cy - a.cy, h = Math.hypot(dx, dy) * 111320; P[k].cap = h > pas ? Math.atan2(dx, dy) / RAD : null; P[k].pente = Math.atan2(b.cz - a.cz, Math.max(1, b.d - a.d)) / RAD; const g = Math.max(1, Math.round(60 / pas)), e = P[Math.max(0, k - g)], o = P[Math.min(n, k + g)]; P[k].g = (o.z - e.z) / Math.max(1, o.d - e.d) * 100; }
    let c = (P.find(q => q.cap != null) || { cap: 0 }).cap; for (const q of P) { if (q.cap == null) q.cap = c; c = q.cap; } return { P, L, R, n, duree: borne(32, 540, L / 180) };
  }
  const en = d => { const t = borne(0, S.n, d / S.L * S.n), i = Math.min(S.n - 1, Math.floor(t)), f = t - i, a = S.P[i], b = S.P[i + 1], o = {}; for (const k of ['x', 'y', 'z', 'cx', 'cy', 'cz', 'pente', 'g']) o[k] = a[k] + (b[k] - a[k]) * f; o.cap = a.cap; return o; };
  const sol = (x, y) => { try { return Carte.map.queryTerrainElevation([x, y]) || 0; } catch (e) { return 0; } };
  // où poser la caméra pour regarder le point : dt nul pose d'un coup
  function camera(dt) {
    const q = en(S.d), ec = ((q.cap - S.cap + 540) % 360) - 180; S.cap += dt ? borne(-38 * dt, 38 * dt, ec * (1 - Math.exp(-1.7 * dt))) : ec;
    // en montée on regarde la pente devant soi ; en descente on la voit d'en haut
    const vise = borne(18, 46, 28 - .75 * q.pente); S.inc += (vise - S.inc) * (dt ? 1 - Math.exp(-1.1 * dt) : 1);
    const zs = S.zs = S.zs == null || !dt ? q.cz * EX : S.zs + (q.cz * EX - S.zs) * (1 - Math.exp(-3 * dt)), but = zs + 15, R = S.R, h = R * Math.cos(S.inc * RAD), a = S.cap * RAD, x = q.cx - h * Math.sin(a) / 111320 / Math.cos(q.cy * RAD), y = q.cy - h * Math.cos(a) / 111320; let z = but + R * Math.sin(S.inc * RAD);
    // jamais dans la montagne, et rien ne doit cacher le point
    let faut = sol(x, y) + 70; for (const t of [.2, .4, .6, .8]) faut = Math.max(faut, (sol(x + (q.cx - x) * t, y + (q.cy - y) * t) + 35 * (1 - t) - but * t) / (1 - t)); faut = Math.min(faut, but + R * 2.2);
    const plus = Math.max(0, faut - z); S.plus += (plus - S.plus) * (dt ? 1 - Math.exp(-(plus > S.plus ? 4 : .9) * dt) : 1); z = Math.max(z + S.plus, sol(x, y) + 25);
    const c = Carte.map.calculateCameraOptionsFromTo([x, y], z, [q.cx, q.cy], but); Carte.map.jumpTo({ center: c.center, elevation: c.elevation, zoom: c.zoom, pitch: Math.min(78, c.pitch), bearing: c.bearing }); S.ou = [q.x, q.y]; point(); montre(q);
  }
  // le point est posé par-dessus la carte : un repli de terrain ne le cache pas
  const point = () => { if (!S || !S.ou) return; const p = Carte.map.project(S.ou); S.pt.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`; };
  function montre(q) { const t = performance.now(); if (t - S.vu < 90) return; S.vu = t; S.bar.style.setProperty('--f', S.d / S.L); S.cur.value = Math.round(S.d / S.L * 1000); const g = Math.round(q.g); S.el.querySelector('#svk').textContent = km(S.d); S.el.querySelector('#svz').textContent = met(q.z); S.el.querySelector('#svg').textContent = (g > 0 ? '+' : g < 0 ? '−' : '') + Math.abs(g) + ' %'; S.cur.setAttribute('aria-valuetext', km(S.d) + ', ' + met(q.z)); }
  function tour(t) { if (!S) return; const dt = Math.min(.25, (t - S.t) / 1000); S.t = t; if (S.joue && !S.charge) { S.d = Math.min(S.L, S.d + S.L / S.duree * S.v * Math.min(.1, dt)); camera(dt); if (S.d >= S.L) etat(false); } S.raf = requestAnimationFrame(tour); }
  const PAUSE = '<path d="M7 5h3.500v14H7zM13.500 5H17v14h-3.500z"/>', LIT = '<path d="M8 5v14l11-7Z"/>', ic = d => `<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${d}</svg>`;
  // en pause, la carte se manipule au doigt ; la lecture reprend la main
  function etat(j) { if (!S) return; S.joue = j; const b = S.el.querySelector('#svj'), fin = S.d >= S.L; b.innerHTML = ic(j ? PAUSE : LIT); b.setAttribute('aria-label', j ? 'Mettre en pause' : fin ? 'Revoir depuis le début' : 'Reprendre le survol'); doigts(!j); if (j) ecran(); else dort(); }
  const GESTES = ['dragPan', 'dragRotate', 'scrollZoom', 'touchZoomRotate', 'touchPitch', 'doubleClickZoom', 'keyboard']; function doigts(on) { for (const k of GESTES) { const h = Carte.map[k]; if (h) try { on ? h.enable() : h.disable(); } catch (e) {} } }
  let verrou = null; async function ecran() { try { if (!verrou && navigator.wakeLock) { const v = await navigator.wakeLock.request('screen'); if (S && S.joue) verrou = v; else v.release(); } } catch (e) {} } function dort() { if (verrou) { try { verrou.release(); } catch (e) {} verrou = null; } }
  // le relief et la photo autour du départ doivent être là avant de partir, mais on n'attend pas indéfiniment
  const attend = ms => new Promise(ok => { const m = Carte.map, t0 = performance.now(), f = () => { if (!S || performance.now() - t0 > ms || performance.now() - t0 > 500 && m.areTilesLoaded()) return ok(); setTimeout(f, 120); }; f(); });
  // les sources restent à un appui, mais repliées
  const mention = () => { const a = $('.maplibregl-ctrl-attrib'); if (a) { a.classList.remove('maplibregl-compact-show'); a.removeAttribute('open'); } };
  // de loin et en mouvement, des photos un cran moins fines : quatre fois moins d'images à charger, pour suivre la caméra
  let fine = 0; const photos = on => { for (const id of ['sat-terre', 'sat-photos']) if (Carte.map.getLayer(id)) Carte.map.setPaintProperty(id, 'raster-fade-duration', on ? 0 : 250); const s = Carte.map.getSource('photos'); if (!s) return; if (on) { fine = s.tileSize; s.tileSize = Math.max(320, fine); } else if (fine) s.tileSize = fine; };
  // satellite ou carte habituelle : on change d'habit, puis on remet les couches en un seul groupe
  function habille(k) { S.fond = k; Carte.force(k === 'plan' ? S.normal : 'satellite'); Doigts.vol(Carte.map, true, ['sens-f', 'cur', 'lieu-c', 'moi-h', 'moi-p']); for (const b of S.el.querySelectorAll('.svm button')) b.setAttribute('aria-pressed', b.dataset.sv === k); mention(); Charte.heure(true); }
  async function ouvre(pts, nom) {
    if (S || !pts || pts.length < 2 || !(pts.at(-1).d > 50)) return; const m = Carte.map, v = { center: m.getCenter(), zoom: m.getZoom(), pitch: m.getPitch(), bearing: m.getBearing() };
    Carte.boussole.arrete(); m.stop();
    const el = document.createElement('div'); el.id = 'survol'; el.setAttribute('role', 'region'); el.setAttribute('aria-label', 'Survol du tracé'); S = { ...prepare(pts), el, vue: v, d: 0, v: 1, t: performance.now(), vu: 0, plus: 0, charge: true, joue: false, relief: Regl.relief3d }; S.cap = S.P[0].cap; S.inc = 25;
    const zs = S.P.map(q => q.z), lo = Math.min(...zs), am = Math.max(40, Math.max(...zs) - lo), pa = Math.max(1, Math.floor(S.n / 160)), li = S.P.filter((_, i) => i % pa === 0 || i === S.n).map(q => `${(q.d / S.L * 300).toFixed(1)} ${(42 - (q.z - lo) / am * 36).toFixed(1)}`).join('L');
    const prof = `<svg viewBox="0 0 300 44" preserveAspectRatio="none" aria-hidden="true"><path d="M0 44L${li}L300 44Z"/></svg>`;
    el.innerHTML = `<i class="svpt" aria-hidden="true"></i><button class="rondb svx" data-sv="x" aria-label="Quitter le survol">✕</button><div class="svm" role="group" aria-label="Fond de carte"><button data-sv="satellite">Satellite</button><button data-sv="plan">Plan</button></div><p class="svc" role="status">Je prépare le relief…</p><div class="svb"><div class="svt"><b>${esc(nom || 'Ton tracé')}</b><button data-sv="v" id="svv" aria-label="Vitesse 1">×1</button></div><div class="svp"><button class="svj" id="svj" data-sv="j" aria-label="Mettre en pause">${ic(PAUSE)}</button><div class="svg"><div class="svf">${prof}</div><div class="svf fait">${prof}</div><i></i><input type="range" min="0" max="1000" value="0" aria-label="Avancer dans le tracé"></div></div><div class="svn"><div><b id="svk">${km(0)}</b><span>Distance</span></div><div><b id="svz">${met(zs[0])}</b><span>Altitude</span></div><div><b id="svg">0 %</b><span>Pente</span></div></div></div>`;
    document.body.append(el); document.body.classList.add('survol'); S.bar = el.querySelector('.svg'); S.cur = el.querySelector('input'); S.pt = el.querySelector('.svpt'); Carte.pose('curseur', null); m.on('move', point);
    el.addEventListener('click', e => { const b = e.target.closest('[data-sv]'); if (!b || !S) return; const k = b.dataset.sv; if (k === 'x') ferme(); else if (k === 'satellite' || k === 'plan') { if (k !== S.fond) { Regl.survolPlan = k === 'plan'; Regl.sauve(); habille(k); if (!S.joue && !S.charge) { S.zs = null; S.vu = 0; camera(0); } } } else if (k === 'v') { S.v = S.v === 1 ? 2 : S.v === 2 ? 4 : S.v === 4 ? .5 : 1; b.textContent = '×' + nf(S.v, 1); b.setAttribute('aria-label', 'Vitesse ' + nf(S.v, 1)); } else if (S.charge) return; else if (!S.joue) { if (S.d >= S.L) S.d = 0; S.zs = null; camera(0); etat(true); } else etat(false); });
    S.cur.addEventListener('input', () => { if (!S || S.charge) return; S.d = S.L * S.cur.value / 1000; S.zs = null; S.vu = 0; S.plus = 0; camera(0); });
    S.normal = (f => f === 'satellite' ? Nuit.on ? 'nuit' : 'sentier' : f)(fondVu()); if (!Regl.relief3d) { Regl.relief3d = true; Carte.relief(); } m.stop(); habille(Regl.survolPlan ? 'plan' : 'satellite'); m.setSky({ 'sky-color': '#3f78b5', 'horizon-color': '#c3d9ea', 'fog-color': '#b9cbd8', 'sky-horizon-blend': .7, 'horizon-fog-blend': .6, 'fog-ground-blend': .85 }); m.setCenterClampedToGround(false); mention(); photos(true);
    // une image par position : sans ça, chaque image relancerait tout ce qui attend la fin d'un geste
    m.fire = function (e) { return TUT.has(e && e.type) ? this : Object.getPrototypeOf(this).fire.apply(this, arguments); };
    doigts(false); Charte.heure(true); camera(0); await attend(7000); if (!S || S.el !== el) return; camera(0); await attend(2500); if (!S || S.el !== el) return; mention(); S.charge = false; el.classList.add('pret'); if (S.fond === 'satellite' && Carte.habit() !== 'satellite') dit('Pas de photo satellite sans réseau : survol sur la carte.', 5000);
    etat(document.visibilityState === 'visible'); S.t = performance.now(); S.raf = requestAnimationFrame(tour); el.querySelector('#svj').focus({ preventScroll: true });
  }
  function ferme() {
    if (!S) return false; const o = S, m = Carte.map; S = null; cancelAnimationFrame(o.raf); dort(); o.el.remove(); document.body.classList.remove('survol'); doigts(true); Doigts.vol(m, false); delete m.fire; m.off('move', point); m.stop(); m.setCenterClampedToGround(true); Carte.pose('curseur', null); Carte.force(''); photos(false); if (!o.relief) Regl.relief3d = false; Carte.relief(); m.stop(); m.jumpTo(o.vue); Charte.heure(true); App.rend(true); return true;
  }
  document.addEventListener('visibilitychange', () => { if (S && S.joue && document.visibilityState !== 'visible') etat(false); });
  addEventListener('keydown', e => { if (S && e.key === 'Escape') { e.stopImmediatePropagation(); ferme(); } }, true);
  return { ouvre, ferme, prepare, get S() { return S; } };
})();
