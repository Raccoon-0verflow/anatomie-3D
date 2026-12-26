// Le champ opératoire : structures détachées du corps, plaies ouvertes, sang, fils, annulation. Aucune interface ici.
import * as THREE from 'three';
import { structures, etat, etatBrut } from './donnees.js';
import * as corps from './corps.js';
import * as mat from './matieres.js';
import * as C from './coupe.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), borne = THREE.MathUtils.clamp;
export const groupe = new THREE.Group(); groupe.name = 'chantier';
export const E = { ops: Array(C.SLOTS).fill(null), pieces: new Map(), masques: new Map(), plaies: [], saigne: [], fils: [], noeuds: [], marques: [], pansement: null, n: 0, plafond: 1 };   // plafond : niveau que le sang ne dépasse pas
let sq, base = 0, matParoi = null, mailles = new Map(), champ = { c: V(), r: .25 }; const histo = [];
const MOU = ['peau', 'muscles', 'fascias', 'organes', 'arteres', 'veines', 'nerfs', 'ligaments', 'cerveau'], vaisseau = s => s.couche === 'arteres' || s.couche === 'veines';

// ------------------------------------------------------------------ zone utile : seules les structures proches du champ sont dessinées
const boules = [];                                               // centre et rayon de chaque structure, au repos
function boule(s) { if (boules[s.id]) return boules[s.id]; const P = corps.pieces[s.couche].m.geometry.attributes.position.array, b = new THREE.Box3(), v = V(); for (let i = s.v0, p = Math.max(1, s.nv / 400 | 0); i < s.v0 + s.nv; i += p) b.expandByPoint(v.fromArray(P, i * 3)); return boules[s.id] = b.getBoundingSphere(new THREE.Sphere()); }
const index0 = {};
export function zone(c, r = .25, sans = null) {                               // restreint l'affichage des couches profondes à une boule autour du champ
  champ = { c: c?.clone(), r }; for (const [k, p] of Object.entries(corps.pieces)) {
    const g = p.m.geometry; index0[k] ||= g.index; if (!c || k === 'peau') { g.setIndex(index0[k]); continue; }
    const L = structures.slice(0, base).filter(s => s.couche === k && !sans?.test(s.en) && boule(s).center.distanceTo(c) < r + boule(s).radius); let n = 0; for (const s of L) n += s.ni; const I = new Uint32Array(n); let q = 0; for (const s of L) { I.set(index0[k].array.subarray(s.i0, s.i0 + s.ni), q); q += s.ni; }
    if (g.index !== index0[k]) g.index.array = new Uint32Array(0); g.setIndex(new THREE.BufferAttribute(I, 1));
  }
}
export const indexDe = c => index0[c] || corps.pieces[c].m.geometry.index;

export function init(squelette) { sq = squelette; }
export function ouvre() { base = structures.length; matParoi ||= mat.paroi(); mat.commun.uChir.value = 1; mat.commun.uGonfle.value = 0; vide(); }
export function ferme() { vide(); zone(null); structures.length = base; mat.commun.uChir.value = 0; mat.commun.uGonfle.value = 1; }
export function vide() {
  Object.assign(E, { ops: Array(C.SLOTS).fill(null), pieces: new Map(), masques: new Map(), plaies: [], saigne: [], fils: [], noeuds: [], marques: [], pansement: null, n: 0 }); histo.length = 0; sync(); for (let i = base; i < structures.length; i++) { etat(i, 1, 0); etat(i, 2, 0); etatBrut(i, 0, 0); etatBrut(i, 3, 0); } if (base) structures.length = base;
}
// ------------------------------------------------------------------ annulation
const copieOps = () => E.ops.map(o => o && { ...o, T: o.T.clone(), profil: o.profil.slice(), quat: [...o.quat] });
export const extra = { lit: () => null, ecrit: () => { } };         // état des étapes, annulé avec les gestes
export function memorise(nom = '') { histo.push({ nom, x: extra.lit(), ops: copieOps(), pieces: new Map([...E.pieces].map(([k, p]) => [k, { ...p, parois: [...p.parois] }])), masques: new Map(E.masques), plaies: E.plaies.map(p => ({ ...p, ops: [...p.ops] })), saigne: E.saigne.map(s => ({ ...s })), fils: [...E.fils], noeuds: [...E.noeuds], marques: [...E.marques], pansement: E.pansement }); if (histo.length > 40) histo.shift(); }
export const annulable = () => histo.length > 0;
export function annule() { const h = histo.pop(); if (!h) return null; const { nom, x, ...r } = h; Object.assign(E, r); sync(); extra.ecrit(x); return nom || 'geste'; }
export const oublie = () => histo.pop();

