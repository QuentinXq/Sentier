// Outils communs : affichage, réglages, stockage sur le téléphone, partage de fichiers.
'use strict';
// le site de tracés, sur ordinateur : mêmes pages, sans ce qui n'a de sens que sur le téléphone
// chaque changement local est signalé à la sauvegarde de l'appli et au compte
const Change = (s, id, ote) => { if (window.Natif) Natif.change(s, id, ote); if (typeof Compte !== 'undefined') Compte.change(s, id, ote); };
const SITE = !!window.SITE, EN = document.documentElement.lang === 'en';
const App = { actions: {}, changements: {}, glisse: {}, plis: {}, onglet: 'carte' }; // complété par app.js
const $ = s => document.querySelector(s), esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = (v, d = 0) => { const s = Number(v).toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }); return /^-[0,.]+$/.test(s) ? s.slice(1) : s; }, km = (m, d = 1) => nf(m / 1000, d) + '\u00a0km', met = v => nf(Math.round(v)) + '\u00a0m';
const jourISO = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'), deISO = s => { const [a, m, j] = String(s).split('-').map(Number); return new Date(a, m - 1, j); };
const dateFr = (d, o = { weekday: 'short', day: 'numeric', month: 'short' }) => new Date(d).toLocaleDateString('fr-FR', o), nid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
// une seule famille d'icônes au trait pour toute l'appli
const TRAIT = {
  oeil: 'M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12ZM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
  carte: 'm3 6 6-2 6 2 6-2v14l-6 2-6-2-6 2ZM9 4v14M15 6v14', trace: 'M7.500 19H15a3.500 3.500 0 0 0 0-7H9a3.500 3.500 0 0 1 0-7h7.500M5 21.200a2.200 2.200 0 1 0 0-4.400 2.200 2.200 0 0 0 0 4.400ZM19 7.200a2.200 2.200 0 1 0 0-4.400 2.200 2.200 0 0 0 0 4.400Z', pos: 'M20 4 3 11l7.500 2.500L13 21Z', loupe: 'M11 17.500a6.500 6.500 0 1 0 0-13 6.500 6.500 0 0 0 0 13ZM16 16l4.500 4.500', heure: 'M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17ZM12 7.500V12l3 2', pas: 'M9 6v12M15 6v12', alerte: 'M12 4 2.500 20h19ZM12 10v4.500M12 17.300v.2', droite: 'M7 20v-8a4 4 0 0 1 4-4h8M15 4l4 4-4 4', gauche: 'M17 20v-8a4 4 0 0 0-4-4H5M9 4 5 8l4 4', droit: 'M12 21V4M6.500 9.500 12 4l5.500 5.500', lacets: 'M5 21h9a3.500 3.500 0 0 0 0-7h-4a3.500 3.500 0 0 1 0-7h9M16 4l3 3-3 3', plus: 'M12 5v14M5 12h14', x: 'm6 6 12 12M18 6 6 18', haut: 'm6 14.500 6-6 6 6', bas: 'm6 9.500 6 6 6-6',
  photo: 'M4 8h3.500L9 5.500h6L16.500 8H20v11H4ZM12 16.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7Z',
  sat: 'm9.500 14.500-4 4M13 8l3 3-4.500 4.500-3-3ZM10.500 5.500 8 8l-4-4 2.500-2.500ZM18.500 13.500 16 16l4 4 2.500-2.500ZM14 5a5 5 0 0 1 5 5M14 1.500a8.500 8.500 0 0 1 8.500 8.500',
  pluie: 'M7 15a4 4 0 0 1 .500-8A5 5 0 0 1 17 8.500a3.300 3.300 0 0 1 0 6.500ZM9 18l-1 3M13 18l-1 3M17 18l-1 3', radar: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 7.500a4.500 4.500 0 1 0 0 9 4.500 4.500 0 0 0 0-9ZM12 12l6-6.500', vent: 'M3 9h11a3 3 0 1 0-3-3M3 14.500h15a3 3 0 1 1-3 3M3 11.700h6', rafale: 'M13 2 5 13.500h6L10 22l8-11.500h-6Z', temp: 'M14 14V5a2 2 0 1 0-4 0v9a4 4 0 1 0 4 0ZM12 9v7', neige: 'M12 3v18M4.200 7.500l15.600 9M19.800 7.500l-15.600 9M9.500 4.500 12 6.500l2.500-2M9.500 19.500 12 17.500l2.500 2', chute: 'M7 14a4 4 0 0 1 .500-8A5 5 0 0 1 17 7.500a3.300 3.300 0 0 1 0 6.500ZM8 18v.1M12 17.500v.1M16 18v.1M10 21v.1M14 21v.1', nuage: 'M7 18a4.500 4.500 0 0 1 .500-9A5.500 5.500 0 0 1 18 10.500 3.800 3.800 0 0 1 17.500 18Z', soleil: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M18.700 5.300l-1.400 1.400M6.700 17.300l-1.400 1.400', aval: 'm3 20 7-13 4 6 2-3 5 10ZM8 11l2 2 2-2', lune: 'M20 14.500A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500Z',
  ombre: 'M12 4v16M12 4a8 8 0 0 1 0 16M12 8h5.500M12 12h8M12 16h5.500M12 4a8 8 0 0 0 0 16',
  maison: 'm4 11 8-7 8 7v9h-5v-6H9v6H4Z', parking: 'M8 4h8a4 4 0 0 1 4 4v8a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4ZM10 16.500V8h2.800a2.400 2.400 0 0 1 0 4.800H10', refuge: 'm3 12 9-8 9 8M6 10v10h12V10M10 20v-5h4v5', sommet: 'm3 19 6.500-12 4 7 2-3L21 19Z', col: 'M3 18c3 0 4-9 6.500-9S11 15 13 15s2-6 4-6 2 9 4 9', goutte: 'M12 4c3.500 4.500 5.500 7.300 5.500 10a5.500 5.500 0 0 1-11 0c0-2.700 2-5.500 5.500-10Z', lieu: 'M12 21s-6.500-6-6.500-11a6.500 6.500 0 0 1 13 0c0 5-6.500 11-6.500 11ZM12 12.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5Z',
  route: 'M14.500 5.500a1.700 1.700 0 1 0 0-3.400 1.700 1.700 0 0 0 0 3.400ZM8 9l3.500-2 3 1.500L16 11l3 1M11.500 7.500 9.500 13l3.500 2.500L12 21M9.500 13 8 16.500H4', trail: 'm2.500 20 6-10 3 5 2-3 5 8ZM17 7V3l4 1.500L17 6', rando: 'M7 3v9l-1.500 3.500V18H19v-1.500c0-2-1.500-3-3.500-3.500L12 11V3ZM5.500 21H19M12 6h-2M12 8.500h-2', alpi: 'M4 20 15 6M9 4.500c4-1 8 .5 11 4-3-1.300-5.500-1.500-8-.5M4 20l3-1'
};
const trait = (k, t = 22, w = 1.9) => `<svg class="tr" width="${t}" height="${t}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${TRAIT[k] || TRAIT.lieu}"/></svg>`;
const SPORT = Object.fromEntries(['route', 'trail', 'rando', 'alpi'].map(k => [k, trait(k, 26)]));
const ACT = { route: 'Course', trail: 'Trail', rando: 'Rando', alpi: 'Alpinisme' };
const SAC = ['Non classé', 'T1 Randonnée', 'T2 Rando en montagne', 'T3 Rando exigeante', 'T4 Rando alpine', 'T5 Alpine exigeante', 'T6 Alpine difficile'];
const SACC = ['#0071eb', '#2ea44f', '#e6b800', '#f08c00', '#e03131', '#9c36b5', '#1c1c1e'];
const couleurPente = g => { const a = Math.abs(g); return a < .05 ? '#34a853' : a < .1 ? '#a3c313' : a < .15 ? '#f5b301' : a < .25 ? '#f07a13' : a < .35 ? '#d9301a' : '#8e1b6b'; };

