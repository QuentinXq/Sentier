// Outils communs : affichage, réglages, stockage sur le téléphone, partage de fichiers.
'use strict';
const App = { actions: {}, changements: {}, glisse: {}, plis: {}, onglet: 'carte' }; // complété par app.js
const $ = s => document.querySelector(s), esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = (v, d = 0) => Number(v).toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }), km = (m, d = 1) => nf(m / 1000, d) + '\u00a0km', met = v => nf(Math.round(v)) + '\u00a0m';
const jourISO = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'), deISO = s => { const [a, m, j] = String(s).split('-').map(Number); return new Date(a, m - 1, j); };
const dateFr = (d, o = { weekday: 'short', day: 'numeric', month: 'short' }) => new Date(d).toLocaleDateString('fr-FR', o), nid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const SPORT = { route: '🏃', trail: '⛰️', rando: '🥾', alpi: '🧗' };
const ACT = { route: 'Course', trail: 'Trail', rando: 'Rando', alpi: 'Alpinisme' };
const SAC = ['Non classé', 'T1 Randonnée', 'T2 Rando en montagne', 'T3 Rando exigeante', 'T4 Rando alpine', 'T5 Alpine exigeante', 'T6 Alpine difficile'];
const SACC = ['#0071eb', '#2ea44f', '#e6b800', '#f08c00', '#e03131', '#9c36b5', '#1c1c1e'];
const couleurPente = g => { const a = Math.abs(g); return a < .05 ? '#34a853' : a < .1 ? '#a3c313' : a < .15 ? '#f5b301' : a < .25 ? '#f07a13' : a < .35 ? '#d9301a' : '#8e1b6b'; };

const Regl = (() => {
  const K = 'sentier.reglages', def = {
    pret: false, facile: 390, refKm: 26, refDp: 1500, refMin: 284, marche: .65, debut: '2026-11-09', course: { nom: '', date: '', km: 0, dp: 0 }, habitue: 'regulier', base: 'sentier', couches: { sentiers: true, pentes: false, refuges: true, courbes: true, parkings: true, passages: false }, relief3d: false, voix: true, apprend: true, chaussures: [], cleMF: '', seance: null,
    produits: [{ id: 'gel', nom: 'Gel', type: 'gel', g: 25, na: 50, ml: 0 }, { id: 'barre', nom: 'Barre', type: 'barre', g: 25, na: 60, ml: 0 }, { id: 'iso', nom: 'Boisson d’effort', type: 'boisson', g: 30, na: 300, ml: 500 }, { id: 'sel', nom: 'Pastille d’électrolytes', type: 'sel', g: 0, na: 250, ml: 0 }]
  };
  let v; try { v = JSON.parse(localStorage.getItem(K)) || {}; } catch (e) { v = {}; }
  const o = { ...structuredClone(def), ...v, couches: { ...def.couches, ...v.couches }, course: { ...def.course, ...v.course } };
  // nouveaux rythmes de rando : l'ancien « moyen » suivait les panneaux, trop lent pour quelqu'un qui court
  if (!o.rythmes) { o.marche = { 1.2: 1, 1: .65, .8: .8, .6: .65 }[o.marche] || .65; o.rythmes = 2; }
  o.sauve = () => { try { localStorage.setItem(K, JSON.stringify(o)); if (window.Natif) Natif.change(); } catch (e) { dit('Impossible d’enregistrer : la mémoire du téléphone est pleine.'); } };
  o.base0 = () => ({ facile: o.facile, refKm: o.refKm, refDp: o.refDp, refMin: o.refMin, marche: o.marche });
  // ce que tes sorties ont appris à l'appli passe avant les réglages
  o.profil = () => { const p = o.base0(), a = Forme.appris(); return a ? { ...p, marche: a.marche || p.marche, appris: a.pret ? a : null } : p; };
  o.cle = K; return o;
})();

const DB = (() => {
  let p; const ouvre = () => p || (p = new Promise((ok, ko) => { const r = indexedDB.open('sentier', 1); r.onupgradeneeded = () => { r.result.createObjectStore('traces', { keyPath: 'id' }); r.result.createObjectStore('sorties', { keyPath: 'id' }); r.result.createObjectStore('divers', { keyPath: 'id' }); }; r.onsuccess = () => ok(r.result); r.onerror = () => { p = null; ko(r.error); }; }));
  const op = async (s, m, f) => { const d = await ouvre(); return new Promise((ok, ko) => { const t = d.transaction(s, m), q = f(t.objectStore(s)); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => ko(t.error); }); };
  const vu = s => x => { if (window.Natif && s !== 'divers') Natif.change(); return x; };
  return { tout: s => op(s, 'readonly', o => o.getAll()), lit: (s, id) => op(s, 'readonly', o => o.get(id)), met: (s, v) => op(s, 'readwrite', o => o.put(v)).then(vu(s)), ote: (s, id) => op(s, 'readwrite', o => o.delete(id)).then(vu(s)) };
})();