// ------------------------------------------------------------------ maillages
function maille(id, p, mater, rang) {
  const g = new THREE.BufferGeometry(), n = p.n, a = (k, v, d, norm) => g.setAttribute(k, new THREE.BufferAttribute(v, d, norm));
  a('position', p.pos, 3); a('normal', p.nor, 3); a('aAux', p.aux, 4, true); a('aBord', p.bord, 2); a('aId', new Uint16Array(n).fill(id), 1); if (p.fib) a('aFibre', p.fib, 3); if (p.coul) a('aCoul', p.coul, 3, true);
  if (p.os) { a('aOs', p.os, 4); a('aPoids', p.poids, 4, true); a('aCentre', p.centre, 3); } else { a('aOs', new Uint8Array(n * 4).fill(p.bone || 0), 4); a('aPoids', new Uint8Array(n * 4).map((_, i) => i % 4 ? 0 : 255), 4, true); a('aCentre', new Float32Array(n * 3), 3); }
  if (rang) a('aChoc', new Uint8Array(n * 4).map((_, i) => i % 4 === 3 ? rang : 0), 4);
  g.setIndex(new THREE.BufferAttribute(p.idx, 1)); g.boundingSphere = new THREE.Sphere(V(0, .8, 0), 2); const m = new THREE.Mesh(g, mater); m.frustumCulled = false; m.matrixAutoUpdate = false; m.castShadow = m.receiveShadow = true; m.customDepthMaterial = corps.matOmbres(); m.userData.p = p; return m;
}
const masqueGPU = (id, m) => { etatBrut(id, 0, m & 255); etatBrut(id, 3, m >> 8); };        // opérations 0 à 7 dans R, 8 à 11 dans A
/** Met les maillages, les numéros et les masques en accord avec l'état E. */
export function sync() {
  const vus = new Set(), srcs = new Set();
  for (const pc of E.pieces.values()) { if (pc.src != null) srcs.add(pc.src); for (const [p, w] of [[pc.p, false], ...pc.parois.map(x => [x.p, true])]) { vus.add(p); if (!mailles.has(p)) { const m = maille(pc.id, p, w ? matParoi : corps.matieres[pc.couche], pc.rang); m.name = (w ? 'paroi ' : '') + pc.en; mailles.set(p, m); groupe.add(m); } mailles.get(p).visible = !pc.cache; } etat(pc.id, 1, pc.cache ? 0 : 1); masqueGPU(pc.id, pc.masque); }
  for (const [p, m] of mailles) if (!vus.has(p)) { groupe.remove(m); m.geometry.dispose(); mailles.delete(p); }
  for (let i = base; i < structures.length; i++) if (!E.pieces.has(i)) etat(i, 1, 0);
  for (let i = 0; i < base; i++) masqueGPU(i, E.masques.get(i) || 0);
  for (const s of srcs) etat(s, 1, 0); for (const s of sources) if (!srcs.has(s)) etat(s, 1, 1); sources = srcs; for (let k = 0; k < C.SLOTS; k++) mat.ecrisOp(k, E.ops[k]);
}
let sources = new Set();
export const visibles = () => [...mailles.values()].filter(m => m.visible);
export const majOp = k => mat.ecrisOp(k, E.ops[k]);
/** Pièce autonome d'une structure du corps (créée à la première coupe). */
export function piece(id) {
  if (E.pieces.has(id)) return E.pieces.get(id); const s = structures[id], deja = [...E.pieces.values()].find(p => p.src === id); if (deja) return deja;
  const g = corps.pieces[s.couche].m.geometry, g0 = { attributes: g.attributes, index: indexDe(s.couche) }, ch = g.attributes.aChoc, p = { src: id, en: s.en, couche: s.couche, cote: s.cote, p: C.extrait(s, g0), parois: [], masque: E.masques.get(id) || 0, rang: ch ? ch.array[s.v0 * 4 + 3] : 0 };
  p.p.aux = p.p.aux.slice(); p.p.pos = p.p.pos.slice(); return inscrit(p);
}
function inscrit(p) { const s = structures[p.src] || p; if (structures.length > 4090) throw new Error('trop de morceaux'); p.id = structures.length; structures.push({ id: p.id, nom: s.nom, en: s.en, couche: s.couche, cote: s.cote, src: p.src, morceau: true }); E.pieces.set(p.id, p); return p; }
export const source = id => structures[id]?.src ?? id;

// ------------------------------------------------------------------ rayons : profondeur des tissus sous un point (position de repos)
export function sonde(c, r, filtre) {
  const so = new C.Sonde(), faits = new Set(); for (const p of E.pieces.values()) { faits.add(p.src); if (!p.cache && filtre(structures[p.id])) so.ajoute(p.p.pos, p.p.idx, 0, p.p.idx.length, p.id, c, r); }
  for (let i = 0; i < base; i++) { const s = structures[i]; if (s.couche === 'insertions' || faits.has(i) || !filtre(s)) continue; const b = boule(s); if (b.center.distanceTo(c) > r + b.radius) continue; so.ajoute(corps.pieces[s.couche].m.geometry.attributes.position.array, indexDe(s.couche).array, s.i0, s.i0 + s.ni, i, c, r); }
  return so;
}
/** Os du squelette qui porte le tissu autour de p. */
export function attache(pc, p) { if (!pc.p.os) return pc.p.bone || 0; let d = 9, b = 0; const v = V(); for (let i = 0; i < pc.p.n; i += 3) { const e = v.fromArray(pc.p.pos, i * 3).distanceToSquared(p); if (e < d) { d = e; b = pc.p.os[i * 4]; } } return b; }
/** Position au repos -> position affichée, pour un os donné. */
export const monde = (p, os = 0) => V().copy(p).applyQuaternion(sq.q[os]).add(sq.t[os]);
export const mondeN = (n, os = 0) => V().copy(n).applyQuaternion(sq.q[os]);
export const repos = (p, os = 0) => V().copy(p).sub(sq.t[os]).applyQuaternion(sq.q[os].clone().invert());