const Regl = (() => {
  const K = SITE ? 'neve.site' : 'sentier.reglages', def = {
    pret: false, marche: 1, base: 'sentier', couches: { sentiers: true, pentes: false, refuges: true, courbes: true, parkings: true, passages: false }, relief3d: false, voix: true, apprend: true, chaussures: []
  };
  let v; try { v = JSON.parse(localStorage.getItem(K)) || {}; } catch (e) { v = {}; }
  const o = { ...structuredClone(def), ...v, couches: { ...def.couches, ...v.couches } };
  // ce qui n'existe plus est effacé du téléphone : programme, poids et suivi du Coach, objectif, produits et niveau de course, clé Météo-France
  const VIEUX = ['cleMF', 'debut', 'plan', 'suivi', 'seance', 'course', 'habitue', 'produits', 'facile', 'refKm', 'refDp', 'refMin', 'poids', 'viseA'];
  o.propre = x => { for (const k of VIEUX) delete x[k]; if (x.rythmes !== 3) { x.marche = 1; x.rythmes = 3; } return x; }; // rythme des panneaux, tant qu'on n'en choisit pas un autre
  o.sauve = () => { try { localStorage.setItem(K, JSON.stringify(o)); Change('reglages'); } catch (e) { dit('Impossible d’enregistrer : la mémoire du téléphone est pleine.'); } };
  // sans sortie enregistrée, une allure prudente : 7 min 30 au kilomètre sur le plat, 9 min en trail (calc.js)
  o.base0 = () => ({ facile: 450, marche: o.marche });
  // ce que tes sorties ont appris à l'appli passe avant l'allure de départ
  o.profil = () => { const p = o.base0(), a = Forme.appris(); return a ? { ...p, marche: a.marche || p.marche, appris: a.pret ? a : null } : p; };
  o.cle = K; const vieux = VIEUX.some(k => k in o) || o.rythmes !== 3 && Object.keys(v).length; o.propre(o); if (vieux) try { localStorage.setItem(K, JSON.stringify(o)); } catch (e) {} return o;
})();

