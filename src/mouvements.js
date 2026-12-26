// Page Mouvements : lecture des gestes, couleur des muscles selon l'effort, matériel.
import * as THREE from 'three';
import { structures, etat } from './donnees.js';
import * as corps from './corps.js';
import * as S from './scene.js';
import { commun } from './matieres.js';
import { GROUPES } from './groupes.js';
import { GESTES, lisse } from './gestes.js';
import { FAB, sol } from './materiel.js';
import { MOUVEMENTS } from './catalogue.js';
import { avis } from './avis.js';

const $ = id => document.getElementById(id), N = 80, TOUS = GESTES.flatMap(g => g.liste); let sq, g = null, u = 0, joue = true, vit = 1, seul = null, seuls = false, change = true, avant = null, actif = false, cache = null, dernier = 0, plancher;
const ids = {};                                                  // groupe -> { l, r } numéros de structures
const objets = {};                                               // matériel déjà construit
const mainRep = {};                                              // prise de l'haltère dans le repère de la main au repos

export function init(s) {
  sq = s; for (const [k, [, r]] of Object.entries(GROUPES)) { const L = structures.filter(x => x.couche === 'muscles' && r.test(x.en)); ids[k] = { l: L.filter(x => x.cote !== 'r').map(x => x.id), r: L.filter(x => x.cote !== 'l').map(x => x.id), t: L.map(x => x.id) }; if (!L.length) console.error('groupe vide', k); }
  for (const c of ['l', 'r']) { const P = o => sq.centre(o + '.' + c), w = P('main'), f = P('p3p').clone().sub(w).normalize(), lat = P('p2p').clone().sub(P('p5p')).normalize(), n = new THREE.Vector3().crossVectors(lat, f).multiplyScalar(c === 'l' ? -1 : 1); if (n.z < 0) n.negate(); mainRep[c] = { p: w.clone().addScaledVector(f, .086).addScaledVector(n, .026), q: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), lat) }; }
  $('lecture').onclick = () => lecture(!joue); $('vitesse').onchange = () => { vit = +$('vitesse').value; };
  $('temps').oninput = () => { lecture(false); u = $('temps').value / 1000 * .9999; change = true; };
  $('seuls').onclick = () => { seuls = !seuls; seul = null; filtre(); };
  addEventListener('keydown', e => { if (!actif || S.reglages.dort || /INPUT|SELECT|BUTTON|TEXTAREA/.test(e.target.tagName)) return; if (e.key === ' ') { e.preventDefault(); lecture(!joue); } });
}
export const enLecture = () => joue;
function lecture(v) { joue = v; $('lecture').textContent = v ? 'Pause' : 'Lecture'; change = true; }
/** Contrôle : angles et écart restant à la cible, pour chaque membre. */
export function diag(u) { const p = g.f(u, sq); sq.pose(p); return { bras: sq.bilan, jambes: sq.bilanJ }; }
export const vueDe = id => TOUS.find(m => m.id === id).vue;
export const courant = () => g && { id: g.id, u, joue };
/** Après une mise à jour de la page : même mouvement, même instant. */
export function reprend(m) { if (g?.id !== m.id) return; u = clamp01(+m.u || 0); lecture(!!m.joue); }
const clamp01 = x => Math.min(.9999, Math.max(0, x));
export function entrer(id) {
  actif = true; avant = Object.fromEntries(Object.entries(corps.vue).map(([k, v]) => [k, { ...v }])); for (const [k, v] of Object.entries(corps.vue)) { v.vis = ['muscles', 'os', 'ligaments'].includes(k); v.op = 1; } corps.appliquer(); if (corps.estIsole()) corps.isoler(null);
  commun.uSport.value = 1; commun.uChoc.value = 1; if (!plancher) S.scene.add(plancher = sol()); ton(); plancher.visible = true; S.decor.visible = true; choisir(id);
}
/** Déjà sur la page : le même geste continue où il en était. */
export const va = id => { if (g?.id !== id) choisir(id); };
export const recadre = () => cadre(true);
/** Le sol prend la couleur de la fenêtre : presque noir ou gris clair. */
export function ton() { plancher?.material.userData.fond.value.setScalar(document.documentElement.dataset.ton === 'clair' ? .62 : .085); }
export function sortir() {
  actif = false; commun.uSport.value = 0; commun.uChoc.value = 0; for (const s of structures) { etat(s.id, 0, 0); etat(s.id, 2, 0); } Object.assign(corps.vue, avant); corps.appliquer(); corps.majVisibles(); plancher.visible = false; S.decor.visible = false; sq.repos(); S.eclaire(new THREE.Vector3(0, .85, 0), 1, 1);
}
// ------------------------------------------------------------------ choix d'un mouvement
export function choisir(id) {
  g = TOUS.find(m => m.id === id) || TOUS[0]; u = 0; vit = g.vitesse0 || 1; $('vitesse').value = String(vit).replace(/^0/, ''); lecture(true); seul = null;
  S.decor.clear(); for (const k of g.decor) S.decor.add(objets[k] ||= FAB[k.replace(/_[lr]$/, '')]()); plancher.material.userData.lig.value = g.tapis ? 1 : 0;
  cache = { dq: new Float32Array(N * sq.dq.length * 4), ob: new Float32Array(N * g.decor.length * 7), ok: new Uint8Array(N), n: 0 };
  for (const s of structures) if (s.couche === 'muscles') { etat(s.id, 0, 0); etat(s.id, 2, 0); }
  const i = MOUVEMENTS.findIndex(m => m[0] === g.id), n = MOUVEMENTS[(i + 1) % MOUVEMENTS.length]; $('m-titre').textContent = g.nom; $('m-sous').textContent = g.sous; $('m-suivant').textContent = 'Suivant : ' + n[1].toLowerCase(); $('m-suivant').href = '#mouvements-' + n[0];
  liste(); filtre(); change = true; cadre(true); S.eclaire(new THREE.Vector3(0, Math.min(g.vue[3], 1.1), 0), 1.45, g.haut || 1.25);
}
/** Vue d'ensemble : le corps et son matériel restent visibles du début à la fin du geste. */
function cadre(vole) {
  const [W, H] = S.fenetre(), L = [], l = W > H * .9 ? .66 : .3, ajoute = (o, x, y, z) => L.push(sq.point(o, new THREE.Vector3(x, y, z), new THREE.Vector3()));
  for (let i = 0; i < 8; i++) { const p = g.f(i / 8, sq); sq.pose(p); for (const n of sq.noms) if (!/^(ij|gr|tl)/.test(n)) { const c = sq.centre(n); ajoute(n, c.x, c.y, c.z); } ajoute('crane', 0, 1.707, -.02); ajoute('crane', 0, 1.6, .1); for (const c of ['l', 'r']) { const m = sq.centre('p3d.' + c); ajoute('p3d.' + c, m.x, m.y - .03, m.z); const o = sq.centre('ort.' + c), t = sq.centre('pied.' + c); ajoute('ort.' + c, o.x, 0, o.z + .06); ajoute('pied.' + c, t.x, 0, t.z - .05); } const b = p.barre || p.barreT || p.barreB; if (b) { const v = new THREE.Vector3(0, ...b); if (!p.barre) sq.point(p.barreT ? 'thorax' : 'bassin', v, v); for (const s of [-l, l]) for (const h of [-.21, .21]) L.push(new THREE.Vector3(s, v.y + h, v.z), new THREE.Vector3(s, v.y, v.z + h)); } }
  for (const k of g.decor) if (/^(caisse|marche|banc)/.test(k)) { const { min: a, max: b } = new THREE.Box3().setFromObject(objets[k]); for (const x of [a.x, b.x]) for (const y of [a.y, b.y]) for (const z of [a.z, b.z]) L.push(new THREE.Vector3(x, y, z)); }
  const c = S.cadreSur(L, g.vue[0], g.vue[1], .86, W < 640 ? 56 : 0); if (vole) S.vole(c.pos, c.but, .9); change = true;
}
// ------------------------------------------------------------------ pose : calculée une fois par instant, puis relue
const vq = new THREE.Vector3(), qq = new THREE.Quaternion();
function calcule(i) {
  if (cache.ok[i]) return; const p = g.f(i / N, sq); sq.pose(p); let o = i * sq.dq.length * 4; for (const v of sq.dq) { cache.dq[o++] = v.x; cache.dq[o++] = v.y; cache.dq[o++] = v.z; cache.dq[o++] = v.w; }
  g.decor.forEach((k, j) => { vq.set(0, 0, 0); qq.identity(); if (k === 'barre') { if (p.barre) vq.set(0, ...p.barre); else { const os = p.barreT ? 'thorax' : 'bassin'; sq.point(os, vq.set(0, ...(p.barreT || p.barreB)), vq); qq.copy(sq.q[sq.ix[os]]); } } else if (k.startsWith('haltere')) { const c = k.slice(-1), r = mainRep[c]; sq.point('main.' + c, r.p, vq); qq.copy(sq.q[sq.ix['main.' + c]]).multiply(r.q); } cache.ob.set([vq.x, vq.y, vq.z, qq.x, qq.y, qq.z, qq.w], (i * g.decor.length + j) * 7); });
  cache.ok[i] = 1; cache.n++;
}
function montre(u) {
  const x = u * N, a = Math.floor(x) % N, b = (a + 1) % N, k = x - Math.floor(x); calcule(a); calcule(b); const L = sq.dq.length, D = cache.dq;
  for (let i = 0; i < L; i += 2) {
    const p = (a * L + i) * 4, q = (b * L + i) * 4, s = k, m = 1 - k;
    for (let j = 0; j < 2; j++) sq.dq[i + j].set(D[p + j * 4] * m + D[q + j * 4] * s, D[p + j * 4 + 1] * m + D[q + j * 4 + 1] * s, D[p + j * 4 + 2] * m + D[q + j * 4 + 2] * s, D[p + j * 4 + 3] * m + D[q + j * 4 + 3] * s);
    sq.dq[i].normalize();
  }
  g.decor.forEach((n, j) => { const o = objets[n], p = (a * g.decor.length + j) * 7, q = (b * g.decor.length + j) * 7, O = cache.ob; o.position.set(O[p], O[p + 1], O[p + 2]).lerp(vq.set(O[q], O[q + 1], O[q + 2]), k); o.quaternion.set(O[p + 3], O[p + 4], O[p + 5], O[p + 6]).slerp(qq.set(O[q + 3], O[q + 4], O[q + 5], O[q + 6]), k); });
  if (g.tapis) plancher.material.userData.def.value = u * g.duree * g.tapis;
}
// ------------------------------------------------------------------ effort musculaire
const DEB = .42, doux = (u, a, l = .03) => lisse((u - a) / l + .5);
export function niveau(m, k, u, cote = 'l') {
  const s = m.act[k] ?? m.stab[k]; if (s === undefined) return 0; if (typeof s === 'function') return m.lateral === 'cote' ? s(u, cote) : s(m.lateral && cote === 'r' ? u + .5 : u); if (m.fixe) return s[0] * (.95 + .05 * Math.sin(u * 25));
  const p = u < DEB ? lisse(u / DEB) : u < .48 ? 1 : u < .94 ? 1 - lisse((u - .48) / .46) : 0, mont = m.sens === -1 ? 0 : 1, c = mix(mont, 1 - mont, doux(u, .46)) , cc = mix(c, mont, doux(u, .985)), f = m.stab[k] ? 1 : (m.forme || (q => .42 + .58 * Math.min(1, q * 2.4)))(m.sens === -1 && !m.forme ? Math.max(p, .25) : p);
  return (s[1] + (s[0] - s[1]) * cc) * f;
}
const mix = (a, b, k) => a + (b - a) * k, coul = v => v < .04 ? '#b9b6b4' : `rgb(${(v < .5 ? [mix(236, 240, v * 2), mix(186, 92, v * 2), mix(60, 26, v * 2)] : [mix(240, 212, v * 2 - 1), mix(92, 13, v * 2 - 1), mix(26, 13, v * 2 - 1)]).map(Math.round)})`;
const mot = v => v < .12 ? 'très faible' : v < .35 ? 'faible' : v < .66 ? 'modérée' : 'forte';
let rangs = [];
function liste() {
  const pics = k => { let a = 0; for (let i = 0; i < 40; i++) a = Math.max(a, niveau(g, k, i / 40), g.lateral ? niveau(g, k, i / 40, 'r') : 0); return a; }, ul = $('liste-muscles'); rangs = []; ul.replaceChildren();
  for (const [t, o] of [['Ils font le mouvement', g.act], ['Ils stabilisent', g.stab]]) {
    const h = document.createElement('li'); h.innerHTML = `<h2>${t}</h2>`; ul.append(h);
    for (const [k, p] of Object.keys(o).map(k => [k, pics(k)]).sort((a, b) => b[1] - a[1])) {
      const li = document.createElement('li'), b = document.createElement('button'); b.type = 'button'; b.className = 'mu'; b.dataset.k = k; b.setAttribute('aria-pressed', 'false'); b.title = 'Voir ce muscle seul sur le squelette';
      b.innerHTML = `<span>${GROUPES[k][0]}</span><em>${mot(p)}</em>` + (g.alterne ? '<span class="jauges"><small>G</small><span class="jauge"><i></i></span><small>D</small><span class="jauge"><i></i></span></span>' : '<span class="jauge"><i></i></span>'); b.onclick = () => { seul = seul === k ? null : k; filtre(); }; li.append(b); ul.append(li); rangs.push({ k, i: [...b.querySelectorAll('.jauge i')], b });
    }
  }
  $('m-pourquoi').innerHTML = `<h2>Pourquoi ces muscles ?</h2><p>${g.note}</p><p class="source">Couleurs relatives au geste affiché : rouge, le muscle le plus sollicité. Sources : ${g.sources.map(([n, d, l]) => l || d ? `<a href="${l || 'https://doi.org/' + d}" target="_blank" rel="noopener">${n}</a>` : n).join(', ')}.</p>`; phaseVue = null;
}
let phaseVue = null;
function filtre() {
  const act = new Set((seul ? [seul] : [...Object.keys(g.act), ...Object.keys(g.stab)]).flatMap(k => ids[k].t)), f = seul || seuls; $('seuls').setAttribute('aria-pressed', seuls); corps.majVisibles(f ? s => s.couche !== 'muscles' || act.has(s.id) : null); for (const r of rangs) r.b.setAttribute('aria-pressed', r.k === seul); change = true;
}
export function pas(dt) {
  if (joue) u = (u + dt * vit / g.duree) % 1; if (cache.n < N) { const t = performance.now(); for (let i = 0; i < N && performance.now() - t < 5; i++) calcule((Math.floor(u * N) + i) % N); change = true; }
  if (!joue && !change) return false; change = false; montre(u); S.ombres();
  const maj = performance.now() - dernier > 60; if (maj) dernier = performance.now();
  for (const r of rangs) { const a = niveau(g, r.k, u, 'l'), b = g.lateral ? niveau(g, r.k, u, 'r') : a; for (const i of ids[r.k].l) etat(i, 0, a); for (const i of ids[r.k].r) etat(i, 0, structures[i].cote === '' ? Math.max(a, b) : b); if (maj || !joue) r.i.forEach((x, j) => { const v = j ? b : r.i.length > 1 ? a : Math.max(a, b); x.style.transform = `scaleX(${Math.min(1, v).toFixed(3)})`; x.style.background = coul(v); }); }
  if (maj || !joue) { if (document.activeElement !== $('temps') || joue) $('temps').value = u * 1000; $('temps').style.setProperty('--v', u * 100 + '%'); let p = g.phases[0]; for (const x of g.phases) if (u >= x[0]) p = x; if (p !== phaseVue) { phaseVue = p; const b = document.createElement('b'); b.textContent = p[1]; $('legende').replaceChildren(b, p[2][0].toUpperCase() + p[2].slice(1)); } }
  return true;
}
export function clic(h) {
  if (!h) return; const s = structures[h.id]; if (s.couche !== 'muscles') return; const k = Object.keys(GROUPES).find(k => ids[k].t.includes(s.id)), r = rangs.find(r => r.k === k);
  if (r) { seul = seul === k ? null : k; filtre(); r.b.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } else avis(`${corps.nomComplet(s)} : peu ou pas sollicité dans ce mouvement.`);
}