// ------------------------------------------------------------------ incision
const TISSU = { peau: 0, muscles: 1, os: 2 }, PAROI = {
  0: (u, H) => u < .0013 ? [222, 150, 132, 0] : u < .002 ? [235, 190, 150, .4] : [230, 180, 90, 1], 1: () => [128, 22, 18, 0], 2: (u, H) => [220, 200, 160, Math.min(u, H - u) < .0013 ? 0 : 1], 3: () => [205, 190, 175, 0] };
export const libre = () => E.ops.findIndex(o => !o);
/** Coupe ids le long des points (repos). mode : bistouri, dissocie, scie. Renvoie ce qui a été fait. */
export function inciser({ points, ids, normale, mode = 'bistouri', plaie = null, w = .0008, profondeur = null, traverse = false, aussi = [], silencieux = false, nu = false }) {
  const k = libre(); if (k < 0) return { erreur: 'plein' }; memorise('incision'); const op = C.repere(points, normale), faits = []; if (op.H < .003) { histo.pop(); return { erreur: 'court' }; }
  op.R = Math.max(.03, op.H * .7); op.mode = mode; E.n++; const milieu = C.surTrace(op, 0), pl0 = plaie && E.plaies.find(p => p.n === plaie.n) || plaieA(milieu), r0 = pl0 && E.ops[pl0.ops[0]]?.relief; if (r0 && mode !== 'ciseaux') op.relief = r0; else if (mode !== 'ciseaux') { const S = op.H * 1.35, F = Math.max(.055, op.H * 1.5), sp = sonde(op.O, Math.hypot(S, F) + .03, s => s.couche === 'peau'), bas = op.N.clone().negate(); op.relief = C.releve(op, (x, y) => { const h = sp.perce(op.O.clone().addScaledVector(op.T, x).addScaledVector(op.B, y).addScaledVector(op.N, .075), bas, .2)[0]; return h ? .075 - h[0] : null; }); }
  const so = sonde(milieu, op.H + .06, s => s.couche !== 'peau' && !['arteres', 'veines', 'nerfs'].includes(s.couche));
  for (const id of [...ids, ...aussi.map(v => v.id)]) {
    const pc = piece(id), vais = aussi.find(v => v.id === id), T = TISSU[pc.couche] ?? 3, moi = sonde(milieu, op.H + .05, s => s.id === pc.id), prof = [], ep = []; op.os ??= attache(pc, milieu);
    for (let i = 0; i <= 16; i++) { const s = (i / 8 - 1) * op.H, o = C.surTrace(op, s).addScaledVector(op.N, .006), d = op.N.clone().negate(), L = moi.perce(o, d, .12), a = L[0]?.[0]; ep.push(a === undefined ? null : L[1] ? L[1][0] - a : 0); if (T === 0) { const q = so.perce(o, d, .12).find(x => a === undefined || x[0] > a); prof.push(q && a !== undefined ? q[0] - a : null); } }
    const med = L => { const x = L.filter(v => v !== null).sort((a, b) => a - b); return x[x.length >> 1] ?? .006; }, o = { dessus: .012, couleur: PAROI[T], tissu: T, plein: T === 2, large: .035, fin: Math.min(.0022, op.H * .13) }, e = med(ep);
    if (vais) { o.dessous = vais.bas + .004; o.dessus = .004; }
    else if (T === 0) { const m = med(prof), P = prof.map(v => borne(v ?? m, .002, m * 1.6 + .004)); for (let i = 0; i < 2; i++) for (let j = 1; j < 16; j++) P[j] = (P[j - 1] + 2 * P[j] + P[j + 1]) / 4; o.fond = x => { const u = borne((x / op.H + 1) * 8, 0, 15.999), i = u | 0; return P[i] + (P[i + 1] - P[i]) * (u - i) + .0035; }; o.dessous = .02; op.fond = Math.max(...P); }
    else if (e < .0004) { o.fond = () => .0009; o.dessous = .008; op.fond = .001; }                     // feuillet sans épaisseur
    else if (profondeur || (!traverse && T !== 2 && e > .024)) { const d = profondeur || .009; o.fond = () => d; o.fixe = true; o.dessous = .004; op.fond = d; } // coupe partielle : sillon
    else { o.dessous = Math.max(...ep.filter(v => v !== null), .002) + .012; op.fond = e; }
    if (mode === 'ciseaux') { const R = Math.max(.0006, ...ep.filter(v => v !== null)) / 2, tube = pc.couche === 'organes'; o.pas = R / 5; o.couleur = (u, H, x) => { const d = Math.hypot(x, u - H / 2) / R; return pc.couche === 'nerfs' ? [214, 176, 86, 0] : d < (tube ? .3 : .55) ? [70, 8, 8, 0] : d < .72 ? [176, 74, 66, 0] : tube ? [206, 136, 118, 0] : [190, 120, 108, 0]; }; }   // section d'un conduit : lumière au centre, paroi autour
    const r = C.incise(pc.p, op, k, o); if (!r) { if (!pc.masque && !pc.parois.length) E.pieces.delete(pc.id); continue; }
    pc.p = r.p; pc.masque |= 1 << k; const W = !nu && r.parois && [r.parois.plus, r.parois.moins]; if (W) for (const x of W) x.bone = op.os;
    const deux = vais || traverse || T === 2 || mode === 'ciseaux' || !o.fixe ? C.separe(pc.p, k, op) : null;
    if (deux) { pc.p = deux[0]; const b = inscrit({ ...pc, p: deux[1], parois: [] }); if (W) { pc.parois = [...pc.parois, { k, p: W[0] }]; b.parois = [{ k, p: W[1] }]; } op.separe = true; detache(pc, b, k); faits.push({ id: pc.id, autre: b.id, src: pc.src, long: r.long, vaisseau: !!vais }); }
    else { if (W) pc.parois = [...pc.parois, { k, p: W[0] }, { k, p: W[1] }]; faits.push({ id: pc.id, src: pc.src, long: r.long, partielle: !!o.fixe }); }
    if (!vais) { op.tissu ??= T; op.couche ??= pc.couche; op.src ??= pc.src; }
  }
  if (!faits.length) { histo.pop(); sync(); return { erreur: 'rien' }; }
  op.w = w; op.d1 = Math.max(.006, op.fond || .01); op.enfonce = op.tissu === 0 ? 0 : .04; E.ops[k] = op; let pl = pl0; if (!pl) E.plaies.push(pl = { n: E.n, ops: [], niveau: 0, fond: 0 }); suitPeau(op, E.ops[pl.ops[0]]); pl.ops.push(k); op.plaie = pl.n;
  if (!silencieux && mode === 'bistouri' && op.tissu !== 2) saigner(op, k, op.tissu === 0 ? 1 : op.tissu === 1 ? 1.4 : .25); teinter(k, mode === 'bistouri' ? .5 : .12); sync(); return { k, op, faits, plaie: pl };
}
/** Un plan profond ne s'ouvre pas là où la peau reste fermée : il ressortirait à travers. */
function suitPeau(op, peau) { if (!peau || peau.tissu !== 0 || op.tissu === 0) return; const n = op.profil.length; op.profil = op.profil.map((v, i) => { const u = C.dansOp(peau, C.surTrace(op, (i / (n - 1) * 2 - 1) * op.H)).s / peau.H; return v * Math.min(1, Math.max(0, 1 - u * u) * 1.15); }); op.lentille = op.profil.slice(); }
/** Après une coupe complète : quel morceau ne tient plus à rien ? Un segment entre deux coupes, ou le bout d'un organe en cul-de-sac (appendice). */
let racine = null;
function detache(a, b, k) {
  const g = structures[a.src] || a; if (/appendi/i.test(g.en) && a.couche !== 'os') { const r = racine ||= base0(), d = [a, b].map(x => C.centre(x.p).distanceTo(r)); (d[0] > d[1] ? a : b).libre = true; (d[0] > d[1] ? b : a).libre = false; return; }
  for (const x of [a, b]) { const m = new Set(); for (let i = 0; i < x.p.bord.length; i++) { const v = Math.abs(x.p.bord[i]); if (v && v <= C.SLOTS && (v === k + 1 || E.ops[v - 1]?.separe)) m.add(v); } x.libre = m.size > 1; }
}
/** Jonction entre l'appendice et le caecum (position de repos). */
export function bout0() { const A = structures.find(s => s.en === 'Vermiform appendix'), P = corps.pieces[A.couche].m.geometry.attributes.position.array, b = base0(), v = V(), m = V(); let d = 0; for (let i = A.v0; i < A.v0 + A.nv; i++) { const e = v.fromArray(P, i * 3).distanceToSquared(b); if (e > d) { d = e; m.copy(v); } } return m; }
let base_ = null; export const base0 = () => base_ ||= cherche0(); function cherche0() { const A = structures.find(s => s.en === 'Vermiform appendix'), B = structures.filter(s => /^(Ascending colon|Caecum|Cecum)/i.test(s.en)), P = corps.pieces[A.couche].m.geometry.attributes.position.array, a = V(), b = V(), m = V(); let d = 9; for (const s of B) for (let j = s.v0; j < s.v0 + s.nv; j += 2) { b.fromArray(P, j * 3); for (let i = A.v0; i < A.v0 + A.nv; i += 3) { const e = a.fromArray(P, i * 3).distanceToSquared(b); if (e < d) { d = e; m.copy(a); } } } return m; }
/** Plaie dont le tracé passe près de p. */
export function plaieA(p, marge = .012) { let m = null, d = 1; for (const pl of E.plaies) for (const k of pl.ops) { const o = E.ops[k]; if (!o || o.type) continue; const { s, f, h } = C.dansOp(o, p), e = Math.hypot(Math.max(0, Math.abs(f) - o.w), Math.max(0, Math.abs(s) - o.H)); if (e < marge && e < d && h > -.09) { d = e; m = pl; } } return m; }
export const opsDe = pl => pl.ops.map(k => E.ops[k]).filter(Boolean);
/** Écarte la plaie : la peau s'ouvre de w, chaque plan profond un peu moins, pour qu'on les voie en gradins. */
export function ecarter(pl, w) { const L = pl.ops.filter(k => E.ops[k] && !E.ops[k].type && !E.ops[k].ferme); L.forEach((k, i) => { const o = E.ops[k], max = (o.wmax ?? Math.min(.055, o.H * (o.tissu === 0 ? .62 : .72))); o.w = Math.min(max, Math.max(.0006, w * (o.garde ?? Math.pow(.86, i)))); o.R = Math.max(o.Rmin || .03, o.w * 4.2, o.H * .7); majOp(k); }); suivre(); }
/** Un tendon ou un nerf que l'écarteur emmène avec la berge : il se déplace de T quand la coupe `avec` s'ouvre de a à b. */
export function accompagne(ids, O, R, T, avec, a, b) { const k = tirer(ids, O, R); if (k < 0) return; histo.pop(); E.ops[k].suit = { T: T.clone(), avec, a, b }; suivre(); }
export function suivre() { for (let k = 0; k < C.SLOTS; k++) { const s = E.ops[k]?.suit; if (!s) continue; const o = E.ops[s.avec], u = !o || o.ferme ? 0 : borne((o.w - s.a) / (s.b - s.a), 0, 1); E.ops[k].T.copy(s.T).multiplyScalar(u * u * (3 - 2 * u)); majOp(k); } }
export const maxi = pl => Math.max(.001, ...pl.ops.map(k => E.ops[k]).filter(o => o && !o.type && !o.ferme).map(o => o.wmax ?? Math.min(.055, o.H * (o.tissu === 0 ? .62 : .72))));
export const ouverture = pl => Math.max(0, ...pl.ops.map(k => E.ops[k]).filter(o => o && !o.type).map(o => o.w));