// sombre : comme l'iPhone, ou dès la nuit pendant une sortie (effort.js), ou selon le réglage
const Nuit = { mq: matchMedia('(prefers-color-scheme: dark)'), soir: false, vu: false, get on() { const t = Regl.theme || 'auto'; return t === 'auto' ? Nuit.mq.matches || Nuit.soir : t === 'sombre'; } };
// fond affiché : en sombre, la carte de nuit par défaut, mais un fond choisi en sombre est respecté ; le choix du mode clair reste à part
let fondForce = ''; // le survol d'un tracé impose la photo satellite, sans toucher au réglage
const fondVu = () => fondForce ? fondForce : !Nuit.on ? Regl.base : Regl.baseNuit || (Regl.base === 'sentier' || Regl.base === 'relief' ? 'nuit' : Regl.base);
document.documentElement.dataset.theme = Nuit.on ? 'dark' : 'light';

const DB = (() => {
  let p; const ouvre = () => p || (p = new Promise((ok, ko) => { const r = indexedDB.open(SITE ? 'neve-site' : 'sentier', 2); r.onupgradeneeded = () => { for (const s of ['traces', 'sorties', 'divers', 'photos']) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, { keyPath: 'id' }); }; r.onsuccess = () => ok(r.result); r.onerror = () => { p = null; ko(r.error); }; }));
  const op = async (s, m, f) => { const d = await ouvre(); return new Promise((ok, ko) => { const t = d.transaction(s, m), q = f(t.objectStore(s)); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => ko(t.error); }); };
  const vu = (s, id, ote) => x => { if (s !== 'divers' || id === 'montees') Change(s === 'divers' ? 'montees' : s, id, ote); return x; };
  return { tout: s => op(s, 'readonly', o => o.getAll()), lit: (s, id) => op(s, 'readonly', o => o.get(id)), met: (s, v) => op(s, 'readwrite', o => o.put(v)).then(vu(s, v && v.id)), ote: (s, id) => op(s, 'readwrite', o => o.delete(id)).then(vu(s, id, true)), cles: s => op(s, 'readonly', o => o.getAllKeys()), mets: (s, l) => op(s, 'readwrite', o => { for (const v of l) o.put(v); }) };
})();

