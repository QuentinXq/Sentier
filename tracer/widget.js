// Ce que montre le widget de l'écran d'accueil : la séance des prochains jours et l'endroit. Il lit lui-même météo et vigilance.
'use strict';
const Widget = (() => {
  const K = 'neve.widget'; let t = 0, der = ''; const lis = () => { try { return JSON.parse(localStorage.getItem(K)) || {}; } catch (e) { return {}; } };
  function jour(n) {
    const r = Coach.pour(n), d = new Date(); d.setDate(d.getDate() + n); const b = r.semaine && r.semaine.bilan || {}, long = [0, 6].includes(d.getDay()), repos = !!(r.repos || r.course || !(r.min > 0));
    return { j: jourISO(d), t: r.titre || '', m: repos ? '' : Calc.hm(r.min * 60), k: repos || !r.km ? '' : `${nf(r.km, 1)} km${r.dp ? ` · +${r.dp} m` : ''}`, n: !repos && (long ? b.longue : b.jeudi) === 'fait' ? 'Facultatif' : '', repos };
  }
  // le département vient du dernier endroit vérifié : sans réseau, on garde celui déjà trouvé au même endroit
  async function lieu() {
    const l = Jour.lieu(); if (!l) return {}; const p = l.p.map(v => +v.toFixed(2)), k = p.join(), m = lis(), fr = paysDe(p) === 'FR'; if (m.k === k && m.dep) return { lat: p[1], lon: p[0], dep: m.dep, nom: m.nom, fr };
    let v = null; if (fr) try { v = await Croise.vigiSur(p); } catch (e) {} if (v && v.code) try { localStorage.setItem(K, JSON.stringify({ k, dep: v.code, nom: v.dep })); } catch (e) {} return { lat: p[1], lon: p[0], dep: v && v.code || '', nom: v && v.dep || '', fr };
  }
  async function envoie() {
    clearTimeout(t); if (!window.Natif || !Regl.pret) return; try { const o = { jours: [0, 1, 2, 3].map(jour), ...await lieu() }, c = JSON.stringify(o); if (c === der) return; await Natif.appel('widget', o); der = c; } catch (e) { console.warn('widget', e); }
  }
  const bientot = (ms = 2500) => { clearTimeout(t); t = setTimeout(envoie, ms); };
  addEventListener('load', () => bientot(6000)); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') envoie(); else bientot(4000); });
  return { envoie, bientot };
})();
