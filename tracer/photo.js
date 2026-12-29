// Photo du jour : le passage quotidien des satellites VIIRS, bien plus net que Meteosat (NASA EOSDIS GIBS, sans clé).
// Deux rendus : couleurs naturelles, et neige en rouge pour ne pas la confondre avec les nuages.
'use strict';
const Photo = (() => {
  const G = 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/', SAT = [['NOAA20', 'NOAA-20'], ['SNPP', 'Suomi NPP'], ['NOAA21', 'NOAA-21']], REN = { nat: 'TrueColor', neige: 'BandsM3-I3-M11' }, N = 15, J = 864e5;
  const nom = (s, r) => `VIIRS_${s}_CorrectedReflectance_${REN[r]}`, lus = {}, vus = new Map();
  // jours réellement publiés : hors de cette liste, le serveur peut servir un autre jour
  function jours(s, r) { const k = s + r, m = lus[k]; if (m && Date.now() - m.t < 6e5) return m.p; const o = { t: Date.now(), p: va(`${G}1.0.0/${nom(s, r)}/default/GoogleMapsCompatible_Level9/all/all.xml`, { ms: 15000 }).then(x => x.text()).then(x => { const d = /<Domain>([^<]+)</.exec(x); if (!d) throw new Error('format'); return d[1].split(',').map(q => q.trim().split('/')).map(q => [q[0].slice(0, 10), (q[1] || q[0]).slice(0, 10)]); }) }; o.p.catch(() => { if (lus[k] === o) delete lus[k]; }); return (lus[k] = o).p; }
  const tuile = (s, r, j) => `${G}${nom(s, r)}/default/${j}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg`;
  // l'endroit est-il bien photographié ce jour-là ? Une image absente ou noire ne compte pas
  function couvert(s, r, j, p) {
    const z = 6, n = 2 ** z, x = Math.floor((p[0] + 180) / 360 * n), y = Math.floor((1 - Math.asinh(Math.tan(p[1] * Math.PI / 180)) / Math.PI) / 2 * n), k = [s, r, j, x, y].join(), m = vus.get(k); if (m && (m.ok || Date.now() - m.t < 6e5)) return m.p; const o = { t: Date.now(), ok: false };
    o.p = (async () => { let b; try { b = await (await va(tuile(s, r, j).replace('{z}', z).replace('{y}', y).replace('{x}', x), { ms: 15000 })).blob(); } catch (e) { if (e.statut === 404) return false; throw e; } const i = await createImageBitmap(b), c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'); g.drawImage(i, 0, 0, 32, 32); const d = g.getImageData(0, 0, 32, 32).data; let q = 0; for (let a = 0; a < d.length; a += 4) if (Math.max(d[a], d[a + 1], d[a + 2]) < 8) q++; return o.ok = q < 32 * 32 * .4; })(); o.p.catch(() => vus.delete(k)); vus.set(k, o); while (vus.size > 60) vus.delete(vus.keys().next().value); return o.p;
  }
  // le premier satellite qui a une vraie photo de ce jour ici, ou null
  async function choisit(j, r, p) { let ko = null, lu = false; for (const [s, titre] of SAT) try { const l = await jours(s, r); lu = true; if (l.some(([a, b]) => j >= a && j <= b) && await couvert(s, r, j, p)) return { s, titre, tuiles: tuile(s, r, j) }; } catch (e) { ko = e; } if (ko || !lu) throw ko || new Error('service'); return null; }
  const midi = j => +deISO(j) + 13 * 36e5;
  // quinze jours : jusqu'à la dernière photo, ou autour du jour choisi
  async function temps(jour, r, p) {
    let fin = jourISO(); if (!jour) for (let i = 0; i < 4; i++) { const q = jourISO(new Date(Date.now() - i * J)); if (await choisit(q, r, p)) { fin = q; break; } if (i === 3) throw new Error('vide'); }
    else { const f = new Date(midi(jour)); f.setDate(f.getDate() + 7); fin = jourISO(f) > fin ? fin : jourISO(f); } const l = []; for (let i = N - 1; i >= 0; i--) { const d = new Date(midi(fin)); d.setDate(d.getDate() - i); l.push(midi(jourISO(d))); } return l;
  }
  return { temps, choisit, jours, midi };
})();