// deux doigts hors de la carte ne grossissent pas l'écran
for (const t of ['gesturestart', 'gesturechange']) document.addEventListener(t, e => e.preventDefault(), { passive: false });
let ditT; function dit(t, dur = 4200) { const e = $('#dit'); e.textContent = t; e.hidden = false; clearTimeout(ditT); ditT = setTimeout(() => e.hidden = true, dur); }
// une suppression se fait tout de suite et peut s'annuler pendant six secondes
let remT; function annulable(t, remets) { let e = $('#remet'); if (!e) { e = document.createElement('div'); e.id = 'remet'; e.setAttribute('role', 'status'); document.body.append(e); } e.innerHTML = `<span class="grow">${esc(t)}</span><button>Annuler</button>`; e.hidden = false; const fin = () => { clearTimeout(remT); e.hidden = true; }; clearTimeout(remT); remT = setTimeout(fin, 6000); e.querySelector('button').onclick = async () => { fin(); try { await remets(); dit('C’est remis.', 1800); } catch (x) { dit('Impossible de le remettre : ' + x.message, 7000); } }; }
// question en bas d'écran : renvoie la valeur du bouton choisi, ou null
function demande(titre, texte, choix, non = 'Annuler') { return new Promise(ok => { const d = $('#dialogue'); d.innerHTML = `<div class="card"><h3>${esc(titre)}</h3>${texte ? `<p class="soft">${esc(texte)}</p>` : ''}<div class="pile">${choix.map(([v, l, c, e]) => `<button data-v="${esc(v)}" class="${c || ''}">${e ? `<i>${e}</i>` : ''}${esc(l)}</button>`).join('')}<button data-v="">${esc(non)}</button></div></div>`; d.hidden = false; d.onclick = e => { const b = e.target.closest('button'); if (!b && e.target !== d) return; d.hidden = true; ok(b && b.dataset.v || null); }; d.querySelector('button').focus({ preventScroll: true }); }); }

async function donneFichier(nom, texte, type) {
  const f = new File([texte], nom, { type });
  try { if (navigator.canShare && navigator.canShare({ files: [f] }) && matchMedia('(pointer:coarse)').matches) { await navigator.share({ files: [f] }); return true; } } catch (e) { if (e.name === 'AbortError') return false; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = nom; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 3e4); return true;
}
const choisitFichier = accept => new Promise(ok => { const i = document.createElement('input'); i.type = 'file'; if (accept) i.accept = accept; i.style.display = 'none'; document.body.append(i); i.onchange = async () => { const f = i.files[0]; i.remove(); ok(f ? { nom: f.name, texte: await f.text() } : null); }; i.oncancel = () => { i.remove(); ok(null); }; i.click(); });
const nomFichier = s => (s || 'trace').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'trace';

