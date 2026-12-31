// Position en direct pour un proche. Chiffrée sur le téléphone : la clé est dans le lien, après le #, et le serveur ne la voit jamais.
// Tant que SERVEUR est vide, rien ne s'affiche et rien n'est envoyé.
'use strict';
const Direct = (() => {
  const SERVEUR = '', PAGE = 'https://neve-app.fr/d/', PAS = 6e4; let D = null, tE = 0, natif = false, rate = 0; const base = () => window.DIRECT_ESSAI || SERVEUR;
  const b64 = u => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), d64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)), alea = n => b64(crypto.getRandomValues(new Uint8Array(n)));
  async function chiffre(o, cle) { const iv = crypto.getRandomValues(new Uint8Array(12)), k = await crypto.subtle.importKey('raw', d64(cle), 'AES-GCM', false, ['encrypt']), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(JSON.stringify(o)))), r = new Uint8Array(12 + c.length); r.set(iv); r.set(c, 12); return b64(r); }
  const poste = o => fetch(`${base()}/v1/direct/${D.id}`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ s: D.secret, ...o }) }).then(r => { if (!r.ok) throw new Error(r.status); });
  // sur iPhone, l'appli envoie elle-même, écran verrouillé compris ; ailleurs, la page s'en charge
  const branche = async () => { natif = window.Natif ? await Natif.appel('direct', { url: `${base()}/v1/direct/${D.id}`, secret: D.secret, cle: D.cle }).then(v => v === true, () => false) : false; };
  async function commence() { D = { id: alea(16), secret: alea(16), cle: alea(32) }; rate = 0; tE = 0; await branche(); return D; }
  async function point(p, z, h, prec) { if (!D || natif || !base() || h - tE < PAS) return; tE = h; try { await poste({ m: await chiffre({ x: +p[0].toFixed(5), y: +p[1].toFixed(5), h, p: Math.round(prec || 0), ...(z != null ? { z: Math.round(z) } : {}) }, D.cle) }); rate = 0; } catch (e) { rate++; tE = h - PAS + 2e4; } }
  async function fin() { if (!D) return; const o = D; try { if (natif) await Natif.appel('direct', {}); await poste({ fin: 1 }); } catch (e) {} if (D === o) D = null; natif = false; }
  const lien = () => `${PAGE}#${D.id}.${D.cle}`;
  async function partage() {
    if (!base()) return; if (!D) { await commence(); Sortie.direct(D); } const t = `Tu peux suivre ma sortie ici : ${lien()}\nLa position arrive toutes les minutes quand j’ai du réseau. Un silence veut souvent dire que je n’en ai pas.`; try { if (navigator.share) return await navigator.share({ text: t }); } catch (e) { if (e.name === 'AbortError') return; } try { await navigator.clipboard.writeText(t); dit('Message copié : colle-le dans ta messagerie.'); } catch (e) { await demande('Copie ce message', t, []); }
  }
  Object.assign(App.actions, { directPartage: partage, directFin: async () => { await fin(); Sortie.direct(null); dit('Partage de position arrêté.'); } });
  return { get pret() { return !!base(); }, get actif() { return !!D; }, get rate() { return rate; }, point, fin, partage, reprend: d => { if (d && base()) { D = d; return branche(); } }, chiffre, lien, _commence: commence };
})();
