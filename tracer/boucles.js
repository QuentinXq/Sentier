// « Boucle autour de moi » : des boucles de la longueur voulue, cherchées autour de la position.
'use strict';
const Boucles = (() => {
  let boucles = null, km0 = null, pref = 'chemins', cherche = '', arretBoucle = 0, ouvert = false;
  const PREF = { chemins: 'Chemins', denivele: 'Dénivelé', simple: 'Peu importe' };
  const COUL = ['#0071eb', '#e8590c', '#8e44ad'];
  function renduBoucles() {
    return { bas: true, h: `<div class="row"><h2 class="grow">Autour de moi</h2><button id="x" class="rondb" data-a="fermeBoucles" aria-label="Fermer">✕</button></div>
      ${boucles && boucles.length ? `<div class="bloc">${boucles.map((b, i) => `<button class="ligne" data-a="prendBoucle" data-i="${i}"><span class="sw" style="background:${COUL[i]}"></span><span class="grow"><b>${km(b.L)}${b.dp != null ? ` · +${met(b.dp)}` : ''}</b><small>${nf(b.che * 100)} % sur chemin · vers ${b.dir}</small></span><em>Ouvrir</em></button>`).join('')}</div><button data-a="oublieBoucles">Effacer ces boucles</button>` : '<p class="soft">Je pars de ta position GPS. Sans position, je pars du centre de la carte.</p>'}
      <label>Distance<div class="row"><input type="range" id="bk" min="3" max="40" step="0.5" value="${km0}" data-i="bk" class="grow"><b id="bkv" class="val">${nf(km0, 1)} km</b></div></label>
      <div class="opt">${Object.entries(PREF).map(([k, v]) => `<button data-a="pref" data-v="${k}" aria-pressed="${pref === k}">${v}</button>`).join('')}</div>
      ${cherche ? `<p class="soft attend">${esc(cherche)}</p><button data-a="stopBoucles">Arrêter</button>` : `<button class="go" data-a="chercheBoucles">${boucles && boucles.length ? 'En chercher d’autres' : 'Chercher des boucles'}</button>`}` };
  }
  const ROSE = ['le nord', 'le nord-est', 'l’est', 'le sud-est', 'le sud', 'le sud-ouest', 'l’ouest', 'le nord-ouest'];
  async function une(dep, cible, dir, sens, act, jeton) {
    let r = cible / (2 * Math.PI) / 1.28, best = null;
    for (let e = 0; e < 3; e++) {
      const c = Calc.vers(dep, r, dir), pts = [dep, ...[1, 2, 3, 4].map(k => Calc.vers(c, r, dir + 180 + sens * k * 72)), dep]; let v; try { v = await Route.entre(pts, act); } catch (x) { if (/50[0-9]|429/.test(x.message)) throw x; dir += 25; if (jeton !== arretBoucle) return null; continue; }
      if (jeton !== arretBoucle) return null; const s = Trace.sansEpi(v.c, v.t, v.ch), L = Calc.longueur(s.c), b = { ...s, L, dirN: ((dir % 360) + 360) % 360 }; if (s.c.length > 5 && (!best || Math.abs(L - cible) < Math.abs(best.L - cible))) best = b; if (Math.abs(L - cible) / cible < .08) break; r *= Calc.borne(cible / Math.max(L, 200), .45, 1.8);
    }
    if (!best) return null; let ch = 0; for (let i = 1; i < best.c.length; i++) if (best.ch[i]) ch += Calc.dist(best.c[i - 1], best.c[i]); best.che = ch / best.L; const e = Calc.echantillonne(best.c, 40); best.dp = e.every(q => q.z != null) ? Calc.denivele(Calc.lisse(e.map(q => q.z), 2)).dp : null; best.dir = ROSE[Math.round(best.dirN / 45) % 8]; return best;
  }
  async function lance() {
    const jeton = ++arretBoucle, avant = boucles || []; boucles = []; ouvert = true; dessineB(); cherche = 'Je cherche ta position…'; App.va('traces'); let dep; try { dep = await Carte.position(); } catch (e) { const c = Carte.map.getCenter(); dep = [c.lng, c.lat]; dit(e.message + ' Je pars du centre de la carte.', 6000); } if (jeton !== arretBoucle) return;
    let dirs = [0, 45, 90, 135, 180, 225, 270, 315]; const d0 = Math.random() * 45; dirs = dirs.map(d => d + d0);
    if (pref === 'denivele') try { const r = km0 * 1000 / 8, rel = await Promise.all(dirs.map(async d => { const z = await Dem.altitudes([.3, .7, 1, 1.4, 1.8].flatMap(k => [-20, 0, 20].map(a => Calc.vers(dep, r * k, d + a)))); return [d, Math.max(...z) - Math.min(...z)]; })); dirs = rel.sort((a, b) => b[1] - a[1]).map(x => x[0]); } catch (e) {} else dirs.sort(() => Math.random() - .5);
    const n = pref === 'simple' ? 3 : 5; let ko = 0, trop = false, err = null;
    for (const d of dirs.slice(0, n)) { if (jeton !== arretBoucle) return; cherche = `Je calcule des boucles… ${boucles.length} trouvée${boucles.length > 1 ? 's' : ''}`; App.rend(); try { const b = await une(dep, km0 * 1000, d, Math.random() < .5 ? 1 : -1, 'trail', jeton); if (jeton !== arretBoucle) return; if (b && Math.abs(b.L / 1000 - km0) / km0 < .35) { boucles.push(b); boucles.sort((a, b) => pref === 'denivele' ? (b.dp || 0) - (a.dp || 0) : pref === 'chemins' ? b.che - a.che : Math.abs(a.L / 1000 - km0) - Math.abs(b.L / 1000 - km0)); boucles.length = Math.min(3, boucles.length); dessineB(); if (visible()) Carte.aPlat(boucles.flatMap(b => b.c)); } else ko++; } catch (e) { err = e; break; } }
    if (jeton !== arretBoucle) return; cherche = ''; const neuf = boucles.length; if (!neuf) { boucles = avant; dessineB(); } if (!neuf) dit(err ? 'Le calcul d’itinéraire ne répond pas. Réessaie dans un instant.' : 'Je n’ai pas trouvé de boucle de cette longueur ici. Essaie une autre distance.'); garde(); App.rend(); if (boucles.length && visible()) Carte.aPlat(boucles.flatMap(b => b.c));
  }
  const visible = () => ouvert && !Trace.t && !Sortie.active;
  // les boucles proposées restent en mémoire, même après avoir fermé l'appli
  const garde = () => (boucles && boucles.length ? DB.met('divers', { id: 'boucles', km0, pref, boucles }) : DB.ote('divers', 'boucles')).catch(() => {});
  async function recharge() { try { const d = await DB.lit('divers', 'boucles'); if (d && !boucles) { ({ km0, pref, boucles } = d); } } catch (e) {} }
  const dessineB = () => Carte.pret.then(() => Carte.pose('candidats', (visible() && boucles || []).map((b, i) => Carte.li(b.c.map(p => p.slice(0, 2)), { c: COUL[i], o: 1 })).reverse()));
  Object.assign(App.actions, {
    ouvreBoucles: () => { km0 = km0 || 8; boucles = boucles || []; ouvert = true; dessineB(); App.va('traces'); if (boucles.length && visible()) Carte.aPlat(boucles.flatMap(b => b.c)); }, oublieBoucles: () => { arretBoucle++; cherche = ''; boucles = []; garde(); dessineB(); App.rend(); }, pref: b => { pref = b.dataset.v; App.rend(true); },
    chercheBoucles: lance, stopBoucles: () => { arretBoucle++; cherche = ''; garde(); App.rend(); }, fermeBoucles: () => { if (cherche) { arretBoucle++; cherche = ''; garde(); } ouvert = false; dessineB(); App.rend(); },
    prendBoucle: async b => { const o = boucles[+b.dataset.i]; arretBoucle++; cherche = ''; garde(); const a = o.c[0].slice(0, 2); await Trace.depuisLigne({ nom: 'Boucle de ' + km(o.L, 0), act: 'trail', segs: [{ c: o.c, t: o.t, ch: o.ch }], cp: [{ p: a }, { p: o.c.at(-1).slice(0, 2) }] }); }
  });
  App.glisse.bk = e => { km0 = +e.value; $('#bkv').textContent = nf(km0, 1) + ' km'; };
  return { rendu: renduBoucles, recharge, dessineB, get visible() { return visible(); }, get ouvert() { return ouvert; } };
})();
