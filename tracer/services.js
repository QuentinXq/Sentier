// Services extérieurs : itinéraires, altitudes, refuges, points utiles, météo, recherche. Chaque appel échoue proprement.
'use strict';
const ADR = {
  ign: (l, f = 'png') => `https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=${l}&STYLE=normal&FORMAT=image/${f}&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}`,
  // SCAN 25 : accès restreint, clé publique provisoire diffusée par l'IGN pour cet usage
  scan: 'https://data.geopf.fr/private/wmts?apikey=ign_scan_ws&SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=GEOGRAPHICALGRIDSYSTEMS.MAPS&STYLE=normal&FORMAT=image/jpeg&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}',
  suisse: 'https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.pixelkarte-farbe/default/current/3857/{z}/{x}/{y}.jpeg',
  suissePentes: 'https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.hangneigung-ueber_30/default/current/3857/{z}/{x}/{y}.png',
  espagne: 'https://www.ign.es/wmts/mapa-raster?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=MTN&STYLE=default&FORMAT=image/jpeg&TILEMATRIXSET=GoogleMapsCompatible&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}',
  sentiers: 'https://tile.waymarkedtrails.org/hiking/{z}/{x}/{y}.png', dem: 'https://tiles.mapterhorn.com/{z}/{x}/{y}.webp',
  route: 'https://brouter.de/brouter', alti: 'https://data.geopf.fr/altimetrie/1.0/calcul/alti/rest/elevation.json', refuges: 'https://www.refuges.info/api/bbox', meteo: 'https://api.open-meteo.com/v1/forecast', lieu: 'https://photon.komoot.io/api/',
  overpass: ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']
};
async function va(url, { ms = 15000, ...o } = {}) { const c = new AbortController(), t = setTimeout(() => c.abort(), ms); try { const r = await fetch(url, { ...o, signal: c.signal }); if (!r.ok) { const e = new Error('Réponse ' + r.status); e.statut = r.status; try { e.texte = (await r.text()).slice(0, 200); } catch (x) {} throw e; } return r; } finally { clearTimeout(t); } }
const params = o => new URLSearchParams(o).toString();
// Wikipédia répond parfois sans résultat ou « trop de demandes » : un second essai, puis la vraie raison
async function wikipedia(o) { let j; for (let i = 0; i < 2; i++) { if (i) await new Promise(k => setTimeout(k, 1500)); j = await (await va('https://fr.wikipedia.org/w/api.php?' + params({ action: 'query', format: 'json', origin: '*', ...(i ? { maxage: 0 } : {}), ...o }), i ? { cache: 'reload' } : {})).json(); if (j.query) return j; } if (j.error) throw new Error(j.error.code || 'refus'); return j; }

let Pays = null; const chargePays = fetch('pays.json').then(r => r.json()).then(j => Pays = j).catch(() => {});
const paysDe = p => { if (!Pays) return p[0] > -5.3 && p[0] < 9.7 && p[1] > 41.2 && p[1] < 51.2 ? 'FR' : ''; for (const k in Pays) if (Calc.dansPoly(p, Pays[k])) return k; return ''; };

/* ---------- itinéraire le long des sentiers (BRouter, données OpenStreetMap) ---------- */
const Route = {
  tech(tags) { const s = /sac_scale=(\w+)/.exec(tags); const n = s ? { strolling: 1, hiking: 1, mountain_hiking: 2, demanding_mountain_hiking: 3, alpine_hiking: 4, demanding_alpine_hiking: 5, difficult_alpine_hiking: 6 }[s[1]] || 0 : 0; return Math.max(n, /via_ferrata_scale=|highway=via_ferrata/.test(tags) ? 5 : 0); },
  lit(j) {
    const f = j.features && j.features[0]; if (!f || !f.geometry || f.geometry.coordinates.length < 2) throw new Error('vide');
    const c = f.geometry.coordinates, t = new Uint8Array(c.length), ch = new Uint8Array(c.length), m = f.properties.messages || [], h = m[0] || [], iX = h.indexOf('Longitude'), iY = h.indexOf('Latitude'), iW = h.indexOf('WayTags'); let k = 0;
    if (iW >= 0) for (const l of m.slice(1)) { let q = k; while (q < c.length && !(Math.abs(c[q][0] * 1e6 - l[iX]) < 2 && Math.abs(c[q][1] * 1e6 - l[iY]) < 2)) q++; if (q >= c.length) continue; const n = this.tech(l[iW]), che = /highway=(path|track|footway|bridleway|steps)/.test(l[iW]) ? 1 : 0; for (let i = k; i <= q; i++) { t[i] = Math.max(i === k && k ? t[i] : 0, n); ch[i] = che; } k = q; }
    return { c, t: [...t], ch: [...ch] };
  },
  async entre(points, act = 'trail') {
    const q = { lonlats: points.map(p => p[0].toFixed(6) + ',' + p[1].toFixed(6)).join('|'), profile: 'hiking-mountain', alternativeidx: 0, format: 'geojson' };
    if (act === 'alpi') { q['profile:SAC_scale_limit'] = 6; q['profile:SAC_scale_preferred'] = 3; } else if (act === 'rando') q['profile:SAC_scale_limit'] = 4;
    let r; for (let k = 0; ; k++) try { r = await va(ADR.route + '?' + params(q), { ms: 25000 }); break; } catch (e) { if (k > 1 || !/watchdog/.test(e.texte || '')) throw e; await new Promise(ok => setTimeout(ok, 1200 * (k + 1))); } const t = await r.text(); let j; try { j = JSON.parse(t); } catch (e) { throw new Error(t.slice(0, 120)); } return this.lit(j);
  }
};