let ditT; function dit(t, dur = 4200) { const e = $('#dit'); e.textContent = t; e.hidden = false; clearTimeout(ditT); ditT = setTimeout(() => e.hidden = true, dur); }
// question en bas d'écran : renvoie la valeur du bouton choisi, ou null
function demande(titre, texte, choix) { return new Promise(ok => { const d = $('#dialogue'); d.innerHTML = `<div class="card"><h3>${esc(titre)}</h3>${texte ? `<p class="soft">${esc(texte)}</p>` : ''}<div class="pile">${choix.map(([v, l, c, e]) => `<button data-v="${esc(v)}" class="${c || ''}">${e ? `<i>${e}</i>` : ''}${esc(l)}</button>`).join('')}<button data-v="">Annuler</button></div></div>`; d.hidden = false; d.onclick = e => { const b = e.target.closest('button'); if (!b && e.target !== d) return; d.hidden = true; ok(b && b.dataset.v || null); }; d.querySelector('button').focus({ preventScroll: true }); }); }

async function donneFichier(nom, texte, type) {
  const f = new File([texte], nom, { type });
  try { if (navigator.canShare && navigator.canShare({ files: [f] }) && matchMedia('(pointer:coarse)').matches) { await navigator.share({ files: [f] }); return true; } } catch (e) { if (e.name === 'AbortError') return false; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = nom; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 3e4); return true;
}
const choisitFichier = accept => new Promise(ok => { const i = document.createElement('input'); i.type = 'file'; if (accept) i.accept = accept; i.style.display = 'none'; document.body.append(i); i.onchange = async () => { const f = i.files[0]; i.remove(); ok(f ? { nom: f.name, texte: await f.text() } : null); }; i.oncancel = () => { i.remove(); ok(null); }; i.click(); });
const nomFichier = s => (s || 'trace').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'trace';

const Gpx = {
  ecrit(nom, pts, points = []) { const x = esc; return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Sentier" xmlns="http://www.topografix.com/GPX/1/1">\n<metadata><name>${x(nom)}</name></metadata>\n${points.map(w => `<wpt lat="${w.p[1].toFixed(6)}" lon="${w.p[0].toFixed(6)}"><name>${x(w.nom)}</name></wpt>`).join('\n')}\n<trk><name>${x(nom)}</name><trkseg>\n${pts.map(q => `<trkpt lat="${q.p[1].toFixed(6)}" lon="${q.p[0].toFixed(6)}">${q.z != null ? `<ele>${q.z.toFixed(1)}</ele>` : ''}${q.t ? `<time>${new Date(q.t).toISOString()}</time>` : ''}</trkpt>`).join('\n')}\n</trkseg></trk>\n</gpx>\n`; },
  lit(t) {
    const d = new DOMParser().parseFromString(t, 'text/xml'); if (d.querySelector('parsererror')) return null; const tous = n => [...d.getElementsByTagNameNS('*', n)];
    let l = tous('trkpt'); if (l.length < 2) l = tous('rtept'); if (l.length < 2) return null;
    const enf = (e, n) => { for (const c of e.children) if (c.localName === n) return c.textContent.trim(); return null; };
    const pts = l.map(e => { const z = parseFloat(enf(e, 'ele')), h = Date.parse(enf(e, 'time') || ''); return { p: [parseFloat(e.getAttribute('lon')), parseFloat(e.getAttribute('lat'))], z: isFinite(z) ? z : null, h: isFinite(h) ? h : null }; }).filter(q => isFinite(q.p[0]) && isFinite(q.p[1]));
    const trk = tous('trk')[0] || tous('rte')[0]; return pts.length < 2 ? null : { nom: trk && enf(trk, 'name') || '', type: trk && enf(trk, 'type') || '', pts, points: tous('wpt').map(e => ({ p: [parseFloat(e.getAttribute('lon')), parseFloat(e.getAttribute('lat'))], nom: enf(e, 'name') || 'Point' })).filter(q => isFinite(q.p[0])) };
  }
};
