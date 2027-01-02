// Deux doigts sur la carte : le zoom marche où qu'ils se posent, et la 3D ne fait plus attendre la carte graphique.
'use strict';
const Doigts = (() => {
  // s'appuie sur l'intérieur de MapLibre 5.24 (fichier livré avec l'appli) ; si une pièce manque, la carte garde son comportement normal
  function pose(map) {
    const H = map.handlers, B = map.getCanvasContainer(); if (!H || !H._getMapTouches || !H.handleEvent || !H._handlers) return;
    // un doigt sur la carte et l'autre sur un bouton, la barre ou le panneau : les deux comptent
    let autres = new Set(), fin = 0; const ici = t => B.contains(t.target);
    H._getMapTouches = l => { l = [...l]; return l.some(ici) ? l.filter(t => ici(t) || autres.has(t.identifier)) : []; };
    const suit = c => { const f = e => H.handleEvent(e), N = ['touchmove', 'touchend', 'touchcancel'], arret = e => { if ([...e.touches].some(t => t.target === c)) return; fin = Date.now(); for (const t of e.changedTouches) autres.delete(t.identifier); for (const n of N) { c.removeEventListener(n, f); c.removeEventListener(n, arret); } }; c.addEventListener('touchmove', f, { passive: false }); for (const n of N.slice(1)) { c.addEventListener(n, f); c.addEventListener(n, arret); } };
    document.addEventListener('touchstart', e => {
      const l = [...e.touches];
      // premier doigt : si un ancien geste n'a jamais fini (élément retiré sous le doigt, alerte du téléphone), on l'oublie, sinon plus aucun pincement ne partirait
      if (l.length === 1) { autres.clear(); for (const { handler: h } of H._handlers) if (h._firstTwoTouches) h.reset(); return; }
      if (l.length !== 2 || l.filter(ici).length !== 1) return; const t = l.find(t => !ici(t)); if (t.target.closest('#dialogue,#sr')) return;
      autres.add(t.identifier); suit(t.target); document.dispatchEvent(new Event('pince')); if (!ici(e.changedTouches[0])) H.handleEvent(e);
    }, { capture: true, passive: true });
    // un bouton touché pendant un pincement ne se déclenche pas
    document.addEventListener('click', e => { if (autres.size || Date.now() - fin < 350) { e.stopPropagation(); e.preventDefault(); } }, true);
    // en 3D, MapLibre calculait le lieu sous chaque doigt à chaque mouvement, en bloquant sur la carte graphique ; personne ne s'en sert ici
    const M = H._handlers.map(h => h.handler).find(h => h.touchmove && /new \w+\(\w+\.type/.test(h.touchmove + '') && !h._firstTwoTouches); if (M) M.touchmove = e => { if (!map.listens('touchmove')) return; const r = B.getBoundingClientRect(), l = [...e.touches]; map.fire('touchmove', { originalEvent: e, point: new maplibregl.Point(l.reduce((a, t) => a + t.clientX - r.left, 0) / l.length, l.reduce((a, t) => a + t.clientY - r.top, 0) / l.length) }); };
  }
  // un repère caché par une montagne : vérifié à l'arrêt, pas à chaque degré de boussole ni à chaque image
  const P = maplibregl.Marker.prototype, opac = P._updateOpacity; if (opac) { P._updateOpacity = function (fini) { const m = this._map; if (vole) return; if (m && m.terrain && !fini) { if (m.isMoving()) return; const k = Math.round(this._pos.x) + '|' + Math.round(this._pos.y) + '|' + Math.floor(Date.now() / 2000); if (k === this._kOp) return; this._kOp = k; } return opac.call(this, fini); }; }
  // en 3D, deux points par pixel au lieu de trois : plus de deux fois moins à dessiner, différence à peine visible
  const finesse = (map, on) => { const r = on ? Math.min(2, devicePixelRatio) : devicePixelRatio; if (map.getPixelRatio() !== r) map.setPixelRatio(r); };
  const relief = map => { const T = map.terrain; if (!T || T.juste || !T.depthAtPoint) return; const o = T.depthAtPoint; T.juste = true; T.depthAtPoint = function (p) { const k = map.getPixelRatio() / devicePixelRatio; return o.call(this, { x: p.x * k, y: p.y * k }); }; };
  // pendant un survol, les repères sont cachés : les replacer et vérifier s'ils sont derrière une montagne bloquait la carte graphique à chaque image
  let vole = false; const upd = P._update; if (upd) P._update = function (e) { return vole ? undefined : upd.call(this, e); };
  /* ---------- relief léger pour une caméra qui avance ---------- */
  // MapLibre garde chaque morceau de relief déjà peint, mais dans 30 cases seulement, et une case par morceau pour chaque groupe de couches coupé par des noms.
  // Au-delà, tout est repeint à chaque image. En vol : toutes les couches peintes passent sous les noms (un seul groupe), moins de morceaux au loin, un maillage et des cases plus légers.
  const DRAPE = new Set(['background', 'fill', 'line', 'raster', 'hillshade', 'color-relief']); let ordre = null, caches = [];
  const range = map => { if (!ordre) return; for (let i = ordre.length - 2; i >= 0; i--) { const l = map.style._order, a = l.indexOf(ordre[i]); if (a >= 0 && l[a + 1] !== ordre[i + 1] && map.getLayer(ordre[i + 1])) map.moveLayer(ordre[i], ordre[i + 1]); } ordre = null; for (const [id, v] of caches) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', v); caches = []; };
  const groupe = (map, inutiles) => { range(map); ordre = [...map.style._order]; for (const id of inutiles) if (map.getLayer(id)) { const v = map.getLayoutProperty(id, 'visibility') || 'visible'; if (v !== 'none') { caches.push([id, v]); map.setLayoutProperty(id, 'visibility', 'none'); } } const vue = id => map.getLayoutProperty(id, 'visibility') !== 'none', nom = ordre.find(id => vue(id) && !DRAPE.has(map.getLayer(id).type)); if (nom) for (const id of ordre.slice(ordre.indexOf(nom) + 1)) if (vue(id) && DRAPE.has(map.getLayer(id).type)) map.moveLayer(id, nom); };
  function vol(map, on, inutiles = []) {
    vole = on; if (!on) { range(map); try { map.setSourceTileLodParams(9.314, 3); } catch (e) {} map.setPixelRatio(devicePixelRatio); return; }
    map.setPixelRatio(Math.min(1.75, devicePixelRatio)); groupe(map, inutiles); try { map.setSourceTileLodParams(12, 1.6); } catch (e) {}
    try { const T = map.terrain, p = map.painter, K = p.renderToTexture && p.renderToTexture.constructor; if (T && T.meshSize === 128) { T.meshSize = 64; T._meshCache = {}; } if (T && K && T.qualityFactor === 2) { T.qualityFactor = 1.5; p.renderToTexture.destruct(); p.renderToTexture = new K(p, T); T.tileManager.freeRtt(); } } catch (e) {}
  }
  return { pose, finesse, relief, vol };
})();