const Gpx = {
  ecrit(nom, pts, points = []) { const x = esc; return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Névé" xmlns="http://www.topografix.com/GPX/1/1" xmlns:gpxtpx="http://www.garmin.com/xmlschemas/TrackPointExtension/v1">\n<metadata><name>${x(nom)}</name></metadata>\n${points.map(w => `<wpt lat="${w.p[1].toFixed(6)}" lon="${w.p[0].toFixed(6)}"><name>${x(w.nom)}</name></wpt>`).join('\n')}\n<trk><name>${x(nom)}</name><trkseg>\n${pts.map(q => `<trkpt lat="${q.p[1].toFixed(6)}" lon="${q.p[0].toFixed(6)}">${q.z != null ? `<ele>${q.z.toFixed(1)}</ele>` : ''}${q.t ? `<time>${new Date(q.t).toISOString()}</time>` : ''}${q.f ? `<extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>${q.f}</gpxtpx:hr></gpxtpx:TrackPointExtension></extensions>` : ''}</trkpt>`).join('\n')}\n</trkseg></trk>\n</gpx>\n`; },
  lit(t) {
    const d = new DOMParser().parseFromString(t, 'text/xml'); if (d.querySelector('parsererror')) return null; const tous = n => [...d.getElementsByTagNameNS('*', n)];
    let l = tous('trkpt'); if (l.length < 2) l = tous('rtept'); if (l.length < 2) return null;
    const enf = (e, n) => { for (const c of e.children) if (c.localName === n) return c.textContent.trim(); return null; };
    const pts = l.map(e => { const z = parseFloat(enf(e, 'ele')), h = Date.parse(enf(e, 'time') || ''), x = e.getElementsByTagNameNS('*', 'hr')[0] || e.getElementsByTagNameNS('*', 'heartrate')[0], f = x ? parseFloat(x.textContent) : NaN; return { p: [parseFloat(e.getAttribute('lon')), parseFloat(e.getAttribute('lat'))], z: isFinite(z) ? z : null, h: isFinite(h) ? h : null, ...(f >= 30 && f <= 240 ? { fc: Math.round(f) } : {}) }; }).filter(q => isFinite(q.p[0]) && isFinite(q.p[1]));
    const trk = tous('trk')[0] || tous('rte')[0]; return pts.length < 2 ? null : { nom: trk && enf(trk, 'name') || '', type: trk && enf(trk, 'type') || '', pts, points: tous('wpt').map(e => ({ p: [parseFloat(e.getAttribute('lon')), parseFloat(e.getAttribute('lat'))], nom: enf(e, 'name') || 'Point' })).filter(q => isFinite(q.p[0])) };
  }
};

// Octets exacts d'une image PNG de données (8 bits, 1 ou 3 plans). Le canevas de Safari corrige les niveaux de gris : une donnée en sortirait changée.
async function pngBrut(src) {
  const b = src instanceof Uint8Array ? src : new Uint8Array(await src.arrayBuffer()), D = new DataView(b.buffer, b.byteOffset, b.byteLength), l = []; if (D.getUint32(0) !== 0x89504e47) throw new Error('image'); let i = 8, w = 0, h = 0, n = 0;
  while (i < b.length) { const t = D.getUint32(i), k = D.getUint32(i + 4), a = i + 8; if (k === 0x49484452) { w = D.getUint32(a); h = D.getUint32(a + 4); n = { 0: 1, 2: 3, 6: 4 }[b[a + 9]]; if (b[a + 8] !== 8 || !n || b[a + 12]) throw new Error('image'); } else if (k === 0x49444154) l.push(b.subarray(a, a + t)); else if (k === 0x49454e44) break; i = a + t + 4; }
  const s = new Uint8Array(await new Response(new Blob(l).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()), L = w * n, o = new Uint8Array(L * h); if (s.length < (L + 1) * h) throw new Error('image coupée');
  for (let y = 0, p = 0; y < h; y++) {
    const f = s[p++], q = y * L; for (let x = 0; x < L; x++, p++) { const a = x >= n ? o[q + x - n] : 0, u = y ? o[q + x - L] : 0; let v = 0; if (f === 1) v = a; else if (f === 2) v = u; else if (f === 3) v = a + u >> 1; else if (f === 4) { const c = x >= n && y ? o[q + x - L - n] : 0, e = a + u - c, A = Math.abs(e - a), B = Math.abs(e - u), C = Math.abs(e - c); v = A <= B && A <= C ? a : B <= C ? u : c; } o[q + x] = s[p] + v; }
  } return { d: o, w, h, n };
}