/* ---------- altitude ---------- */
const Dem = (() => {
  // le niveau 13 n'existe pas partout : on retombe alors sur le niveau 12
  let Z = 13; const cache = new Map(), xy = p => { const n = 2 ** Z, s = Math.sin(p[1] * Math.PI / 180); return [(p[0] + 180) / 360 * n, (.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n]; };
  async function charge(x, y) { const r = await va(ADR.dem.replace('{z}', Z).replace('{x}', x).replace('{y}', y)), b = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), c = document.createElement('canvas'); c.width = b.width; c.height = b.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(b, 0, 0); const d = g.getImageData(0, 0, b.width, b.height).data, o = new Float32Array(b.width * b.height); for (let i = 0; i < o.length; i++) o[i] = d[i * 4] * 256 + d[i * 4 + 1] + d[i * 4 + 2] / 256 - 32768; return { o, w: b.width }; }
  const tuile = (x, y) => { const k = Z + '/' + x + '/' + y; if (!cache.has(k)) { if (cache.size > 40) cache.delete(cache.keys().next().value); const p = charge(x, y); p.catch(() => cache.delete(k)); cache.set(k, p); } return cache.get(k); };
  async function prepare(pts) { const s = new Set(pts.map(p => xy(p).map(Math.floor).join('/'))); const m = new Map(); await Promise.all([...s].map(async k => { const [x, y] = k.split('/').map(Number); m.set(k, await tuile(x, y)); })); return m; }
  function lire(m, p) { const [x, y] = xy(p), X = Math.floor(x), Y = Math.floor(y), t = m.get(X + '/' + Y); if (!t) return null; const w = t.w, a = Calc.borne((x - X) * w - .5, 0, w - 1.001), b = Calc.borne((y - Y) * w - .5, 0, w - 1.001), i = a | 0, j = b | 0, u = a - i, v = b - j, o = t.o; return (o[j * w + i] * (1 - u) + o[j * w + i + 1] * u) * (1 - v) + (o[(j + 1) * w + i] * (1 - u) + o[(j + 1) * w + i + 1] * u) * v; }
  const avec = async (haut, f) => { try { Z = haut; return await f(); } catch (e) { if (e.statut !== 404) throw e; try { Z = haut - 1; return await f(); } finally { Z = 13; } } };
  let file = Promise.resolve(); const suite = f => file = file.catch(() => {}).then(f); const lots = async (pts, f) => { const N = 350, haut = pts.length > 2000 ? 12 : 13, o = []; for (let i = 0; i < pts.length; i += N) { const l = pts.slice(i, i + N); o.push(...await avec(haut, async () => f(await prepare(l), l))); } return o; };
  return {
    altitudes: pts => suite(async () => { const z = await lots(pts, (m, l) => l.map(p => lire(m, p))); if (z.some(v => v == null || v < -500 || v > 9000)) throw new Error('altitude'); return z; }),
    // de combien chaque point dépasse le relief moyen à 2,5 km à la ronde (négatif en fond de vallée) ; relief grossier, une tuile suffit
    saillies: pts => suite(() => avec(10, async () => { const T = pts.map(p => [p, ...[0, 45, 90, 135, 180, 225, 270, 315].map(a => Calc.vers(p, 2500, a))]), m = await prepare(T.flat()); return T.map(l => { const z = l.map(p => lire(m, p)); if (z.some(v => v == null || v < -500 || v > 9000)) throw new Error('altitude'); return z[0] - z.slice(1).reduce((s, v) => s + v, 0) / 8; }); })),
    // inclinaison du terrain (degrés) autour de chaque point, sur 20 m de part et d'autre
    inclinaisons: pts => suite(() => lots(pts, (m, l) => l.map(p => { const q = [0, 90, 180, 270].map(a => lire(m, Calc.vers(p, 20, a)) ?? lire(m, p)), dx = (q[1] - q[3]) / 40, dy = (q[0] - q[2]) / 40; return Math.atan(Math.hypot(dx, dy)) * 180 / Math.PI; })))
  };
})();
async function altitudes(pts, secours) {
  if (pts.length <= 1200 && pts.every((p, i) => i % 20 || paysDe(p) === 'FR')) try {
    const lots = []; for (let i = 0; i < pts.length; i += 150) lots.push(pts.slice(i, i + 150)); const out = [];
    for (let i = 0; i < lots.length; i += 3) out.push(...(await Promise.all(lots.slice(i, i + 3).map(async l => { const j = await (await va(ADR.alti + '?' + params({ lon: l.map(p => p[0].toFixed(6)).join('|'), lat: l.map(p => p[1].toFixed(6)).join('|'), resource: 'ign_rge_alti_wld', delimiter: '|', indent: false, measures: false, zonly: true }))).json(); return j.elevations.map(e => typeof e === 'number' ? e : e.z); }))).flat());
    if (out.length === pts.length && out.every(z => z > -100 && z < 5000)) return { z: out, src: 'IGN RGE ALTI' };
  } catch (e) {}
  try { return { z: await Dem.altitudes(pts), src: 'Mapterhorn' }; } catch (e) {}
  if (secours && secours.every(z => z != null)) return { z: secours, src: 'trace' };
  return null;
}