// ------------------------------------------------------------------ sang : points qui saignent, parois tachées, flaque
let graine = 7; const alea = () => (graine = graine * 16807 % 2147483647) / 2147483647;
function saigner(op, k, q) { const n = Math.max(1, Math.round(op.H * 2 / .014 * Math.min(1, q))); for (let i = 0; i < n; i++) { const s = ((i + .2 + .6 * alea()) / n * 2 - 1) * op.H * .85, g = alea() < .5 ? -1 : 1, h = op.tissu === 0 ? .002 + alea() * Math.min(.0055, .5 * (op.fond || .006)) : .001 + alea() * .4 * Math.min(op.fond || .004, .008); E.saigne.push({ k, s, g, h, debit: (.35 + .65 * alea()) * q, r: .001, actif: true, p: C.surTrace(op, s, C.hauteur(op, s) - h) }); } }
export function hemorragie(p, k, debit = 6, src = null) { E.saigne.push({ k, s: 0, g: 1, h: 0, p: p.clone(), debit, r: .002, actif: true, gros: true, src }); }
/** Tache les sommets proches de la coupe k (bords et parois). */
function teinter(k, v) { for (const pc of E.pieces.values()) { if (!(pc.masque >> k & 1)) continue; for (const p of [pc.p, ...pc.parois.filter(x => x.k === k).map(x => x.p)]) { let t = false; for (let i = 0; i < p.n; i++) if (Math.abs(p.bord[i * 2]) === k + 1 || Math.abs(p.bord[i * 2 + 1]) === k + 1) { const h = Math.sin(p.pos[i * 3] * 900 + p.pos[i * 3 + 1] * 1300 + p.pos[i * 3 + 2] * 700) * .5 + .5, x = v * 255 * (.25 + .75 * h); if (p.aux[i * 4 + 3] < x) { p.aux[i * 4 + 3] = x; t = true; } } if (t) majAux(p); } } }
const majAux = p => { const m = mailles.get(p); if (m) m.geometry.attributes.aAux.needsUpdate = true; };
export const majTache = majAux;
let horloge = 0;
export function coule(dt) {                                      // renvoie true si quelque chose a changé
  let bouge = false; horloge += dt; const tour = horloge > .15; if (tour) horloge = 0;
  for (const b of E.saigne) { if (!b.actif) continue; const o = E.ops[b.k], pl = E.plaies.find(p => p.ops.includes(b.k)); b.r = Math.min(b.gros ? .03 : .008, b.r + dt * .0011 * Math.min(4, b.debit) / (1 + b.r * 160)); if (pl) pl.niveau = Math.max(pl.niveau, Math.min(E.plafond, pl.niveau + dt * b.debit * (o?.w > .002 ? .006 : .002))); if (tour) { tache(b); bouge = true; } }
  return bouge;
}
function tache(b) { const v = V(); for (const pc of E.pieces.values()) { if (!(pc.masque >> b.k & 1)) continue; for (const p of [pc.p, ...pc.parois.map(x => x.p)]) { let t = false; if (!p.boule) { const s = new THREE.Box3().setFromArray(p.pos).getBoundingSphere(new THREE.Sphere()); p.boule = s; } if (p.boule.center.distanceTo(b.p) > p.boule.radius + b.r) continue; const P = p.pos, r2 = b.r * b.r, x0 = b.p.x, y0 = b.p.y, z0 = b.p.z; for (let i = 0; i < p.n; i++) { const x = P[i * 3] - x0, y = P[i * 3 + 1] - y0, z = P[i * 3 + 2] - z0, d = x * x + y * y + z * z; if (d < r2) { const a = 255 * Math.min(1, 1.5 * (1 - d / r2)); if (p.aux[i * 4 + 3] < a) { p.aux[i * 4 + 3] = a; t = true; } } } if (t) majAux(p); } } }
/** Essuie le sang autour d'un point. */
export function essuie(p, r, f = .25) { for (const pc of E.pieces.values()) for (const q of [pc.p, ...pc.parois.map(x => x.p)]) { let t = false; const P = q.pos; for (let i = 0; i < q.n; i++) if (q.aux[i * 4 + 3] > 4) { const d = Math.hypot(P[i * 3] - p.x, P[i * 3 + 1] - p.y, P[i * 3 + 2] - p.z); if (d < r) { q.aux[i * 4 + 3] *= 1 - f * (1 - d / r); t = true; } } if (t) majAux(q); } }
/** p : point touché, tel qu'affiché (repère de repos). La profondeur compte peu : la goutte est souvent au fond de la fente. */
export function coagule(p, r = .009) { let m = null, d = r; for (const b of E.saigne) if (b.actif) { const v = affiche(b).sub(p), o = E.ops[b.k]; if (o) v.addScaledVector(o.N, -.8 * v.dot(o.N)); const e = v.length(); if (e < d) { d = e; m = b; } } if (m) { m.actif = false; m.brule = true; } return m; }
/** Où se trouve un point qui saigne une fois la plaie ouverte (repos + écartement). */
export function affiche(b) { return b.src != null ? C.deplace(b.p, E.pieces.get(b.src)?.masque ?? E.masques.get(b.src) ?? 0, E.ops, b.bord || 0) : E.ops[b.k] ? C.deplace(b.p, 1 << b.k, E.ops, b.g * (b.k + 1)) : b.p; }
// ------------------------------------------------------------------ fermeture
/** Pose un point en s : la plaie se referme autour de lui. */
export function pointer(k, s, portee = .012) { const o = E.ops[k], u0 = s / o.H; (o.points ||= []); o.points = [...o.points, s]; const p = o.profil.slice(); for (let i = 0; i < p.length; i++) { const u = i / (p.length - 1) * 2 - 1, d = Math.abs(u - u0) * o.H; p[i] = Math.min(p[i], (o.lentille || C.lentille())[i] * Math.min(1, Math.max(0, (d / portee) ** 1.6))); } o.profil = p; o.ferme = Math.max(...p) < .16; majOp(k); return o.ferme; }

