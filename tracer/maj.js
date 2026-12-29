// Mises à jour : l'appli compare sa version à celle en ligne, prépare la nouvelle en arrière-plan, puis propose un bouton.
'use strict';
const Maj = (() => {
  let ici = null, prete = null, occupe = false, recharge = false; const S = 'serviceWorker' in navigator && /^https?:$/.test(location.protocol) ? navigator.serviceWorker : null;
  const lit = async u => { const r = await fetch(u, { cache: 'no-store' }); if (!r.ok) throw new Error(r.status); return r.json(); };
  const installe = v => S.register('sw.js?v=' + v, { updateViaCache: 'none' });
  const attend = reg => new Promise((ok, ko) => { if (reg.waiting) return ok(reg.waiting); const w = reg.installing; if (!w) return ko(new Error('rien')); w.addEventListener('statechange', () => { if (w.state === 'installed') ok(w); else if (w.state === 'redundant') ko(new Error('annulé')); }); });
  async function verifie() {
    if (!S || !ici || occupe || !navigator.onLine || document.visibilityState !== 'visible') return; occupe = true;
    try { const loin = await lit('version.json?n=' + Date.now()); if (loin.version !== ici.version && (!prete || prete.v !== loin.version)) { const reg = await installe(loin.version), w = await attend(reg); prete = { v: loin.version, w, note: loin.note || '' }; } } catch (e) {} occupe = false; montre();
  }
  function montre() { const b = $('#maj'), voir = !!prete && !Sortie.active; b.hidden = !voir; if (voir) $('#majt').textContent = prete.note || 'Une nouvelle version est prête.'; }
  async function applique() {
    if (!prete) return; const t = Trace.t; if (t && t.segs.length && !t.garde) { const r = await demande('Enregistrer ton tracé avant ?', 'La mise à jour relance l’appli.', [['oui', 'Enregistrer et mettre à jour', 'go'], ['non', 'Mettre à jour sans enregistrer']]); if (!r) return; if (r === 'oui') await Trace.sauve(true); }
    $('#majb').disabled = true; $('#majb').textContent = 'Mise à jour…'; recharge = true; prete.w.postMessage('active'); setTimeout(() => location.reload(), 4000);
  }
  async function demarre() {
    if (!S) return; S.addEventListener('controllerchange', () => { if (recharge) { recharge = false; location.reload(); } });
    try { ici = await lit('version.json'); if (!S.controller) await installe(ici.version); } catch (e) { return; }
    setTimeout(verifie, 2500); setInterval(verifie, 30000); document.addEventListener('visibilitychange', () => setTimeout(verifie, 800));
  }
  App.actions.maj = applique; return { demarre, montre, verifie, get version() { return ici && ici.version; } };
})();
