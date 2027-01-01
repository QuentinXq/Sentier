// Le bulletin d'avalanche en entier : niveau, versants, textes du prévisionniste, neige au sol. Rien n'est résumé ni réécrit.
'use strict';
const Bulletin = (() => {
  const OR = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'], LET = EN ? Object.fromEntries(OR.map(o => [o, o])) : { N: 'N', NE: 'NE', E: 'E', SE: 'SE', S: 'S', SW: 'SW', W: 'O', NW: 'NO' }, PB = { new_snow: 'Fresh snow', wind_slab: 'Wind-drifted snow', persistent_weak_layers: 'Persistent weak layer', wet_snow: 'Wet snow', gliding_snow: 'Gliding snow avalanches', cornices: 'Cornices' };
  const memo = new Map(), plat = s => String(s || '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>|<\/h\d>|<\/li>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&#?\w+;/g, ' ').replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  // format européen CAAML, le même pour tous les pays
  function europe(b, id) {
    const a = b.avalancheActivity || {}, s = b.snowpackStructure || {}, t = (b.tendency || [])[0] || {}, mf = ((b.customData || {}).MeteoFrance || {}).avalancheProneLocation || {}, pbs = (b.avalancheProblems || []).filter((x, i, l) => l.findIndex(y => y.problemType === x.problemType) === i).map(x => ({ t: PB[x.problemType] || '', v: x.aspects || [], bas: (x.elevation || {}).lowerBound || '', haut: (x.elevation || {}).upperBound || '', x: plat(x.comment) })).filter(x => x.t);
    return { nom: ((b.regions || []).find(r => r.regionID === id) || {}).name || '', emis: b.publicationTime || '', jour: ((b.validTime || {}).endTime || '').slice(0, 10), v: mf.aspects || [...new Set(pbs.flatMap(x => x.v))], titre: plat(a.highlights), texte: plat(a.comment), neige: plat(s.comment), j2t: plat([t.highlights, t.comment].filter(Boolean).join('\n')), pbs, lang: b.lang || 'fr' };
  }
  async function eaws(id, j) { const p = (/^(IT-32-(BZ|TN)|IT-\d+|ES-CT-L|ES-(CT|AR)|AT-\d+|DE-BY|[A-Z]{2})/.exec(id) || [id])[0], x = await (await va(`https://static.avalanche.report/eaws_bulletins/${j}/${j}-${p}.json`)).json(), b = (x.bulletins || []).find(b => (b.regions || []).some(r => r.regionID === id)); if (!b) throw new Error('absent'); return europe(b, id); }
  const SRC = { FR: 'Météo-France', CH: 'SLF' };
  async function lit(id) {
    const j = jourISO(), P = id.slice(0, 2); let b = null, src = SRC[P] || 'avalanche.report';
    if (P === 'FR') try { const x = await Croise.prepare('bulletins.json'), m = x.m[id]; if (m && m.jour >= j) b = m; } catch (e) {}
    if (P === 'CH') try { const x = await (await va('https://aws.slf.ch/api/bulletin/caaml/fr/json', { ms: 20000 })).json(), m = (x.bulletins || []).find(b => (b.regions || []).some(r => r.regionID === id)); if (m) b = europe(m, id); } catch (e) {}
    if (!b) { b = await eaws(id, j); if (P === 'FR') src = 'Météo-France, through avalanche.report'; } if (b.jour && b.jour < j) throw new Error('out of date'); return { ...b, id, src, lu: Date.now() };
  }
  // garde une heure ; une panne se retente après une minute
  function vu(id) { const m = memo.get(id); if (m && Date.now() - m.t < (m.v === 'erreur' ? 6e4 : 36e5)) return m.v; if (!navigator.onLine) return m && m.v && typeof m.v === 'object' ? m.v : 'reseau'; const o = { t: Date.now(), v: 'charge' }; memo.set(id, o); o.p = lit(id).then(v => { o.v = v; }, () => { o.v = 'erreur'; }).then(() => { if (ouvert === id) peint(); App.rend(true); }); return o.v; }

  /* ---------- dessin ---------- */
  // rose des versants : en couleur, ceux que le bulletin désigne comme les plus dangereux
  function rose(v, n = 3, t = 104) { const c = 60, R = 44, p = a => [(c + R * Math.sin(a)).toFixed(1), (c - R * Math.cos(a)).toFixed(1)]; return `<svg class="rosev" width="${t}" height="${t}" viewBox="0 0 120 120" role="img" aria-label="Most dangerous slopes: ${v.length === 8 ? 'all' : v.map(x => LET[x]).join(', ') || 'not stated'}">${OR.map((o, i) => { const a = i * Math.PI / 4, [x, y] = p(a - Math.PI / 8), [q, r] = p(a + Math.PI / 8); return `<path d="M${c} ${c}L${x} ${y}A${R} ${R} 0 0 1 ${q} ${r}Z" fill="${v.includes(o) ? Securite.CN[Math.max(2, n)] : 'var(--solid)'}" stroke="light-dark(#8b929c,#717985)" stroke-width="1"/>`; }).join('')}${[['N', 60, 11], ['E', 113, 64], ['S', 60, 118], [LET.W, 7, 64]].map(([l, x, y]) => `<text x="${x}" y="${y}" text-anchor="middle" font-size="12" font-weight="700" fill="currentColor">${l}</text>`).join('')}</svg>`; }
  // le texte du prévisionniste, mot pour mot ; seules ses puces deviennent une vraie liste
  function corps(s) { let o = '', l = []; const vide = () => { if (l.length) o += `<ul>${l.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`; l = []; }; for (const x of plat(s).split('\n')) { const t = x.trim(); if (!t) { vide(); continue; } const p = /^(?:[*•⇒➔]|- )\s*(.+)/.exec(t); if (p) l.push(p[1]); else { vide(); o += `<p>${esc(t)}</p>`; } } vide(); return o; }
  const hz = s => /^\d+$/.test(s) ? met(+s) : { treeline: 'the tree line' }[s] || s, ou = x => x.bas && x.haut ? `between ${hz(x.bas)} and ${hz(x.haut)}` : x.bas ? `above ${hz(x.bas)}` : x.haut ? `below ${hz(x.haut)}` : '', vers = v => v.length === 8 ? 'all slopes' : v.length ? `slopes ${v.map(x => LET[x]).join(', ')}` : '';
  const quand = t => { const d = new Date(t); return isNaN(d) ? '' : dateFr(d, { weekday: 'long', day: 'numeric', month: 'long' }) + ', ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); };
  function solH(b) {
    const s = (b.sol || []).filter(x => x[0] && x[1] != null), fr = (b.fr || []).filter(x => x[2] != null && x[1] >= 0 && x[2] >= 0), mx = Math.max(20, ...fr.map(x => x[2]));
    return `${s.length ? `<h4>Snow depth</h4><div class="mtab"><table><thead><tr><th>Elevation</th><th>North</th><th>South</th></tr></thead><tbody>${s.map(x => `<tr><td>${met(x[0])}</td><td>${nf(x[1])} cm</td><td>${nf(x[2] ?? 0)} cm</td></tr>`).join('')}</tbody></table></div>${b.lim && b.lim[0] > 0 ? `<p class="soft">Continuous snow cover from ${met(b.lim[0])} on north slopes${b.lim[1] > 0 ? ` and ${met(b.lim[1])} on south slopes` : ''}.</p>` : ''}` : ''}${fr.some(x => x[2] > 0) ? `<h4>Fresh snow${b.fa > 0 ? `, at ${met(b.fa)}` : ''}</h4><div class="nfr">${fr.map(([d, a, z]) => `<div><b>${z > 0 ? (a === z ? nf(z) : `${nf(a)} to ${nf(z)}`) : '0'}</b><i style="height:${Math.round(3 + z / mx * 54)}px"${d >= jourISO() ? ' class="av"' : ''}></i><small>${dateFr(deISO(d), { weekday: 'short' })} ${+d.slice(8)}</small></div>`).join('')}</div><p class="soft">Centimetres in 24 hours. Lighter: forecast.</p>` : ''}`;
  }
  let ouvert = '', niv = null, retour = null;
  function rendu(b) {
    if (b === 'charge') return '<p class="soft attend">Reading the bulletin…</p>'; if (typeof b !== 'object') return `<p class="orgt">${b === 'reseau' ? 'No network, and this bulletin was not saved.' : 'The bulletin text could not be read.'}</p>`;
    const n = niv && niv.n || Math.max(0, ...(b.r || [])), [b1, e1, b2, e2] = b.r || [0, 0, 0, 0], evo = Math.max(e1, e2) > Math.max(b1, b2), etr = (b.lang || 'fr') !== (EN ? 'en' : 'fr');
    return `<div class="bula">${n ? `<span class="nivo" style="background:${Securite.CN[n]};color:${n >= 4 ? '#fff' : '#1c1c1e'}">${n}</span>` : ''}<div class="grow"><b>${n ? `Risk: ${Securite.NIV[n]}` : 'Level to be read in the text'}</b><small>${evo ? `${Math.max(b1, b2)} in the morning, ${Math.max(e1, e2)} during the day. ` : ''}${b2 && b1 !== b2 ? `${b2} ${b.alt ? 'above ' + met(b.alt) : 'at altitude'}, ${b1} en dessous. ` : ''}${vers(b.v) ? vers(b.v).replace(/^./, x => x.toUpperCase()) + '.' : ''}</small></div>${b.v.length ? rose(b.v, n) : ''}</div>
      ${b.nat ? `<h4>Natural releases</h4><p>${esc(b.nat)}</p>` : ''}${b.acc ? `<h4>Triggered by a person</h4><p>${esc(b.acc)}</p>` : ''}
      ${(b.pbs || []).length ? `<h4>Today’s problems</h4><div class="bloc">${b.pbs.map(x => `<div class="ligne"><span class="grow"><b>${x.t}</b><small>${esc([vers(x.v), ou(x)].filter(Boolean).join(', '))}</small>${x.x ? `<small>${esc(x.x)}</small>` : ''}</span></div>`).join('')}</div>` : ''}
      ${b.titre || b.texte ? `<h4>Snowpack stability</h4>${b.titre ? `<p><b>${esc(b.titre)}</b></p>` : ''}${corps(b.texte)}` : ''}${b.neige ? `<h4>Snow condition</h4>${corps(b.neige)}` : ''}${solH(b)}
      ${b.j2 || b.j2t ? `<h4>The day after${b.j2 ? `: ${b.j2} out of 5` : ''}</h4>${corps(b.j2t || '')}` : ''}
      <p class="soft">Original text, word for word: ${esc(b.src)}${b.emis ? `, published ${quand(b.emis)}` : ''}.${etr ? ' It is not translated.' : ''}</p>`;
  }
  function peint() { const D = $('#dialogue'), x = D.querySelector('#bulc'); if (!x || D.hidden) return; x.innerHTML = rendu(ouvert && (v => typeof v === 'object' ? v : retour && retour.jour >= jourISO() ? retour : v)(vu(ouvert))); }
  // n : le niveau retenu par Névé, le plus élevé des sources ; garde : la copie rangée avec un tracé, pour lire sans réseau
  function ouvre(id, nom, n, garde) {
    const D = $('#dialogue'); ouvert = id; niv = n ? { n } : null; retour = garde || null; const ferme = () => { D.hidden = true; D.innerHTML = ''; D.onclick = null; ouvert = ''; };
    D.innerHTML = `<div class="card envoi metho"><div class="row entete"><h3 class="grow">${esc(nom)}</h3><button class="rondb" data-f="x" aria-label="Close">✕</button></div><div id="bulc"></div><a class="bt" href="${Securite.officiel(id)}" target="_blank" rel="noopener">Official bulletin</a></div>`; D.hidden = false; peint(); D.querySelector('.card').scrollTop = 0; D.querySelector('[data-f=x]').focus({ preventScroll: true });
    D.onclick = e => { const b = e.target.closest('button'); if (e.target === D || b && b.dataset.f === 'x') ferme(); };
  }
  App.actions.bulletin = b => { const A = Trace.t && Trace.t.ava, m = A && A.o.find(x => x.id === b.dataset.i); ouvre(b.dataset.i, b.dataset.nom, +b.dataset.n, App.onglet === 'carte' && m ? m.bul : null); };
  return { vu, lit, ouvre, rose, europe, rendu, vers, plat };
})();
