// Sauvegarde iCloud : un fichier par tracé, par sortie, et un pour les réglages, dans iCloud Drive > Névé.
// Règles de sûreté : rien n'est effacé sans une suppression faite exprès sur un appareil ; en cas de doute, on garde.
'use strict';
const Nuage = (() => {
  const CS = 'neve.sale', CA = 'neve.nuage', lisL = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } }, metL = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  let sale = lisL(CS, {}), sourd = '', enCours = null, encore = false, tM = 0, etat = null, info = { dispo: null }, fini = 0, erreur = ''; const actif = () => lisL(CA, true), nomDe = (s, id) => s + '/' + encodeURIComponent(id) + '.json', SURS = /^(traces|sorties|photos)\/([\w.%~!*'()-]+)\.json$/;
  const reglages = () => { const { sauve, profil, cle, base0, cleMF, ...r } = Regl; return r; };
  // appelé à chaque écriture locale ; gardé même si l'appli est fermée avant l'envoi
  function change(s, id, ote) { const n = s === 'reglages' ? 'reglages.json' : s === 'montees' ? 'montees.json' : nomDe(s, id); if (n === sourd) return; sale[n] = { t: Date.now(), ...(ote ? { ote: 1 } : {}) }; metL(CS, sale); bientot(5000); }
  const bientot = ms => { clearTimeout(tM); if (actif()) tM = setTimeout(synchro, ms); };
  async function local(n) { if (n === 'reglages.json') return Regl.pret ? reglages() : undefined; if (n === 'montees.json') { const d = await DB.lit('divers', 'montees'); return d && d.noms; } const m = SURS.exec(n); return m ? DB.lit(m[1], decodeURIComponent(m[2])) : undefined; }
  async function applique(n, v, ote) {
    sourd = n; try {
      if (n === 'reglages.json') { if (!ote && v && typeof v === 'object') { const c = Regl.cleMF; Object.assign(Regl, v, { cleMF: c }); Regl.sauve(); } return; }
      if (n === 'montees.json') { if (!ote && v) await DB.met('divers', { id: 'montees', noms: v }); return; }
      const m = SURS.exec(n); if (!m) return; if (ote) return DB.ote(m[1], decodeURIComponent(m[2])); if (v && v.id && decodeURIComponent(m[2]) === String(v.id)) await DB.met(m[1], v);
    } finally { sourd = ''; }
  }
  function synchro() { if (enCours) { encore = true; return enCours; } return enCours = passe().catch(e => { erreur = e && e.message || String(e); console.warn('iCloud', e); }).finally(() => { enCours = null; if (encore) { encore = false; bientot(1500); } rafraichit(); }); }
  async function passe() {
    if (!actif()) return; info = await Natif.appel('nuage'); if (!info.dispo) return; erreur = '';
    if (!etat) { const e = await DB.lit('divers', 'nuage'); etat = e && e.f || {}; } const loin = await Natif.appel('nuageListe'); if (!loin) throw new Error('liste iCloud indisponible'); const vus = new Set(); let recu = 0, attente = 0;
    // 1. ce qui a changé ailleurs
    for (const { nom: n, d, la } of loin) {
      if (n !== 'reglages.json' && n !== 'montees.json' && !SURS.test(n)) continue; vus.add(n); if (!la) { attente++; continue; } const e = etat[n]; if (e && e.d === d) continue;
      let c; try { c = JSON.parse(await Natif.appel('nuageLit', { nom: n })); } catch (x) { console.warn(n, x); continue; } if (!c || !(c.maj > 0)) continue;
      const s = sale[n]; if (e && c.maj === e.m) { etat[n] = { ...e, d }; continue; }
      // modifié des deux côtés : le plus récent gagne ; une suppression ne gagne jamais contre une modification
      if (s && (s.t >= c.maj && !(s.ote && !c.ote) || c.ote && !s.ote)) { etat[n] = { d, m: c.maj }; continue; }
      if (!e && c.ote && await local(n) !== undefined) { sale[n] = { t: Date.now() }; etat[n] = { d, m: c.maj }; continue; }
      await applique(n, c.v, c.ote); if (s) delete sale[n]; etat[n] = { d, m: c.maj, ...(c.ote ? { ote: 1 } : {}) }; recu++;
    }
    // 2. ce qui n'y est pas encore
    for (const s of ['traces', 'sorties', 'photos']) for (const x of await DB.cles(s)) { const n = nomDe(s, x); if (!vus.has(n) && !sale[n]) sale[n] = { t: Date.now() }; } if (Regl.pret && !vus.has('reglages.json') && !sale['reglages.json']) sale['reglages.json'] = { t: Date.now() };
    metL(CS, sale); let envoye = 0;
    for (const n of Object.keys(sale)) {
      const s = sale[n]; if (n === 'reglages.json' && !etat[n] && vus.has(n)) continue; // on n'écrase pas des réglages pas encore téléchargés
      const v = s.ote ? null : await local(n); if (!s.ote && v === undefined) { delete sale[n]; continue; } const maj = Math.max(s.t, (etat[n] && etat[n].m || 0) + 1), d = await Natif.appel('nuageEcrit', { nom: n, json: JSON.stringify(s.ote ? { maj, ote: 1 } : { maj, v }) });
      etat[n] = { d, m: maj, ...(s.ote ? { ote: 1 } : {}) }; if (sale[n] && sale[n].t === s.t) delete sale[n]; metL(CS, sale); envoye++;
    }
    await DB.met('divers', { id: 'nuage', f: etat }); metL(CS, sale); fini = Date.now(); metL('neve.nuageLe', fini); info.attente = attente;
    if (recu) { if (!Regl.pret && Object.keys(etat).length) { Regl.pret = true; } await Carnet.charge(); Carte.applique(); if (!Sortie.active && !(Trace.t && Trace.edition)) App.rend(true); if (recu > 1) dit(`${recu} éléments repris depuis iCloud.`); }
    return { recu, envoye, attente };
  }
  const n2 = v => String(v).padStart(2, '0'), rafraichit = () => { const e = $('#nuEtat'); if (e) e.innerHTML = etatH(); };
  function etatH() {
    const t = fini || lisL('neve.nuageLe', 0), d = new Date(t), q = t ? `${jourISO(d) === jourISO() ? 'Aujourd’hui' : dateFr(d, { day: 'numeric', month: 'long' })} à ${n2(d.getHours())} h ${n2(d.getMinutes())}` : 'jamais', reste = Object.keys(sale).length;
    if (!actif()) return '<b>Désactivée</b><small>Tes données restent seulement sur ce téléphone.</small>'; if (enCours) return '<b>Synchronisation en cours…</b><small>Tu peux continuer à utiliser l’appli.</small>';
    if (info.dispo === false) return '<b class="orgt">iCloud n’est pas disponible</b><small>Dans Réglages, touche ton nom, puis iCloud : active iCloud Drive et autorise Névé.</small>'; if (erreur) return `<b class="orgt">Dernier essai interrompu</b><small>${esc(erreur)}. Je réessaierai.</small>`;
    return `<b class="good">${reste ? 'Encore ' + reste + ' à envoyer' : 'À jour'}</b><small>Dernière synchronisation : ${q}${info.envoi ? `. ${info.envoi} fichier${info.envoi > 1 ? 's' : ''} en cours d’envoi par l’iPhone` : ''}${info.attente ? `. ${info.attente} en cours de téléchargement` : ''}.</small>`;
  }
  Object.assign(App.actions, { nuageMaintenant: () => { const p = synchro(); rafraichit(); return p; } }); App.changements.nuage = e => { metL(CA, e.checked); if (e.checked) { sale['reglages.json'] = sale['reglages.json'] || { t: Date.now() }; synchro(); } rafraichit(); };
  document.addEventListener('visibilitychange', () => { if (!window.Natif || !actif()) return; if (document.visibilityState === 'visible') bientot(1200); else if (Object.keys(sale).length) { clearTimeout(tM); synchro(); } });
  return { change, synchro, etatH, actif, distant: () => bientot(2500), get sale() { return sale; } };
})();