// ------------------------------------------------------------------ autres opérations
/** Ajoute des sommets autour de c : la peinture (antiseptique, sang) devient fine. */
export function affine(id, c, r, pas) { const pc = piece(id); pc.p = C.raffine(pc.p, (x, y, z) => { const d = Math.hypot(x - c.x, y - c.y, z - c.z); return d < r ? pas : d < r + .03 ? pas + (d - r) * .6 : 9; }, 4); sync(); return pc; }
/** Vaisseaux et nerfs traversés par la lame entre haut et bas (hauteurs par rapport au tracé). */
export function surLaLame(op, haut, bas, filtre) {
  const c = C.surTrace(op, 0, C.hauteur(op, 0) - bas / 2), R = op.H + bas, out = [], v = [0, 1, 2].map(() => [0, 0, 0]);
  const essai = (P, I, a, b, id) => { const w = [0, 0, 0]; let n = 0; for (let i = a; i < b; i += 3) { let pos = false, neg = false, ok = true; for (let j = 0; j < 3; j++) { const q = I[i + j] * 3, x = P[q] - op.O.x, y = P[q + 1] - op.O.y, z = P[q + 2] - op.O.z, s = x * op.T.x + y * op.T.y + z * op.T.z; if (Math.abs(s) > op.H) { ok = false; break; } const f = x * op.B.x + y * op.B.y + z * op.B.z - C.lateral(op, s), h = x * op.N.x + y * op.N.y + z * op.N.z - C.hauteur(op, s); if (h > haut || h < -bas) { ok = false; break; } if (f > 0) pos = true; else neg = true; v[j][0] = s; v[j][1] = h; } if (ok && pos && neg) { w[0] += v[0][0]; w[1] += v[0][1]; n++; } } if (n) out.push({ id, s: w[0] / n, h: w[1] / n, bas }); };
  const faits = new Set(); for (const p of E.pieces.values()) { faits.add(p.src); if (!p.cache && filtre(structures[p.id])) essai(p.p.pos, p.p.idx, 0, p.p.idx.length, p.id); }
  for (let i = 0; i < base; i++) { const s = structures[i]; if (faits.has(i) || !filtre(s) || boule(s).center.distanceTo(c) > R + boule(s).radius) continue; essai(corps.pieces[s.couche].m.geometry.attributes.position.array, indexDe(s.couche).array, s.i0, s.i0 + s.ni, i); }
  return out;
}
/** Centre, axe et rayon d'un vaisseau ou d'un conduit autour de p. */
export function conduit(id, p, r = .009, encore = true) {
  const pc = E.pieces.get(id), st = structures[id], P = pc ? pc.p.pos : corps.pieces[st.couche].m.geometry.attributes.position.array, a = pc ? 0 : st.v0, b = pc ? pc.p.n : st.v0 + st.nv, L = [], v = V(); for (let t = 0; t < 4 && L.length < 24; t++, r *= 1.5) { L.length = 0; for (let i = a; i < b; i++) if (v.fromArray(P, i * 3).distanceToSquared(p) < r * r) L.push(v.clone()); } if (L.length < 6) return null;
  let c = V(), axe = V(); for (const q of L) c.addScaledVector(q, 1 / L.length); const M = [0, 0, 0, 0, 0, 0]; for (const q of L) { const x = q.x - c.x, y = q.y - c.y, z = q.z - c.z; M[0] += x * x; M[1] += x * y; M[2] += x * z; M[3] += y * y; M[4] += y * z; M[5] += z * z; } axe.set(.5, .6, .62); for (let i = 0; i < 40; i++) axe.set(M[0] * axe.x + M[1] * axe.y + M[2] * axe.z, M[1] * axe.x + M[3] * axe.y + M[4] * axe.z, M[2] * axe.x + M[4] * axe.y + M[5] * axe.z).normalize();
  const t0 = p.clone().sub(c).dot(axe), pres = L.filter(q => Math.abs(q.clone().sub(c).dot(axe) - t0) < r * .35), X = pres.length > 5 ? pres : L, k = V(); for (const q of X) k.addScaledVector(q, 1 / X.length); k.addScaledVector(axe, p.clone().sub(k).dot(axe)); let m = 0; for (const q of X) { const d = q.clone().sub(k); m += d.addScaledVector(axe, -d.dot(axe)).length() / X.length; } if (encore && m > r * .36) return conduit(id, p, m * 3.3, false) || { c: k, axe, r: m }; return { c: k, axe, r: m };   // gros conduit : il faut regarder plus loin pour trouver son axe
}
export const pieceDe = id => [...E.pieces.values()].filter(p => p.src === id || p.id === id);
/** Un fil serré pince le conduit autour de c. Renvoie le rayon sous le fil. */
export function pince(id, c, axe, r, serre = .55) {
  const pc = piece(id), l = Math.max(.0011, r * .55); pc.p = C.raffine(pc.p, (x, y, z) => { const d = Math.hypot(x - c.x, y - c.y, z - c.z); return d < r * 2.6 + .003 ? Math.max(.0006, r * .3) : 9; }, 4);
  const P = pc.p.pos.slice(), v = V(); for (let i = 0; i < pc.p.n; i++) { v.fromArray(P, i * 3).sub(c); const s = v.dot(axe); if (Math.abs(s) > l * 3 || v.length() > r * 3 + l * 3) continue; const f = 1 - (1 - serre) * Math.exp(-(s * s) / (l * l)); v.addScaledVector(axe, -s).multiplyScalar(f).addScaledVector(axe, s).add(c).toArray(P, i * 3); } pc.p = pc.p.avec({ pos: P }); sync(); return r * serre;
}
export function masquer(id, k) { const L = pieceDe(id); if (L.length) for (const p of L) p.masque |= 1 << k; else E.masques.set(id, (E.masques.get(id) || 0) | 1 << k); }
/** Tire un organe : tout ce qui est à moins de R du point saisi suit, de moins en moins. R = 0 : la pièce entière se déplace. */
export function tirer(ids, O, R) { const k = libre(); if (k < 0) return -1; memorise('traction'); E.ops[k] = { type: 1, O: O.clone(), T: V(), N: V(0, 0, 1), B: V(1, 0, 0), H: 1, w: 0, R, leve: 0, q: [0, 0, 0], c: [0, 0, 0, 0], d0: 0, d1: 1, mini: 1, plat: 0, profil: C.lentille(), quat: [0, 0, 0, 1], ids }; for (const id of ids) { const L = E.pieces.has(id) ? [E.pieces.get(id)] : pieceDe(id); if (L.length) for (const p of L) p.masque |= 1 << k; else E.masques.set(id, (E.masques.get(id) || 0) | 1 << k); } sync(); return k; }
/** Sort un organe par la plaie : il se déplace de T1 et tourne de Q1 autour de O à mesure que u va de 0 à 1. Son pédicule (côté N, au-delà de 14 mm) replonge vers le fond, W = dehors.
 *  avec : l'organe auquel il tient, qui monte avec lui, vidé (plus petit), et reste attaché plus haut. axe : ce qui est du côté négatif de O est caché dans l'autre organe et disparaît. */
