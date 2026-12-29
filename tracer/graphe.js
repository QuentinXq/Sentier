// Le graphe d'altitude, le même partout : échelle graduée, couleurs, et le doigt qui montre l'endroit sur la carte.
'use strict';
const Graphe = (() => {
  const W = 340, G = 36, HAUT = 16, BAS = 18, X = (d, D) => G + d / D * (W - G - 4);
  // graduations rondes, entre trois et cinq lignes
  function echelle(lo, hi) { let e = Math.max(hi - lo, 40), m = (hi + lo) / 2; if (hi - lo < 40) { lo = m - 20; hi = m + 20; } const p = [10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000].find(v => e / v <= 4.2) || 2000; return { p, a: Math.floor(lo / p) * p, b: Math.ceil(hi / p) * p }; }
  // q : [{d, z}] ; coul(i, j) : couleur du morceau ; plus(X, Y, H) : dessins ajoutés
  function svg({ id, q, H = 156, evite = [], coul, trait = 'currentColor', plus, L = W }) {
    const X = (d, D) => G + d / D * (L - G - 4);
    const d0 = q[0].d, D = q.at(-1).d - d0 || 1, z = q.map(x => x.z), lo = z.reduce((a, b) => Math.min(a, b)), hi = z.reduce((a, b) => Math.max(a, b)), E = echelle(lo, hi), B = H - BAS, x = d => X(d - d0, D), y = v => HAUT + (E.b - v) / (E.b - E.a) * (B - HAUT), f = v => v.toFixed(1), n = Math.max(1, Math.floor(q.length / 180)), I = q.map((_, i) => i).filter(i => i % n === 0 || i === q.length - 1); let s = '', g = '', l = '', a = '';
    let deb = 0; for (let k = 1; k < I.length; k++) { const c = coul(I[k - 1], I[k]); if (k < I.length - 1 && coul(I[k], I[k + 1]) === c) continue; s += `<path d="M${f(x(q[I[deb]].d))} ${B}${I.slice(deb, k + 1).map(i => `L${f(x(q[i].d))} ${f(y(q[i].z))}`).join('')}V${B}Z" fill="${c}"/>`; deb = k; }
    I.forEach((i, k) => l += (k ? 'L' : 'M') + f(x(q[i].d)) + ' ' + f(y(q[i].z)));
    for (let v = E.a; v <= E.b; v += E.p) g += `<path d="M${G} ${f(y(v))}H${L - 4}" stroke="currentColor" stroke-opacity="${v === E.a ? .45 : .2}" stroke-width=".8"/><text x="${G - 4}" y="${f(y(v) + 3.8)}" text-anchor="end">${nf(v)}</text>`;
    const p = [.1, .2, .5, 1, 2, 5, 10, 20, 50, 100, 200].find(v => D / 1000 / v <= 6) || 500; for (let k = 0, v; (v = k * p) < D / 1000 * .97; k++) a += `<path d="M${f(X(v * 1000, D))} ${B}v3" stroke="currentColor" stroke-opacity=".5"/><text x="${f(X(v * 1000, D))}" y="${H - 4}" text-anchor="middle">${k ? nf(v, p < 1 ? 1 : 0) : '0'}</text>`;
    const im = z.indexOf(hi), xm = x(q[im].d), ym = y(hi), ev = evite.map(x), libre = [0, -34, 34, -46, 46, -60, 60].map(k => Calc.borne(xm + k, G + 22, L - 26)).find(t => ev.every(e => Math.abs(e - t) > 29)), tx = libre ?? Calc.borne(xm, G + 22, L - 26);
    return `<svg class="profil" id="${id}" viewBox="0 0 ${L} ${H}" role="img" aria-label="Profil d’altitude, de ${Math.round(lo)} à ${Math.round(hi)} mètres"><g class="fond">${s}</g>${g}<path d="${l}" fill="none" stroke="${trait}" stroke-width="1.8" stroke-linejoin="round"/>${plus ? plus(x, y, H, B) : ''}<circle cx="${f(xm)}" cy="${f(ym)}" r="2.6" fill="${trait}"/><text class="som" x="${f(tx)}" y="${f(Math.max(10, ym - 5))}" text-anchor="middle">${met(hi)}</text>${a}<text x="1" y="${H - 4}">km</text><g class="gcur" visibility="hidden"><path stroke="currentColor" stroke-width="1.6"/><circle r="5.500" fill="#1c1c1e" stroke="#fff" stroke-width="2.200"/></g></svg>`;
  }
  // garde l'endroit montré dans la partie visible de la carte, au-dessus du panneau
  let tV = 0, tS; function suis(p) { clearTimeout(tS); if (document.body.classList.contains('page')) return; if (Date.now() - tV < 220) { tS = setTimeout(suis, 230, p); return; } const m = Carte.map, q = m.project(p), R = m.getContainer().getBoundingClientRect(), F = $('#feuille'), r = F && !F.hidden ? F.getBoundingClientRect() : null, tel = innerWidth < 820, G = SITE && $('#large'), b = tel && r ? r.top - R.top : G && !G.hidden ? G.getBoundingClientRect().top - R.top : R.height, g = !tel && r && r.left < 60 ? r.right - R.left : 0; if (q.x > g + 30 && q.x < R.width - 60 && q.y > 100 && q.y < b - 24) return; tV = Date.now(); const cx = (g + R.width) / 2, cy = (90 + Math.max(150, b)) / 2; m.easeTo({ center: p, offset: [cx - R.width / 2, cy - R.height / 2], duration: 200 }); }
  let tC; function lie({ id, q, lis, texte, repos, place }) {
    const s = document.getElementById(id); if (!s) return; const L = lis && document.getElementById(lis), d0 = q[0].d, D = q.at(-1).d - d0 || 1, z = q.map(x => x.z), E = echelle(z.reduce((a, b) => Math.min(a, b)), z.reduce((a, b) => Math.max(a, b))), H = s.viewBox.baseVal.height, W = s.viewBox.baseVal.width, X = (d, D) => G + d / D * (W - G - 4), B = H - BAS, c = s.querySelector('.gcur');
    const fin = () => { clearTimeout(tS); Carte.pose('curseur'); c.setAttribute('visibility', 'hidden'); if (place) place(null); if (L && repos != null) L.textContent = repos; };
    const f = e => { clearTimeout(tC); const b = s.getBoundingClientRect(), d = d0 + Calc.borne(((e.clientX - b.left) / b.width * W - G) / (W - G - 4), 0, 1) * D; let u = 0, v = q.length - 1; while (u < v) { const m = u + v >> 1; q[m].d < d ? u = m + 1 : v = m; } if (u && d - q[u - 1].d < q[u].d - d) u--; const x = q[u], xx = X(x.d - d0, D), yy = HAUT + (E.b - x.z) / (E.b - E.a) * (B - HAUT); c.setAttribute('visibility', 'visible'); c.firstChild.setAttribute('d', `M${xx} ${HAUT - 4}V${B}`); c.lastChild.setAttribute('cx', xx); c.lastChild.setAttribute('cy', yy); Carte.pose('curseur', [Carte.pt(x.p)]); suis(x.p); if (place) place(x.p); if (L) L.innerHTML = texte(x, u); };
    s.onpointerdown = e => { try { s.setPointerCapture(e.pointerId); } catch (x) {} f(e); }; s.onpointermove = e => { if (e.pointerType === 'mouse' || e.buttons) f(e); };
    // au doigt, le repère reste quelques secondes après avoir levé la main
    s.onpointerleave = e => { clearTimeout(tC); if (e.pointerType === 'mouse') fin(); else tC = setTimeout(() => s.isConnected ? fin() : Carte.pose('curseur'), 5000); };
  }
  // pente locale en %, lissée sur une centaine de mètres
  const pente = (q, i) => { let a = i, b = i; while (a > 0 && q[i].d - q[a].d < 60) a--; while (b < q.length - 1 && q[b].d - q[i].d < 60) b++; return q[b].d > q[a].d ? (q[b].z - q[a].z) / (q[b].d - q[a].d) * 100 : 0; };
  const PENTES = `<p class="leg serree">${[['5 %', .02], ['10 %', .07], ['15 %', .12], ['25 %', .2], ['35 %', .3], ['+', .4]].map(([t, g]) => `<span><i style="background:${couleurPente(g)}"></i>${t}</span>`).join('')}</p>`;
  return { svg, lie, pente, PENTES, X, W };
})();
