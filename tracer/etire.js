// Dessin d'un tracé : attraper le trait, le tirer, et un nouveau point naît sous le doigt. Le chemin passe ensuite par lui.
'use strict';
Carte.pret.then(() => {
  const M = Carte.map, C = M.getCanvas(), NS = 'http://www.w3.org/2000/svg'; let g = null, tC = 0;
  // le trait le plus proche du doigt, en pixels : quel tronçon, à quelle distance de son début
  function pres(x, y, max) {
    const t = Trace.t; if (!t || !t.segs.length) return null; const b = M.getBounds(), dx = (b.getEast() - b.getWest()) * .15, dy = (b.getNorth() - b.getSouth()) * .15, O = b.getWest() - dx, E = b.getEast() + dx, S = b.getSouth() - dy, N = b.getNorth() + dy; let m = null, dm = max;
    t.segs.forEach((s, k) => { let av = null, d = 0; const c = s.c; for (let i = 1; i < c.length; i++) { const a = c[i - 1], z = c[i], l = Calc.dist(a, z); if (Math.max(a[0], z[0]) >= O && Math.min(a[0], z[0]) <= E && Math.max(a[1], z[1]) >= S && Math.min(a[1], z[1]) <= N) { const p = av || M.project(a.slice(0, 2)), q = M.project(z.slice(0, 2)), ux = q.x - p.x, uy = q.y - p.y, n = ux * ux + uy * uy, u = n ? Calc.borne(((x - p.x) * ux + (y - p.y) * uy) / n, 0, 1) : 0, e = Math.hypot(x - p.x - u * ux, y - p.y - u * uy); if (e < dm) { dm = e; m = { k, d: d + u * l }; } av = q; } else av = null; d += l; } }); return m;
  }
  function debut(e, x, y, max) { if (g) return fin(false); if (!Trace.edition || Zones.mode || Cieux.mode || e.originalEvent.target !== C) return; const r = pres(x, y, max); if (!r) return; e.preventDefault(); const s = Trace.t.segs[r.k]; g = { ...r, x0: x, y0: y, t: Trace.t, s, a: s.c[0].slice(0, 2), b: s.c.at(-1).slice(0, 2) }; }
  function bouge(x, y) {
    if (!g) return; g.x = x; g.y = y; if (!g.el) { if (Math.hypot(x - g.x0, y - g.y0) < 7) return; g.el = document.createElementNS(NS, 'svg'); g.el.setAttribute('class', 'etire'); g.el.innerHTML = '<polyline class="f"/><polyline/><circle r="15"/>'; M.getContainer().append(g.el); Effort.vibre('leger'); C.style.cursor = 'grabbing'; }
    const a = M.project(g.a), b = M.project(g.b), p = `${a.x},${a.y} ${x},${y} ${b.x},${b.y}`; g.el.querySelectorAll('polyline').forEach(l => l.setAttribute('points', p)); const c = g.el.querySelector('circle'); c.setAttribute('cx', x); c.setAttribute('cy', y);
  }
  // lâché hors de la carte, ou un deuxième doigt posé : rien ne change
  function fin(ok, cx, cy) { const h = g; g = null; C.style.cursor = ''; if (!h || !h.el) return; h.el.remove(); const sur = cx == null || document.elementFromPoint(cx, cy); if (!ok || Trace.t !== h.t || Trace.t.segs[h.k] !== h.s || sur && sur !== true && !M.getContainer().contains(sur)) return; const q = M.unproject([h.x, h.y]); Trace.insere(h.k, [+q.lng.toFixed(6), +q.lat.toFixed(6)], h.d, [h.x0, h.y0]); tC = Date.now(); Effort.vibre('leger'); }
  const rel = e => { const r = C.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  M.on('touchstart', e => { if (e.originalEvent.touches.length > 1) return fin(false); debut(e, e.point.x, e.point.y, 20); });
  C.addEventListener('touchmove', e => { if (!g) return; if (e.touches.length > 1) return fin(false); e.preventDefault(); bouge(...rel(e.touches[0])); }, { passive: false });
  C.addEventListener('touchend', e => { const t = e.changedTouches[0]; if (g && g.el && e.cancelable) e.preventDefault(); fin(true, t.clientX, t.clientY); }, { passive: false }); C.addEventListener('touchcancel', () => fin(false));
  M.on('mousedown', e => { if (e.originalEvent.button === 0) debut(e, e.point.x, e.point.y, 9); });
  addEventListener('mousemove', e => { if (g) return bouge(...rel(e)); if (!Trace.edition || e.target !== C || e.buttons) return; C.style.cursor = pres(...rel(e), 9) ? 'grab' : ''; }); addEventListener('mouseup', e => fin(true, e.clientX, e.clientY)); addEventListener('keydown', e => { if (e.key === 'Escape') fin(false); });
  // le clic qui suit un lâcher ne doit pas ajouter un point au bout
  C.addEventListener('click', e => { if (Date.now() - tC < 350) { e.stopImmediatePropagation(); tC = 0; } }, true);
});