/* ---------- refuges et points utiles ---------- */
const val = x => x && typeof x === 'object' ? x.valeur ?? '' : x ?? '';
const web = u => { u = String(u || '').trim(); if (/^www\./.test(u)) u = 'https://' + u; try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch (e) { return ''; } };
const Lieux = {
  async refuges(b, complet = false) {
    const j = await (await va(ADR.refuges + '?' + params({ bbox: b.map(v => v.toFixed(4)).join(','), type_points: 'refuge,cabane,gite', format: 'geojson', detail: complet ? 'complet' : 'simple', format_texte: 'texte', nb_points: 200 }))).json();
    return (j.features || []).filter(f => f.geometry && f.geometry.type === 'Point').map(f => { const q = f.properties, c = q.info_comp || {}, id = q.type && +q.type.id; return { id: 'ri' + f.id, p: f.geometry.coordinates.slice(0, 2), nom: q.nom || 'Refuge', genre: id === 10 ? 'refuge' : id === 9 ? 'gite' : 'cabane', alt: q.coord && +q.coord.alt || null, places: +val(q.places) || +val(c.places) || null, etat: val(q.etat), eau: val(c.eau), poele: val(c.poele), couv: val(c.couvertures), prop: val(q.proprio), acces: val(q.acces), rem: val(q.remarque), lien: web(q.lien), src: 'refuges.info' }; });
  },
  osm(e) { const t = e.tags || {}, p = e.lat != null ? [e.lon, e.lat] : e.center ? [e.center.lon, e.center.lat] : null; if (!p) return null; const g = t.tourism === 'alpine_hut' ? 'refuge' : t.tourism === 'wilderness_hut' ? 'cabane' : t.amenity === 'drinking_water' || t.drinking_water === 'yes' ? 'eau' : t.natural === 'spring' ? 'source' : t.amenity === 'shelter' ? 'abri' : t.place ? 'village' : t.shop ? 'magasin' : t.natural === 'peak' ? 'sommet' : /saddle|pass/.test(t.natural + t.mountain_pass) || t.mountain_pass === 'yes' ? 'col' : null; return g && { id: 'osm' + e.type + e.id, p, genre: g, nom: t.name || { eau: 'Eau potable', source: 'Source', abri: 'Abri', magasin: 'Magasin', cabane: 'Cabane', refuge: 'Refuge', col: 'Col', sommet: 'Sommet', village: 'Village' }[g], alt: parseFloat(t.ele) || null, places: +t.capacity || null, hiver: t.winter_room === 'yes' ? (t['capacity:winter_room'] || t['winter_room:capacity'] || 'oui') : t.winter_room === 'no' ? 'non' : '', horaires: t.opening_hours || t['opening_hours:url'] || '', tel: t.phone || t['contact:phone'] || '', site: web(t.website || t['contact:website'] || t.url), resa: web(t['reservation:url'] || t['booking:url'] || t['website:booking']), nonPotable: t.drinking_water === 'no', saison: t.seasonal === 'yes', src: 'OpenStreetMap' }; },
  async lelong(ligne) {
    const L = Calc.longueur(ligne), s = Calc.echantillonne(ligne, Math.max(120, L / 110)).map(q => q.p), l = s.map(p => p[1].toFixed(5) + ',' + p[0].toFixed(5)).join(','), a = r => `(around:${r},${l})`;
    const q = `[out:json][timeout:40];(nwr[tourism~"^(alpine_hut|wilderness_hut)$"]${a(1000)};nwr[amenity=drinking_water]${a(200)};node[natural=spring]${a(120)};nwr[amenity=shelter][shelter_type!=public_transport]${a(250)};node[place~"^(town|village|hamlet)$"]${a(700)};nwr[shop~"^(supermarket|convenience|bakery)$"]${a(400)};node[natural~"^(peak|saddle)$"][name]${a(90)};node[mountain_pass=yes][name]${a(90)};);out center tags;`;
    let j, err; for (const u of ADR.overpass) try { j = await (await va(u, { ms: 45000, method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent(q) })).json(); break; } catch (e) { err = e; } if (!j) throw err;
    return j.elements.map(this.osm).filter(Boolean);
  },
  // villages, refuges et abris où quitter un parcours
  async secours(ligne) { const L = Calc.longueur(ligne), s = Calc.echantillonne(ligne, Math.max(400, L / 60)).map(q => q.p), l = s.map(p => p[1].toFixed(5) + ',' + p[0].toFixed(5)).join(','), q = `[out:json][timeout:40];(node[place~"^(town|village|hamlet)$"][name](around:6000,${l});nwr[tourism=alpine_hut](around:3000,${l}););out center tags 200;`; let j, err; for (const u of ADR.overpass) try { j = await (await va(u, { ms: 45000, method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent(q) })).json(); break; } catch (e) { err = e; } if (!j) throw err; return j.elements.map(this.osm).filter(Boolean); },
  async eaux(b) { const z = `(${b[1]},${b[0]},${b[3]},${b[2]})`, q = `[out:json][timeout:40];(nwr[amenity=drinking_water]${z};node[natural=spring]${z};);out center tags 1500;`; let j, err; for (const u of ADR.overpass) try { j = await (await va(u, { ms: 45000, method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent(q) })).json(); break; } catch (e) { err = e; } if (!j) throw err; return j.elements.map(this.osm).filter(Boolean); },
  // un même refuge présent dans les deux bases n'apparaît qu'une fois, avec les informations réunies
  fusion(ri, osm) { const out = osm.map(o => ({ ...o })), abri = g => /refuge|cabane|gite/.test(g); for (const r of ri) { const o = out.find(q => abri(q.genre) && Calc.dist(q.p, r.p) < 150); if (o) { for (const k in r) if (!['id', 'p', 'nom', 'src'].includes(k) && r[k] && !o[k]) o[k] = r[k]; if (o.nom === 'Refuge' || o.nom === 'Cabane') o.nom = r.nom; o.src = 'refuges.info et OpenStreetMap'; } else out.push(r); } return out; },
  // une recherche générale et une réservée aux sommets et aux cols, que la première oublie parfois
  async cherche(q, centre) {
    const un = async (x, limit) => { const u = params({ q, lang: 'fr', limit, ...(centre ? { lon: centre[0].toFixed(3), lat: centre[1].toFixed(3) } : {}) }) + x, j = await (await va(ADR.lieu + '?' + u, { ms: 9000 })).json(); return j.features.map(f => ({ p: f.geometry.coordinates, nom: f.properties.name || f.properties.street || f.properties.city || '', ou: [f.properties.city, f.properties.county, f.properties.state, f.properties.country].filter((v, i, a) => v && v !== f.properties.name && a.indexOf(v) === i).slice(0, 2).join(', '), genre: f.properties.osm_value })).filter(r => r.nom); };
    const [a, b] = await Promise.all([un('', 7), un('&osm_tag=natural:peak&osm_tag=natural:saddle', 4).catch(() => [])]), plat = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(), mots = plat(q).split(/[^a-z0-9]+/).filter(m => m.length > 2 && !/^(pic|mont|col|des|les|sommet|pointe)$/.test(m)), bon = r => mots.length && mots.every(m => plat(r.nom).includes(m)), o = [];
    for (const r of [...(/^(pic|mont|col|sommet|pointe|aiguille|tuc|puig|punta|monte)\b/.test(plat(q)) ? b.filter(bon) : []), ...a, ...b.filter(bon)]) if (!o.some(x => x.nom === r.nom && Calc.dist(x.p, r.p) < 800)) o.push(r); return o.slice(0, 8);
  }
};

