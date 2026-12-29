// Partager un tracé par lien, et penser à sauvegarder. Le tracé voyage dans l'adresse elle-même, après le # : aucun serveur ne le reçoit.
'use strict';
const Partage = (() => {
  const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }, d64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const flux = async (u, T) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(T)).arrayBuffer());
  // tracé en polyligne compacte, au 1/100 000 de degré (environ 1 m)
  const code = l => { let o = '', x = 0, y = 0; const e = v => { v = v < 0 ? ~(v << 1) : v << 1; while (v >= 32) { o += String.fromCharCode((32 | v & 31) + 63); v >>= 5; } o += String.fromCharCode(v + 63); }; for (const p of l) { const a = Math.round(p[1] * 1e5), b = Math.round(p[0] * 1e5); e(a - y); e(b - x); y = a; x = b; } return o; };
  const lis = s => { const o = []; let i = 0, x = 0, y = 0; const n = () => { let r = 0, k = 0, b; do { if (i >= s.length) throw new Error('coupé'); b = s.charCodeAt(i++) - 63; r |= (b & 31) << k; k += 5; } while (b >= 32); return r & 1 ? ~(r >> 1) : r >> 1; }; while (i < s.length) { y += n(); x += n(); o.push([x / 1e5, y / 1e5]); } return o; };
  const MAX = 7000;
  async function lien(T, max = MAX, plafond = 60) {
    let tol = 2, u = '', lg = 0; for (;; tol *= 1.7) { const segs = T.segs.map(s => Modeles.allege({ c: s.c.map(p => p.slice(0, 2)), t: s.c.map(() => 0), ch: s.c.map(() => 0) }, tol).c), j = { v: 1, n: T.nom || '', a: T.act, s: segs.map(code), l: T.segs.map(s => s.libre ? 1 : 0).join(''), p: T.cp.map(c => c.nom || ''), u: T.nuits, k: T.nuitT || {} }, d = new TextEncoder().encode(JSON.stringify(j)); u = (window.Natif ? Natif.WEB : SITE ? Site.LIEN : location.origin + location.pathname) + (typeof CompressionStream === 'function' ? '#t=' + b64(await flux(d, new CompressionStream('deflate-raw'))) : '#b=' + b64(d)); lg = u.length; if (lg <= max || tol > plafond) break; } return { u, tol, lg };
  }
  async function decode(h) {
    const m = /#([tb])=([\w-]+)/.exec(h); if (!m) throw new Error('lien'); let d = d64(m[2]); if (m[1] === 't') d = await flux(d, new DecompressionStream('deflate-raw')); if (d.length > 3e6) throw new Error('trop gros'); const j = JSON.parse(new TextDecoder().decode(d)); if (j.v !== 1 || !Array.isArray(j.s) || !j.s.length || j.s.length > 400) throw new Error('format');
    const S = j.s.map(x => lis(String(x))), ok = p => isFinite(p[0]) && isFinite(p[1]) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 85; if (S.some(c => c.length < 2 || !c.every(ok)) || S.reduce((s, c) => s + c.length, 0) > 6e4) throw new Error('format'); const nom = v => typeof v === 'string' && v ? v.slice(0, 80) : undefined, li = String(j.l || ''), P = Array.isArray(j.p) ? j.p : [];
    return { nom: nom(j.n) || 'Tracé reçu', act: ACT[j.a] ? j.a : 'rando', segs: S.map((c, i) => li[i] === '1' ? { c, libre: true } : { c, t: c.map(() => 0), ch: c.map(() => 0) }), cp: [{ p: S[0][0], nom: nom(P[0]) }, ...S.map((c, i) => ({ p: c.at(-1), libre: li[i] === '1', nom: nom(P[i + 1]) }))], nuits: (Array.isArray(j.u) ? j.u : []).filter(x => x > 0 && x < 3e6).slice(0, 80), nuitT: j.k && typeof j.k === 'object' ? Object.fromEntries(Object.entries(j.k).filter(([k, v]) => isFinite(k) && /^(dp|hs|biv)$/.test(v))) : {} };
  }
  async function envoie() {
    const T = Trace.t; if (!T || !T.segs.length) return; const { u, tol } = await lien(T), q = T.prof && T.prof.pts, txt = `${T.nom || 'Mon tracé'}${q ? ` : ${km(q.at(-1).d)}, +${met(T.prof.dp)}` : ''}${T.nuits.length ? `, en ${T.nuits.length + 1} jours` : ''}`; if (tol > 12) dit(`Parcours long : le lien le simplifie à ${Math.round(tol)} m près. Pour le tracé exact, envoie le GPX.`, 7000);
    try { if (navigator.share) { await navigator.share({ title: T.nom || 'Tracé Névé', text: txt + '\n' + u }); return; } } catch (e) { if (e.name === 'AbortError') return; } try { await navigator.clipboard.writeText(txt + '\n' + u); dit('Lien copié.'); } catch (e) { await demande('Copie ce lien', u, []); }
  }
  async function ouvre(h) {
    let o; try { o = await decode(h); } catch (e) { return dit('Ce lien est incomplet ou n’est pas un tracé Névé. Demande à le recevoir de nouveau.', 7000); }
    const L = o.segs.reduce((s, x) => s + Calc.longueur(x.c), 0), t = Trace.t, sale = t && t.segs.length && !t.garde; const r = await demande('Ouvrir ce tracé ?', `${o.nom}, ${km(L)}.${sale ? ' Ton tracé en cours n’est pas enregistré.' : ''}`, [['oui', sale ? 'Enregistrer le mien, puis ouvrir' : 'Ouvrir', 'go']]); if (!r) return; if (sale) await Trace.sauve(true); if (!Regl.pret) { Regl.pret = true; Regl.sauve(); }
    const T = await Trace.depuisLigne(o); if (T && Trace.t === T && o.nuits.length) { const D = T.prof ? T.prof.pts.at(-1).d : 0; T.nuits = o.nuits.filter(x => x < D - 100).sort((a, b) => a - b); T.nuitT = o.nuitT; Trace.maj(); } dit(SITE ? 'Tracé reçu. Touche « Garder » pour le retrouver ici.' : 'Tracé reçu. Enregistre-le pour le garder.', 6000);
  }
  async function colle() { const v = await App.formulaire('Ouvrir un lien reçu', [{ n: 'u', l: 'Colle ici le lien Névé', v: '' }]); if (v && v.u.trim()) ouvre(v.u); }
  const adresse = () => { if (/^#[tb]=/.test(location.hash)) { const h = location.hash; history.replaceState(null, '', location.pathname + location.search); ouvre(h); } };
  /* ---------- sauvegarde ---------- */
  const jSauve = () => Regl.sauveLe ? Calc.jours(new Date(Regl.sauveLe), new Date()) : null;
  const neuf = () => { Regl.neufs = (Regl.neufs || 0) + 1; Regl.sauve(); }, fait = () => { Regl.sauveLe = Date.now(); Regl.neufs = 0; Regl.sauvePlus = 0; Regl.sauve(); };
  const quand = () => { const j = jSauve(); return j == null ? 'Jamais sauvegardé' : j < 1 ? 'Sauvegardé aujourd’hui' : `Sauvegardé il y a ${j} jour${j > 1 ? 's' : ''}`; }, due = () => (Regl.neufs || 0) >= 3 && (jSauve() ?? 99) >= 7 || (Regl.neufs || 0) >= 1 && (jSauve() ?? 99) >= 30;
  function etatH() { if (window.Natif) return ''; const n = Regl.neufs || 0; return due() ? `<div class="note sauv"><b>Mets tes données à l’abri</b><p>${quand()}, ${n} changement${n > 1 ? 's' : ''} depuis.${window.Natif ? '' : ' iOS peut effacer les données d’un site peu utilisé.'}</p><button class="go" data-a="exporteTout">Sauvegarder</button></div>` : ''; }
  // après une sortie qui compte, une seule question, et pas plus d'une fois par semaine si tu refuses
  async function propose(s) { if (window.Natif) return; const n = Regl.neufs || 0; if (!(s && (s.km >= 10 || s.min >= 90 || s.dp >= 500) || n >= 5) || n < 1 || (jSauve() ?? 99) < 1 || Date.now() < (Regl.sauvePlus || 0)) return; const r = await demande('Sauvegarder cette sortie ?', `${quand()}. Choisis « Enregistrer dans Fichiers », puis iCloud Drive : tu retrouveras tout si tu changes de téléphone.`, [['oui', 'Sauvegarder', 'go'], ['tard', 'Plus tard']]); if (r === 'oui') await App.actions.exporteTout(); else { Regl.sauvePlus = Date.now() + 7 * 864e5; Regl.sauve(); } }
  Object.assign(App.actions, { partageLien: envoie, colleLien: colle }); addEventListener('hashchange', adresse);
  return { lien, decode, ouvre, adresse, neuf, fait, quand, etatH, propose };
})();
