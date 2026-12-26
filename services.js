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
    const r = await va(ADR.route + '?' + params(q), { ms: 25000 }), t = await r.text(); let j; try { j = JSON.parse(t); } catch (e) { throw new Error(t.slice(0, 120)); } return this.lit(j);
  }
};

/* ---------- altitude ---------- */
const Dem = (() => {
  // le niveau 13 n'existe pas partout : on retombe alors sur le niveau 12
  let Z = 13; const cache = new Map(), xy = p => { const n = 2 ** Z, s = Math.sin(p[1] * Math.PI / 180); return [(p[0] + 180) / 360 * n, (.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n]; };
  async function charge(x, y) { const r = await va(ADR.dem.replace('{z}', Z).replace('{x}', x).replace('{y}', y)), b = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), c = document.createElement('canvas'); c.width = b.width; c.height = b.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(b, 0, 0); const d = g.getImageData(0, 0, b.width, b.height).data, o = new Float32Array(b.width * b.height); for (let i = 0; i < o.length; i++) o[i] = d[i * 4] * 256 + d[i * 4 + 1] + d[i * 4 + 2] / 256 - 32768; return { o, w: b.width }; }
  const tuile = (x, y) => { const k = Z + '/' + x + '/' + y; if (!cache.has(k)) { if (cache.size > 60) cache.delete(cache.keys().next().value); const p = charge(x, y); p.catch(() => cache.delete(k)); cache.set(k, p); } return cache.get(k); };
  async function prepare(pts) { const s = new Set(pts.map(p => xy(p).map(Math.floor).join('/'))); const m = new Map(); await Promise.all([...s].map(async k => { const [x, y] = k.split('/').map(Number); m.set(k, await tuile(x, y)); })); return m; }
  function lire(m, p) { const [x, y] = xy(p), X = Math.floor(x), Y = Math.floor(y), t = m.get(X + '/' + Y); if (!t) return null; const w = t.w, a = Calc.borne((x - X) * w - .5, 0, w - 1.001), b = Calc.borne((y - Y) * w - .5, 0, w - 1.001), i = a | 0, j = b | 0, u = a - i, v = b - j, o = t.o; return (o[j * w + i] * (1 - u) + o[j * w + i + 1] * u) * (1 - v) + (o[(j + 1) * w + i] * (1 - u) + o[(j + 1) * w + i + 1] * u) * v; }
  const avec = async (niveau, f) => { try { Z = 13; return await f(); } catch (e) { if (e.statut !== 404) throw e; try { Z = 12; return await f(); } finally { Z = 13; } } };
  let file = Promise.resolve(); const suite = f => file = file.catch(() => {}).then(() => avec(0, f));
  return {
    altitudes: pts => suite(async () => { const m = await prepare(pts), z = pts.map(p => lire(m, p)); if (z.some(v => v == null || v < -500 || v > 9000)) throw new Error('altitude'); return z; }),
    // inclinaison du terrain (degrés) autour de chaque point, sur 20 m de part et d'autre
    inclinaisons: pts => suite(async () => { const m = await prepare(pts); return pts.map(p => { const q = [0, 90, 180, 270].map(a => lire(m, Calc.vers(p, 20, a)) ?? lire(m, p)), dx = (q[1] - q[3]) / 40, dy = (q[0] - q[2]) / 40; return Math.atan(Math.hypot(dx, dy)) * 180 / Math.PI; }); })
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
// sept jours heure par heure, au point le plus haut
const EMO = (c, nuit) => c === 0 ? (nuit ? '🌙' : '☀️') : c === 1 ? (nuit ? '🌙' : '🌤️') : c === 2 ? (nuit ? '☁️' : '⛅') : c === 3 ? '☁️' : c <= 48 ? '🌫️' : c <= 57 ? '🌦️' : c <= 67 ? '🌧️' : c <= 77 ? '🌨️' : c <= 82 ? '🌦️' : c <= 86 ? '🌨️' : '⛈️', emo = (c, nuit) => `<span class="emo" aria-hidden="true">${EMO(c, nuit)}</span>`;
async function meteo7(p, z) { const j = await (await va(ADR.meteo + '?' + params({ latitude: p[1].toFixed(4), longitude: p[0].toFixed(4), elevation: Math.round(z), hourly: 'precipitation,weather_code,wind_gusts_10m,apparent_temperature,snowfall', forecast_days: 8, timezone: 'auto' }))).json(), h = j.hourly; return h.time.map((t, i) => ({ jour: t.slice(0, 10), pluie: h.precipitation[i], code: h.weather_code[i], raf: h.wind_gusts_10m[i], res: h.apparent_temperature[i], neige: h.snowfall[i] })); }
async function meteo(l, jour, jours = 1) {
  const f = deISO(jour); f.setDate(f.getDate() + jours);
  const q = { latitude: l.map(x => x.p[1].toFixed(4)).join(','), longitude: l.map(x => x.p[0].toFixed(4)).join(','), hourly: 'temperature_2m,apparent_temperature,precipitation_probability,precipitation,snowfall,wind_speed_10m,wind_gusts_10m,weather_code,freezing_level_height', timezone: 'auto', start_date: jour, end_date: jourISO(f) };
  if (l.every(x => x.z != null)) q.elevation = l.map(x => Math.round(x.z)).join(',');
  const j = await (await va(ADR.meteo + '?' + params(q))).json(), a = Array.isArray(j) ? j : [j];
  return l.map((x, i) => { const h = a[i].hourly, k = Math.min(h.time.length - 1, Math.max(0, Math.round(x.min / 60))); const g = n => h[n] && h[n][k]; return { ...x, t: g('temperature_2m'), r: g('apparent_temperature'), pp: g('precipitation_probability'), mm: g('precipitation'), neige: g('snowfall'), v: g('wind_speed_10m'), raf: g('wind_gusts_10m'), code: g('weather_code'), iso: g('freezing_level_height') }; });
}