/* ---------- météo ---------- */
const TEMPS = c => c === 0 ? 'Ciel clair' : c <= 2 ? 'Peu nuageux' : c === 3 ? 'Couvert' : c <= 48 ? 'Brouillard' : c <= 57 ? 'Bruine' : c <= 67 ? 'Pluie' : c <= 77 ? 'Neige' : c <= 82 ? 'Averses' : c <= 86 ? 'Averses de neige' : 'Orage';
const ciel = c => c.code == null ? '' : c.code >= 95 && c.or && c.or / c.nor < .4 ? 'Orage possible' : TEMPS(c.code);
// sept jours heure par heure, au point le plus haut
// ciel du moment : même trait que les autres icônes, soleil orangé, eau bleue, nuage gris
const CIEL = (() => { const nu = (y = 0) => `<path class="cn" d="M8 ${16 + y}a4 4 0 0 1 .4-8 5 5 0 0 1 9.600 1.300A3.400 3.400 0 0 1 17.600 ${16 + y}Z" />`, so = '<path class="cs" d="M7 3v1.500M2.700 5l1.100 1.100M1.500 9.500H3M11.300 5l-1.100 1.100M4.600 10.800A3.200 3.200 0 1 1 9.800 7.800"/>', lu = '<path class="cl" d="M9.500 8.200A4.500 4.500 0 0 1 5 2.800 4.500 4.500 0 1 0 7 10.500"/>', g = '<path class="ce" d="M9.500 18.500l-1 2.700M13.500 18.500l-1 2.700M17.500 18.500l-1 2.700"/>', f = '<path class="ce" d="M9 19.500v.1M13 19v.1M17 19.500v.1M11 21.700v.1M15 21.700v.1"/>'; return { soleil: `<path class="cs" d="${TRAIT.soleil}"/>`, lune: `<path class="cl" d="${TRAIT.lune}"/>`, peu: so + nu(), peuN: lu + nu(), nuage: nu(), brume: nu(-1) + '<path class="cn" d="M5 18.500h14M7.500 21.300h9"/>', averse: so + nu() + g, pluie: nu() + g, neige: nu() + f, orage: nu() + '<path class="cs" d="m13 14.500-3 4.500h4l-2.500 4"/>' }; })();
const EMO = (c, nuit) => CIEL[c === 0 ? nuit ? 'lune' : 'soleil' : c <= 2 ? nuit ? 'peuN' : 'peu' : c === 3 ? 'nuage' : c <= 48 ? 'brume' : c <= 57 ? 'averse' : c <= 67 ? 'pluie' : c <= 77 ? 'neige' : c <= 82 ? 'averse' : c <= 86 ? 'neige' : 'orage'], emo = (c, nuit) => `<span class="emo" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round">${EMO(c, nuit)}</svg></span>`;
async function meteo7(p, z) { const f = new Date(); f.setDate(f.getDate() + 7); const x = await Croise.point(p, z, jourISO(), jourISO(f)); return x.heures.map((t, i) => { const c = Croise.heure(x, i); return { jour: t.slice(0, 10), pluie: c.mm == null ? 0 : (c.mm + c.mmMax) / 2, code: c.code, raf: c.raf, res: c.r ?? c.t, neige: c.neigeMax, or: c.or, nor: c.nor, div: c.div, n: c.n }; }); }
async function meteo(l, jour, jours = 1) {
  const f = deISO(jour); f.setDate(f.getDate() + jours);
  const a = await Croise.tous(l, jour, jourISO(f));
  return l.map((x, i) => { const k = Math.min(a[i].heures.length - 1, Math.max(0, Math.round(x.min / 60))), c = Croise.heure(a[i], k); return { ...x, t: c.t, r: c.r, mm: c.mm, mmMax: c.mmMax, neige: c.neigeMax, v: c.v, raf: c.raf, code: c.code, or: c.or, nor: c.nor, iso: c.iso, div: c.div, n: c.n }; });
}
