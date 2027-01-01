// Ce que montre le widget de l'écran d'accueil : la prochaine sortie prévue et l'endroit. Il lit lui-même météo et vigilance.
'use strict';
const Widget = (() => {
  const K = 'neve.widget'; let t = 0, der = ''; const lis = () => { try { return JSON.parse(localStorage.getItem(K)) || {}; } catch (e) { return {}; } };
  // les sorties prévues : celles dont « Me prévenir si ça se dégrade » est coché
  async function prevues() {
    const l = (await DB.tout('traces')).filter(t => t.prof && t.veille && t.veille.fin > Date.now()).sort((x, y) => x.veille.t - y.veille.t).slice(0, 4), h = d => String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    return l.map(t => { const d = new Date(t.veille.t), n = t.nuits && t.nuits.length; return { j: jourISO(d), t: t.nom || 'Route', m: h(d), k: n ? '' : `${km(t.prof.pts.at(-1).d)} · +${met(t.prof.dp)}` }; });
  }
  // le département vient du dernier endroit vérifié : sans réseau, on garde celui déjà trouvé au même endroit
  async function lieu() {
    const l = Jour.lieu(); if (!l) return {}; const p = l.p.map(v => +v.toFixed(2)), k = p.join(), m = lis(), fr = paysDe(p) === 'FR'; if (m.k === k && m.dep) return { lat: p[1], lon: p[0], dep: m.dep, nom: m.nom, fr };
    let v = null; if (fr) try { v = await Croise.vigiSur(p); } catch (e) {} if (v && v.code) try { localStorage.setItem(K, JSON.stringify({ k, dep: v.code, nom: v.dep })); } catch (e) {} return { lat: p[1], lon: p[0], dep: v && v.code || '', nom: v && v.dep || '', fr };
  }
  async function envoie() {
    clearTimeout(t); if (!window.Natif || !Regl.pret) return; try { const o = { v: 2, jours: await prevues(), ...await lieu() }, c = JSON.stringify(o); if (c === der) return; await Natif.appel('widget', o); der = c; } catch (e) { console.warn('widget', e); }
  }
  const bientot = (ms = 2500) => { clearTimeout(t); t = setTimeout(envoie, ms); };
  addEventListener('load', () => bientot(6000)); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') envoie(); else bientot(4000); });
  return { envoie, bientot };
})();
