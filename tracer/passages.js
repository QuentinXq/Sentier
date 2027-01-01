// Ce que le tracé traverse : glaciers et gués, d'après OpenStreetMap. Gardé avec le tracé, pour être lu sans réseau.
'use strict';
const Passages = (() => {
  let cours = ''; const cle = T => Math.round(T.prof.pts.at(-1).d) + '|' + T.prof.pts[0].p.map(v => v.toFixed(4)).join(), de = T => T.pas2 && T.pas2.k === cle(T) ? T.pas2 : null;
  // un contour coupé en morceaux se teste pareil : on compte les bords franchis
  const dedans = (p, S) => { let d = false; for (const [a, b] of S) if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) d = !d; return d; };
  function bords(e) { const S = [], g = l => { for (let i = 1; i < l.length; i++) S.push([[l[i - 1].lon, l[i - 1].lat], [l[i].lon, l[i].lat]]); }; if (e.geometry) g(e.geometry); for (const m of e.members || []) if (m.geometry) g(m.geometry); return S; }
  function analyse(el, q) {
    const f = [], g = []; for (const e of el) { const t = e.tags || {}; if (t.natural !== 'glacier') { if (t.ford && t.ford !== 'no') { const c = e.center || e, p = [c.lon, c.lat]; let i = 0, m = 1e9; q.forEach((x, k) => { const d = Calc.dist(x.p, p); if (d < m) { m = d; i = k; } }); if (m < 60 && !f.some(y => Math.abs(y - q[i].d) < 60)) f.push(Math.round(q[i].d)); } continue; } const S = bords(e); let n = 0, a = -1, z = -1; q.forEach((x, i) => { if (dedans(x.p, S)) { if (a < 0) a = i; z = i; n += i ? x.d - q[i - 1].d : 0; } }); if (a >= 0 && n >= 30) g.push({ nom: t['name:fr'] || t.name || '', m: Math.round(n), a: Math.round(q[a].d), b: Math.round(q[z].d) }); }
    return { f: f.sort((a, b) => a - b), g: g.sort((a, b) => a.a - b.a) };
  }
  async function cherche(T = Trace.t) {
    if (!T || !T.prof || T.act === 'route' || de(T) || !navigator.onLine || cours === cle(T)) return; const k = cours = cle(T), q = T.prof.pts, n = Math.min(110, Math.max(2, Math.round(q.at(-1).d / 120))), l = Array.from({ length: n }, (_, i) => q[Math.round(i / (n - 1) * (q.length - 1))]), s = l.map(x => x.p[1].toFixed(5) + ',' + x.p[0].toFixed(5)).join(','), hi = q.reduce((a, b) => b.z > a.z ? b : a);
    const gl = hi.z > 1500, rq = `[out:json][timeout:40];${gl ? `is_in(${hi.p[1].toFixed(5)},${hi.p[0].toFixed(5)})->.h;(nwr[natural=glacier](around:40,${s});way(pivot.h)[natural=glacier];rel(pivot.h)[natural=glacier];);out geom;` : ''}nwr[ford](around:15,${s});out tags center 60;`;
    try { let j, err; for (const u of ADR.overpass) try { j = await (await va(u, { ms: 42000, method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent(rq) })).json(); if (j.remark && !j.elements.length) throw new Error(j.remark); break; } catch (e) { err = e; j = null; } if (!j) throw err; T.pas2 = { k, lu: Date.now(), ...analyse(j.elements, q) }; if (T.garde && Trace.t === T) await Trace.sauve(true); } catch (e) { T.pas2e = { k, t: Date.now() }; } cours = ''; if (Trace.t === T) App.rend(true);
  }
  const ks = d => nf(d / 1000, 1), noms = g => g.map(x => x.nom ? `${x.nom} (${met(x.m)}, km ${ks(x.a)})` : `${met(x.m)} au km ${ks(x.a)}`).join(', ');
  // toujours « à vérifier » : on ne connaît pas la hauteur de l'eau. Pluie ou fonte : on dit pourquoi elle peut monter
  const monte = (T, mm, d) => { const M = d.getMonth(); return mm >= 5 ? 'pluie' : M >= 3 && M <= 6 && T.prof.pts.some(p => p.z > 1500) ? 'fonte' : ''; }, pluie = () => Math.max(0, ...(Array.isArray(Trace.wx) ? Trace.wx : []).map(w => w.mm || 0));
  // mm : pluie annoncée pendant la sortie ; d : jour du départ
  function points(T, mm, d) {
    if (T.act === 'route') return []; const x = de(T), o = []; if (!x) { if (T.prof.pts.some(p => p.z > 2400)) o.push([cours ? 'at' : 'or', 'Glaciers', cours ? 'Je regarde ce que le tracé traverse…' : 'Non vérifié : le tracé monte haut, regarde la carte.']); return o; }
    if (x.g.length) o.push([T.act === 'alpi' ? 'or' : 'no', 'Glacier sur le tracé', `${noms(x.g)}. Crevasses, parfois cachées par la neige\u00a0: encordement, matériel et formation nécessaires.`]);
    if (x.f.length) { const g = monte(T, mm, d); o.push(['or', x.f.length > 1 ? 'Passages à gué' : 'Passage à gué', `Km ${x.f.slice(0, 6).map(ks).join(', ')}${x.f.length > 6 ? '…' : ''}. ${g === 'pluie' ? 'Pluie annoncée : l’eau peut monter vite.' : g ? 'En période de fonte, l’eau monte l’après-midi : passe tôt.' : 'Hauteur de l’eau inconnue : renonce si le courant dépasse les genoux.'}`]); }
    return o;
  }
  function h(T) { const x = de(T), g = monte(T, pluie(), T.depart ? deISO(T.depart.jour) : new Date()); if (T.act === 'route' || !x || !x.g.length && !x.f.length) return ''; return `<h3>Glaciers et gués</h3><div class="bloc">${x.g.map(g => `<div class="ligne"><span class="ctr ${T.act === 'alpi' ? 'or' : 'no'}" aria-hidden="true">!</span><span class="grow"><b>${esc(g.nom || 'Glacier')}</b><small>${met(g.m)} sur la glace, du km ${ks(g.a)} au km ${ks(g.b)}</small></span></div>`).join('')}${x.f.length ? `<div class="ligne"><span class="ctr or" aria-hidden="true">!</span><span class="grow"><b>${x.f.length > 1 ? `${nf(x.f.length)} passages à gué` : 'Un passage à gué'}</b><small>Km ${x.f.slice(0, 12).map(ks).join(', ')} · ${g === 'pluie' ? 'pluie annoncée, l’eau peut monter' : g ? 'fonte, passe tôt' : 'eau à vérifier sur place'}</small></span></div>` : ''}</div><p class="soft">D’après OpenStreetMap. Les glaciers reculent : le contour peut dater, et une moraine instable prendre sa place.</p>${Methode.bt('acces')}`; }
  return { cherche, points, h, analyse, dedans, de };
})();