export function sortir(ids, O, T1, Q1, avec, { N, W, axe }) {
  if (E.ops.filter(o => !o).length < 2) return -1; memorise('traction'); for (const i of ids) { const pc = piece(i), P = pc.p.pos, J = [], h = q => (P[q * 3] - O.x) * axe.x + (P[q * 3 + 1] - O.y) * axe.y + (P[q * 3 + 2] - O.z) * axe.z; if (/appendix$/.test(pc.en) && !/^Meso/.test(pc.en)) { for (let q = 0; q < pc.p.idx.length; q += 3) { const [a, b, c] = [pc.p.idx[q], pc.p.idx[q + 1], pc.p.idx[q + 2]]; if (Math.max(h(a), h(b), h(c)) > -.004) J.push(a, b, c); } pc.p = C.compacte(pc.p.avec({ idx: Uint32Array.from(J) })); } }
  const k = tirer(ids, O, 0), o = E.ops[k]; histo.pop(); Object.assign(o, { type: 2, T1, Q1, N: N.clone(), B: W.clone(), d0: .014, d1: 0, plat: 2 }); o.lien = tirer(avec, O, 0); histo.pop(); Object.assign(E.ops[o.lien], { type: 2, N: N.clone(), d0: 0, d1: .075, plat: 1 }); avance(k, 0); return k;
}
export function avance(k, u) { const o = E.ops[k], q = new THREE.Quaternion().slerp(o.Q1, u * u * (3 - 2 * u)); o.u = u; o.T.copy(o.T1).multiplyScalar(u); o.quat = q.toArray(); o.d1 = .9 * u; majOp(k); const l = E.ops[o.lien]; if (l) { l.T.copy(o.T); l.leve = -.40 * u; majOp(o.lien); } }
export function retirer(id) { const p = E.pieces.get(id) || piece(id); p.cache = true; sync(); }
/** Rend un emplacement libre : la coupe ou la traction k disparaît, les tissus reprennent leur place. */
export function libere(k) { E.ops[k] = null; for (const p of E.pieces.values()) p.masque &= ~(1 << k); for (const [id, m] of E.masques) E.masques.set(id, m & ~(1 << k)); for (const pl of E.plaies) pl.ops = pl.ops.filter(x => x !== k); E.plaies = E.plaies.filter(p => p.ops.length); E.fils = E.fils.filter(f => f.k !== k); E.saigne = E.saigne.filter(b => b.k !== k || b.src != null); sync(); }
/** Morceau ajouté au modèle (dure-mère, caillot). */
export function ajoute(o) { const pc = inscrit({ src: null, cote: '', parois: [], masque: 0, rang: 0, ...o }); sync(); return pc; }
export function percer(id, c, axe, r) { memorise('trou de trépan'); const pc = piece(id), bone = attache(pc, c), e = C.perce(pc.p, c, axe, r, 40, { couleur: PAROI[2], profond: .02, dessus: .01 }); if (!e) { histo.pop(); return null; } pc.p = e.p; if (e.paroi) { e.paroi.bone = bone; pc.parois = [...pc.parois, { k: 40, p: e.paroi }]; } if (e.paroiDisque) e.paroiDisque.bone = bone; const d = inscrit({ ...pc, p: e.disque, parois: e.paroiDisque ? [{ k: 40, p: e.paroiDisque }] : [], libre: true }); sync(); return { id: pc.id, disque: d.id }; }
/** Peint l'antiseptique (canal z). Renvoie true si quelque chose a changé. */
export function peint(id, p, r, v = .5) { const q = piece(id).p, P = q.pos; let t = false; for (let i = 0; i < q.n; i++) { const d = Math.hypot(P[i * 3] - p.x, P[i * 3 + 1] - p.y, P[i * 3 + 2] - p.z); if (d < r) { const a = Math.min(255, q.aux[i * 4 + 2] + 255 * v * (1 - (d / r) ** 3)); if (a > q.aux[i * 4 + 2] + 1) { q.aux[i * 4 + 2] = a; t = true; } } } if (t) majAux(q); return t; }
export function couverture(id, c, r) { const q = piece(id).p, P = q.pos; let n = 0, m = 0; for (let i = 0; i < q.n; i++) if (Math.hypot(P[i * 3] - c.x, P[i * 3 + 1] - c.y, P[i * 3 + 2] - c.z) < r) { n++; if (q.aux[i * 4 + 2] > 105) m++; } return n ? m / n : 0; }
