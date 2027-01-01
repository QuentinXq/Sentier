// Le site de tracés, sur ordinateur : envoi au téléphone par QR code, grand profil sous la carte, clavier et fichiers glissés.
// Chargé seulement par le site, jamais par l'appli.
'use strict';
const Site = (() => {
  const LIEN = 'https://neve-app.fr/o/', EN = document.documentElement.lang === 'en';
  /* ---------- envoi au téléphone ---------- */
  // un QR code doit rester lisible d'un téléphone tenu devant l'écran : on simplifie un peu, jamais au-delà de 12 m
  async function pourQR(T) { for (const [m, t] of [[650, 6], [1300, 9]]) { const r = await Partage.lien(T, m, t); if (r.lg <= m && r.tol <= 12) return r; } return null; }
  function dessineQR(u) { const q = qrcode(0, 'L'); q.addData(u, 'Byte'); q.make(); const n = q.getModuleCount(); let d = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x + 4} ${y + 4}h1v1h-1z`; return `<svg viewBox="0 0 ${n + 8} ${n + 8}" role="img" aria-label="QR code du tracé" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${n + 8}v${n + 8}H0z"/><path fill="#000" d="${d}"/></svg>`; }
  async function telephone() {
    const T = Trace.t; if (!T || !T.segs.length || !T.prof) return dit('Dessine d’abord un tracé.'); const r = await pourQR(T), D = $('#dialogue');
    D.innerHTML = `<div class="card envoi"><div class="row entete"><h3 class="grow">Envoyer au téléphone</h3><button class="rondb" data-f="x" aria-label="Fermer">✕</button></div>${r ? `<div class="qr">${dessineQR(r.u)}</div><ol><li>Ouvre l’appareil photo du téléphone et vise ce code.</li><li>Touche le lien, puis « Ouvrir dans Névé ».</li></ol><p class="soft">${r.tol > 2 ? `Le tracé est simplifié à ${Math.round(r.tol)} m près pour tenir dans le code. ` : ''}Il est écrit dans le code lui-même, aucun serveur ne le garde.</p>` : '<p>Ce tracé est trop long pour un QR code. Télécharge le GPX, envoie-le sur ton téléphone par AirDrop ou par mail, puis ouvre-le avec Névé.</p>'}<div class="pile"><button data-f="gpx" class="${r ? '' : 'go'}">Télécharger le GPX</button><button data-f="lien">Copier le lien</button></div></div>`;
    D.hidden = false; const ferme = () => { D.hidden = true; D.innerHTML = ''; }; D.querySelector('[data-f=x]').focus();
    D.onclick = async e => { const b = e.target.closest('button'); if (e.target === D || b && b.dataset.f === 'x') return ferme(); if (!b) return; if (b.dataset.f === 'gpx') { ferme(); return App.actions.gpx(); } const { u, tol } = await Partage.lien(T); try { await navigator.clipboard.writeText(u); dit(tol > 12 ? `Lien copié, simplifié à ${Math.round(tol)} m près. Pour le tracé exact, envoie le GPX.` : 'Lien copié.', 6000); } catch (x) { dit('Le navigateur a refusé la copie.'); } };
  }
  /* ---------- profil large, sous la carte ---------- */
  let der = ''; function profil() {
    const T = Trace.t, B = $('#large'), q = T && T.prof && T.prof.pts, voir = !!q && q.length > 2 && innerWidth >= 1000 && !document.body.classList.contains('page'); B.hidden = !voir; document.body.classList.toggle('large', voir); if (!voir) { der = ''; return; }
    const L = Math.round(B.clientWidth - 28), cle = [L, q.length, q.at(-1).d, T.prof.dp, T.nuits.join(), document.documentElement.dataset.theme, (document.querySelector('.graf [aria-pressed=true]') || { dataset: {} }).dataset.v].join('|'); if (cle === der) return; der = cle;
    B.innerHTML = `<p id="lplu">${Trace.REPOS}</p>${Trace.svgProfil({ id: 'lprofil', L, h: 150 })}`; Trace.lieProfil(null, null, 'lprofil', 'lplu');
  }
  /* ---------- pied de la page Tracés ---------- */
  const pied = () => `<hr><h3>Tes données</h3><p class="soft">Tes tracés sont rangés dans ce navigateur, sur cet ordinateur. Effacer les données du site les supprime : garde une copie. Une copie faite ici s’ouvre aussi dans l’appli, et l’inverse.</p><div class="opt"><button data-a="exporteTout">Sauver une copie</button><button data-a="importeTout">Reprendre une copie</button></div><p class="soft"><a href="${EN ? '../' : 'en/'}" id="autrel">${EN ? 'Français' : 'English'}</a> · <a href="${EN ? '../../sources/en/' : '../sources/'}" target="_blank" rel="noopener">Sources et méthode</a> · <button class="lienb" data-a="siteInfos">À propos</button></p>`;
  const infos = () => demande('Névé sur ordinateur', 'Dessine ici, puis envoie le tracé à ton téléphone. Le temps affiché suit un rythme moyen : l’appli le recalcule avec le tien.\n\nPas de compte, pas de publicité, pas de mesure d’audience. Les fonds de carte, l’altitude, les sentiers et la recherche viennent de services publics ou libres, qui reçoivent la zone que tu regardes.\n\nCarte : OpenFreeMap, OpenMapTiles, contributeurs OpenStreetMap. Relief : Mapterhorn. Cartes nationales : IGN, swisstopo et leurs homologues. Itinéraires : BRouter.', [], 'Fermer');
  /* ---------- clavier et fichiers ---------- */
  function clavier(e) {
    const D = $('#dialogue'); if (e.key === 'Escape') { if (!D.hidden) { (D.querySelector('[data-f=x],[data-v=""]') || D).click(); return; } const x = $('#feuille #x,#feuille [data-a=versCarte]'); if (x) x.click(); return; }
    if (!D.hidden || e.target.closest && e.target.closest('input,select,textarea')) return; const c = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (c && k === 'z' && Trace.edition) { e.preventDefault(); App.actions.defait(); } else if (!c && !e.altKey && k === 'n' && !Trace.t) { e.preventDefault(); App.actions.nouveau(); }
  }
  function depose() {
    let n = 0; const V = $('#depot'), fic = e => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
    addEventListener('dragenter', e => { if (fic(e)) { n++; V.hidden = false; } }); addEventListener('dragleave', e => { if (fic(e) && --n <= 0) { n = 0; V.hidden = true; } }); addEventListener('dragover', e => { if (fic(e)) e.preventDefault(); });
    addEventListener('drop', async e => { if (!fic(e)) return; e.preventDefault(); n = 0; V.hidden = true; const f = e.dataTransfer.files[0]; if (!f) return; if (!/\.gpx$/i.test(f.name)) return dit('Dépose un fichier GPX.'); if (f.size > 3e7) return dit('Ce fichier est trop gros.'); const t = Trace.t; if (t && t.segs.length && !t.garde) await Trace.sauve(true); await Trace.importe({ nom: f.name, texte: await f.text() }); });
  }
  function demarre() {
    if (!Regl.pret || Regl.accueil !== 'carte') { Regl.pret = true; Regl.accueil = 'carte'; Regl.sauve(); }
    document.body.insertAdjacentHTML('beforeend', '<div id="large" class="card" hidden></div><div id="depot" hidden><b>Dépose ton GPX ici</b></div>'); $('#nav').addEventListener('click', () => setTimeout(profil)); document.addEventListener('keydown', clavier); depose(); addEventListener('resize', () => { der = ''; profil(); });
    let t; new MutationObserver(() => { clearTimeout(t); t = setTimeout(profil, 60); }).observe($('#panel'), { childList: true, subtree: true }); addEventListener('beforeunload', e => { const T = Trace.t; if (T && T.segs.length && !T.garde) e.preventDefault(); });
  }
  // de quand date chaque source : sur l'appli c'est une page du compte, ici une fenêtre
  let ouverte = false; function donnees(suite) {
    const D = $('#dialogue'); if (suite && (!ouverte || D.hidden)) return; ouverte = true; D.innerHTML = `<div class="card envoi"><div class="row entete"><h3 class="grow">État des données</h3><button class="rondb" data-f="x" aria-label="Fermer">✕</button></div>${Frais.h()}</div>`; D.hidden = false;
    D.onclick = e => { const b = e.target.closest('button'); if (e.target === D || b && b.dataset.f === 'x') { ouverte = false; D.hidden = true; D.innerHTML = ''; } };
  }
  Object.assign(App.actions, { etatDonnees: () => donnees(), telephone, siteInfos: infos });
  return { LIEN, pied, donnees, demarre, pourQR };
})();
