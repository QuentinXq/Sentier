// Compte Névé : connexion par adresse et mot de passe, et données gardées sur le serveur de Névé.
// Tant que SERVEUR est vide, rien ne s'affiche et rien n'est envoyé. Les données du téléphone restent toujours complètes : l'appli marche sans réseau et sans compte.
'use strict';
const Compte = (() => {
  const SERVEUR = '', K = 'neve.compte', base = () => window.COMPTE_ESSAI || SERVEUR; let C = null; try { C = JSON.parse(localStorage.getItem(K)); } catch (e) {} const garde = () => { try { C ? localStorage.setItem(K, JSON.stringify(C)) : localStorage.removeItem(K); } catch (e) {} };
  const DITS = { mail: 'This address does not look right.', court: 'Choose a password of at least 10 characters. A short phrase is easy to remember.', banal: 'This password is too easy to guess.', code: 'This code is wrong or has expired. Ask for a new one.', faux: 'Wrong address or password.', trop: 'Too many attempts. Wait a few minutes.', plein: 'Your storage is full: delete some photos or old activities.', session: 'Sign in again to keep syncing.', occupe: 'The server is very busy. Try again in a moment.', reseau: 'The server is not responding. Check your connection.' };
  async function appel(m, p, o, brut) {
    const a = new AbortController(), t = setTimeout(() => a.abort(), 30000), B = o instanceof Uint8Array; let r, j; try {
      try { r = await fetch(base() + p, { method: m, signal: a.signal, cache: 'no-store', headers: { ...(C && C.jeton ? { Authorization: 'Bearer ' + C.jeton } : {}), ...(o ? { 'Content-Type': B ? 'application/octet-stream' : 'application/json' } : {}) }, ...(o ? { body: B ? o : JSON.stringify(o) } : {}) }); if (r.ok && brut) return await r.arrayBuffer(); j = await r.json(); } catch (e) { throw Object.assign(new Error(DITS.reseau), { e: 'reseau' }); }
      if (r.ok) return j; if (j.e === 'session' && C && C.jeton) { C.jeton = ''; garde(); } throw Object.assign(new Error(DITS[j.e] || 'The server refused the request (' + r.status + ')'), { e: j.e, conflit: r.status === 409, saute: r.status === 413 || j.e === 'nom' });
    } finally { clearTimeout(t); }
  }
  /* ---------- données : le moteur commun avec iCloud (nuage.js), branché sur le serveur ---------- */
  const zip = async (x, S) => new Uint8Array(await new Response(new Blob([x]).stream().pipeThrough(new S('gzip'))).arrayBuffer()), q = n => '?nom=' + encodeURIComponent(n), SORTIE = /^sorties\//, FC = ['fcm', 'fcx', 'rc'];
  let place = null, L = null;
  async function liste() {
    if (!L) L = await DB.lit('divers', 'compteListe') || {}; if (L.c !== C.id || place.rev < L.rev) L = { id: 'compteListe', c: C.id, rev: 0, m: {} }; // autre compte, ou serveur revenu à une copie plus ancienne : on relit tout
    for (let suite = true; suite;) { const r = await appel('GET', '/v1/donnees?depuis=' + L.rev); for (const [n, rev] of r.l) L.m[n] = rev; L.rev = r.rev; suite = r.suite; } await DB.met('divers', L); return Object.entries(L.m).map(([nom, d]) => ({ nom, d, la: true }));
  }
  const M = Moteur({
    cle: K, choix: 'neve.compteActif', range: 'compteEtat', libre: () => !!(base() && C && C.jeton), sans: SITE ? /^reglages\.json$/ : null, liste,
    info: async () => { place = await appel('GET', '/v1/compte'); return { dispo: true }; },
    lit: async n => { try { return new TextDecoder().decode(await zip(await appel('GET', '/v1/donnee' + q(n), null, true), DecompressionStream)); } catch (e) { if (e.e === 'absent') return JSON.stringify({ maj: Date.now(), ote: 1 }); throw e; } },
    ecrit: async (n, json, { maj, ote, base: b }) => (await appel('PUT', `/v1/donnee${q(n)}&base=${b}&maj=${maj}${ote ? '&ote=1' : ''}`, ote ? new Uint8Array(0) : await zip(json, CompressionStream))).rev,
    // le cœur est une donnée de santé : il ne part que si tu l'as demandé, et ce que ce téléphone connaît n'est jamais effacé par une copie qui ne l'a pas
    sortant: (n, v) => !SORTIE.test(n) || C.coeur || !v ? v : { ...Object.fromEntries(Object.entries(v).filter(([k]) => !FC.includes(k))), ...(v.pts ? { pts: v.pts.map(({ fc, ...p }) => p) } : {}), sansC: 1 },
    entrant: async (n, v, ici) => { if (!SORTIE.test(n) || !v || !v.sansC) return v; const { sansC, ...o } = v, a = await ici(); if (!a) return o; for (const k of FC) if (a[k] !== undefined) o[k] = a[k]; if (a.pts && o.pts && a.pts.length === o.pts.length) o.pts = o.pts.map((p, i) => a.pts[i].fc !== undefined ? { ...p, fc: a.pts[i].fc } : p); return o; },
    repris: n => `${n} items restored from your account.`, absent: '<b class="orgt">The server is not available</b><small>Your data stays on this phone.</small>'
  });
  /* ---------- écrans ---------- */
  let ou = 'entre', val = { mail: C && C.mail || '', mdp: '', code: '' }, mot = '', occupe = false, clair = false, pour = 'confirme'; const vide = () => { val.mdp = val.code = mot = ''; clair = false; };
  const appareil = () => window.Natif ? /iPad/.test(navigator.userAgent) ? 'iPad' : /Android/.test(navigator.userAgent) ? 'Android phone' : 'iPhone' : 'Browser';
  async function entre(r, mail) { const autre = !C || C.id !== r.id; C = { id: r.id, mail, jeton: r.jeton, coeur: !autre && !!C.coeur }; garde(); vide(); val.mail = mail; L = null; if (autre) await M.repart(); M.allume(true); dit('You are signed in. Your data now syncs by itself.'); }
  const FAIT = {
    entre: async () => { try { await entre(await appel('POST', '/v1/compte/entre', { mail: val.mail, mdp: val.mdp, appareil: appareil() }), val.mail.trim().toLowerCase()); } catch (e) { if (e.e !== 'confirme') throw e; pour = 'confirme'; ou = 'code'; } },
    cree: async () => { await appel('POST', '/v1/compte/cree', { mail: val.mail, mdp: val.mdp, langue: EN ? 'en' : 'fr' }); pour = 'confirme'; val.code = ''; ou = 'code'; },
    oublie: async () => { await appel('POST', '/v1/compte/oublie', { mail: val.mail }); pour = 'mdp'; val.mdp = val.code = ''; ou = 'code'; },
    code: async () => { await entre(await appel('POST', '/v1/compte/' + (pour === 'mdp' ? 'refait' : 'confirme'), { mail: val.mail, mdp: val.mdp, code: val.code.replace(/\D/g, ''), appareil: appareil() }), val.mail.trim().toLowerCase()); }
  };
  async function valide() { if (occupe) return; occupe = true; mot = ''; App.rend(true); try { await FAIT[ou](); } catch (e) { mot = e.message; } occupe = false; App.rend(true); }
  const champ = (k, t, x) => `<label>${t}<input id="cp${k}" data-i="cpVal" data-k="${k}" value="${esc(val[k])}" ${x}></label>`, mdpH = (t, neuf) => champ('mdp', t, `type="${clair ? 'text' : 'password'}" autocomplete="${neuf ? 'new-password' : 'current-password'}" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="200"`) + `<label class="case"><input type="checkbox" data-c="cpClair" ${clair ? 'checked' : ''}> Show password</label>`, mailH = () => champ('mail', 'Email address', 'type="email" inputmode="email" autocomplete="username" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="254"');
  const lien = (v, t) => `<button type="button" class="nu" data-a="cpVers" data-v="${v}">${t}</button>`, form = (h, b, apres = '') => `<form class="cpf" id="cpF" novalidate>${h}${mot ? `<p class="bad" role="alert">${mot}</p>` : ''}<button class="go" ${occupe ? 'disabled' : ''}>${occupe ? 'One moment…' : b}</button>${apres}</form>`;
  const ECR = {
    entre: () => form(`${C && C.mail && !C.sorti ? `<p>${DITS.session}</p>` : '<p class="soft">Find your routes, activities and photos on all your devices. The app also works without an account.</p>'}${mailH()}${mdpH('Password')}`, 'Sign in', `${lien('oublie', 'Forgot password')}${lien('cree', 'Create an account')}`),
    cree: () => form(`${mailH()}${mdpH('Password, at least 10 characters', true)}<p class="soft">Your activities show where you go, and often where you live. They are sent over an encrypted connection and kept on the Névé server, with no ads and no resale. You can erase everything from the server at any time.</p>`, 'Create my account', lien('entre', 'I already have an account')),
    oublie: () => form(`<p class="soft">I will send you a six-digit code to choose a new password.</p>${mailH()}`, 'Get a code', lien('entre', 'Revenir')),
    code: () => form(`<p>If all is well, a code has just arrived at <b>${esc(val.mail.trim())}</b>. Check your spam folder too. It is valid for 15 minutes.</p>${champ('code', 'Six-digit code', 'inputmode="numeric" autocomplete="one-time-code" maxlength="7"')}${pour === 'mdp' ? mdpH('New password, at least 10 characters', true) : ''}`, 'OK', lien(pour === 'mdp' ? 'oublie' : 'cree', 'Get another code'))
  };
  const mo = o => nf(Math.max(.1, o / 1e6), o < 1e7 ? 1 : 0) + ' MB';
  function moiH() {
    const p = place, A = p && p.appareils || [];
    return `<div class="bloc"><div class="ligne"><span class="grow"><b>${esc(C.mail)}</b>${p ? `<small>${mo(p.octets)} of ${mo(p.quota)}</small>` : ''}</span></div><div class="ligne"><span class="grow" id="nevecompteActif">${M.etatH()}</span></div><label class="ligne case"><span class="grow"><b>Include heart rate</b><small>This is health data. Otherwise, it stays on this phone.</small></span><input type="checkbox" data-c="cpCoeur" ${C.coeur ? 'checked' : ''}></label></div><button data-a="cpSynchro">Sync now</button>
      ${A.length ? `<h3>Connected devices</h3><div class="bloc">${A.map(a => `<div class="ligne"><span class="grow"><b>${esc(a.nom || 'Device')}</b><small>${a.ici ? 'This one' : 'Seen on ' + dateFr(new Date(a.vu * 1000), { day: 'numeric', month: 'long' })}</small></span></div>`).join('')}</div>${A.length > 1 ? '<button data-a="cpAutres">Sign out other devices</button>' : ''}` : ''}
      <h3>Safety</h3><button data-a="cpMdp">Change password</button><button data-a="cpSort">Sign out</button><button class="rouge" data-a="cpSupprime">Delete my account</button><p class="soft">Signing out or deleting the account erases nothing on this phone.</p>`;
  }
  const page = () => C && C.jeton ? moiH() : ECR[ou](), lu = async () => { try { place = await appel('GET', '/v1/compte'); } catch (e) { if (e.e !== 'session') return; } App.rend(true); };
  const pale = async f => { try { await f(); } catch (e) { dit(e.message, 6000); } App.rend(true); };
  document.addEventListener('submit', e => { if (e.target.id !== 'cpF') return; e.preventDefault(); valide(); });
  App.glisse.cpVal = e => { val[e.dataset.k] = e.value; if (mot) { mot = ''; const b = document.querySelector('#cpF .bad'); if (b) b.remove(); } }; App.changements.cpClair = e => { clair = e.checked; App.rend(true); };
  App.changements.cpCoeur = e => pale(async () => { C.coeur = e.checked; garde(); for (const s of Carnet.l) if (s.fcm) M.change('sorties', s.id); });
  const vue0 = App.actions.vue; App.actions.vue = b => { vide(); if (!(C && C.jeton)) ou = 'entre'; const r = vue0(b); if (b.dataset.v === 'cpte' && C && C.jeton) lu(); return r; };
  Object.assign(App.actions, {
    cpVers: b => { const v = b.dataset.v; mot = ''; if (ou !== 'code' || v === 'oublie') val.mdp = ''; ou = v; App.rend(true); }, cpSynchro: () => M.maintenant().then(lu), cpAutres: () => pale(async () => { await appel('POST', '/v1/compte/sort', { autres: 1 }); await lu(); dit('Other devices are signed out.'); }),
    cpMdp: async () => { const r = await App.formulaire('Change password', [{ n: 'a', l: 'Current password', v: '', t: 'password' }, { n: 'b', l: 'New, at least 10 characters', v: '', t: 'password' }]); if (r) pale(async () => { await appel('POST', '/v1/compte/mdp', { ancien: r.a, mdp: r.b }).catch(e => { throw e.e === 'faux' ? new Error('The current password is wrong.') : e; }); dit('Password changed. Your other devices are signed out.', 6000); await lu(); }); },
    cpSort: () => pale(async () => { await appel('POST', '/v1/compte/sort', {}).catch(() => {}); place = null; ou = 'entre'; if (window.Natif) Nuage.distant(); dit('Signed out. Your data stays on this phone.'); C = { id: C.id, mail: C.mail, jeton: '', coeur: C.coeur, sorti: 1 }; garde(); }),
    cpSupprime: async () => { const r = await App.formulaire('Delete your account? Everything will be erased from the server, with no way back. This phone keeps its data.', [{ n: 'a', l: 'Your password', v: '', t: 'password' }]); if (r) pale(async () => { await appel('POST', '/v1/compte/supprime', { mdp: r.a }).catch(e => { throw e.e === 'faux' ? new Error('This password is wrong.') : e; }); C = null; garde(); place = L = null; val.mail = ''; vide(); ou = 'entre'; await M.repart(); dit('Account deleted from the server.', 6000); }); }
  });
  const resume = () => C && C.jeton ? C.mail : C && C.mail && !C.sorti ? 'Sign in again' : 'Sign in or create an account';
  setTimeout(() => { if (M.actif()) M.synchro(); }, 3500);
  return { change: (...a) => { if (base()) M.change(...a); }, page, resume, get pret() { return !!base(); }, get actif() { return !!(base() && C && C.jeton) && M.actif(); }, synchro: M.synchro, get sale() { return M.sale; } };
})();
