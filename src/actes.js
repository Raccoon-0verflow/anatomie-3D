// Les gestes appliqués au modèle. La souris et la démonstration « Montre-moi » passent toutes les deux par ici.
import * as THREE from 'three';
import { structures } from './donnees.js';
import * as corps from './corps.js';
import * as C from './coupe.js';
import * as Ch from './chantier.js';

import * as Sa from './salle.js';
const { V } = Sa, E = () => Ch.E, VAIS = s => ['arteres', 'veines', 'nerfs'].includes(s.couche), MOU = s => ['peau', 'muscles', 'fascias', 'organes', 'ligaments', 'cerveau'].includes(s.couche);
export const nom = id => corps.nomComplet(structures[id]), mm = x => (x * 1000).toFixed(0) + ' mm', cm = x => (x * 100).toFixed(1).replace('.', ',') + ' cm';
let dire = () => { }, signale = () => { }; export function branche(d, s) { dire = d; signale = s; }        // message à l'écran ; événement pour les étapes
const os = s => s.couche === 'os';

// ------------------------------------------------------------------ préparation
export function badigeonne(p, r = .022, v = .4) { if (Ch.peint(Sa.idPeau(), p, r, v)) signale('badigeon', { p }); }
export function pique(p, id) { if (structures[id].couche !== 'peau') { dire('L’anesthésique local s’injecte sous la peau, autour de la future incision.'); return false; } Ch.memorise('injection'); E().marques = [...E().marques, { t: 'pique', p: p.clone(), id, n: Sa.normaleEn(id, p, Sa.champ?.n) }]; Sa.dresse(); signale('pique', { p }); return true; }

// ------------------------------------------------------------------ couper
/** ids : structures visées. Coupe aussi les vaisseaux et nerfs que la lame traverse, sauf si `epargne`. */
export function incise(points, ids, normale, o = {}) {
  const mode = o.mode || 'bistouri', r0 = Ch.inciser({ points, ids, normale, mode, traverse: o.traverse, profondeur: o.profondeur, plaie: o.plaie, silencieux: o.sec, nu: o.nu });
  if (r0.erreur) { dire({ plein: 'Douze gestes sont déjà en cours. Referme une plaie ou annule un geste.', court: 'Trait trop court : fais au moins 6 mm.', rien: 'La lame n’a rien entamé : appuie sur le tissu à couper.' }[r0.erreur]); return null; }
  let touches = []; if (mode !== 'scie') touches = blesse(r0, mode, o.epargne); if (o.w) Ch.ecarter(r0.plaie, o.w); Sa.dresse();
  signale('incision', { ...r0, mode, points, ids, touches, long: r0.op.H * 2 }); return { ...r0, touches };
}
function blesse(r, mode, epargne) {
  const op = r.op, peau = op.tissu === 0, bas = peau ? Math.max(.002, (op.fond || .01) - .0045) : Math.min(.012, (op.fond || .002) + .0012), L = Ch.surLaLame(op, peau ? .001 : .0025, bas, VAIS).filter(x => !epargne || !epargne(structures[x.id])); if (mode === 'dissecteur') return [];
  const out = []; for (const x of L) { const p = C.surTrace(op, x.s, C.hauteur(op, x.s) + x.h), c = Ch.conduit(x.id, p, .006), s = structures[x.id]; out.push({ ...x, p, r: c?.r || .0008, src: s.src ?? s.id, nom: corps.nomComplet(s), couche: s.couche }); } if (!out.length) return out;
  recoupe(r, out); for (const x of out) if (x.couche !== 'nerfs') { const gros = x.r > .0011; for (const g of [-1, 1]) E().saigne.push({ k: r.k, s: x.s, g, h: -x.h, p: x.p.clone(), debit: gros ? (x.couche === 'arteres' ? 7 : 4) : 1.1, r: .001, actif: true, gros, vaisseau: x.src }); }
  return out;
}
/** Sépare les vaisseaux traversés dans le même emplacement que la coupe : leurs bouts suivent les berges. */
function recoupe(r, L) { for (const x of L) { const pc = Ch.piece(x.id), i = C.incise(pc.p, r.op, r.k, { dessus: .004, dessous: x.bas + .004, tissu: 3, large: .02, couleur: () => x.couche === 'nerfs' ? [214, 176, 86, 0] : [120, 14, 14, 0] }); if (!i) continue; pc.p = i.p; pc.masque |= 1 << r.k; const W = i.parois; if (W) { W.plus.bone = W.moins.bone = r.op.os; pc.parois = [...pc.parois, { k: r.k, p: W.plus }, { k: r.k, p: W.moins }]; } } Ch.sync(); }

/** Trait fait à la main : choisit le plan touché. H : [{ id, p }]. */
export function choisitPlan(H, mode) {
  const n = new Map(); for (const h of H) n.set(h.id, (n.get(h.id) || 0) + 1); const L = [...n].sort((a, b) => b[1] - a[1]), dur = L.filter(([i]) => os(structures[i])).reduce((s, x) => s + x[1], 0) / H.length;
  if (mode === 'scie') { const O = L.filter(([i, m]) => os(structures[i]) && m >= 2).map(x => x[0]); return O.length && dur > .5 ? { ids: O } : { refus: 'La scie ne sert que sur l’os. Dégage d’abord la peau et les muscles.' }; }
  if (dur > .5) return { refus: 'La lame glisse sur l’os : il faut la scie ou le trépan.' };
  const M = L.filter(([i]) => MOU(structures[i])); if (!M.length) { const v = L[0]; return v ? { seul: v[0] } : { refus: 'Rien à couper ici.' }; }
  const c0 = structures[M[0][0]].couche; return { ids: M.filter(([i, m], j) => !j || (m >= H.length * .18 && structures[i].couche === c0)).map(x => x[0]) };
}
/** Os : épaisseur, organe en dessous. */
export function sousPoint(p, n, r = .05) { const so = Ch.sonde(p, r + .06, () => true), o = p.clone().addScaledVector(n, .004), L = so.perce(o, n.clone().negate(), r + .01), out = [], ouvert = new Map(); for (const [d, i] of L) { if (ouvert.has(i)) { out.push({ id: i, de: ouvert.get(i) - .004, a: d - .004 }); ouvert.delete(i); } else ouvert.set(i, d); } for (const [i, d] of ouvert) { const plein = ['os', 'muscles', 'organes', 'cerveau'].includes(structures[i].couche) && r > .05 && d < r; out.push({ id: i, de: d - .004, a: plein ? r + .006 : d - .004, fond: plein }); } return out.sort((a, b) => a.de - b.de); }

// ------------------------------------------------------------------ écarter, tirer, retirer
export function ecarte(pl, w, type = 'farabeuf', fini = true) { Ch.ecarter(pl, w); if (w > .0035) Sa.ecarteurs.set(pl.n, type); else Sa.ecarteurs.delete(pl.n); if (fini) { Sa.dresse(); signale('ecarter', { pl, w: Ch.ouverture(pl) }); } }
export function relache(pl, w = .0035) { Sa.ecarteurs.delete(pl.n); for (const k of pl.ops) { const o = E().ops[k]; if (o && !o.type && !o.ferme) { o.w = Math.min(o.w, w); Ch.majOp(k); } } Sa.dresse(); }
/** Structures solidaires de celle qu'on saisit. */
const APPENDICE = /appendi|appendicular/i, CAECUM = /^Ascending colon|^(Free|Omental|Mesocolic) taenia/i, tousDe = re => structures.filter(x => !x.morceau && re.test(x.en) && x.couche !== 'insertions').map(x => x.id), LIES = [APPENDICE, new RegExp(CAECUM.source + '|' + APPENDICE.source, 'i')];
export function solidaires(id) { const s = structures[id], r = LIES.find(r => r.test(s.en)); if (!r) return [id]; return [...new Set([id, ...structures.filter(x => !x.morceau && r.test(x.en) && x.couche !== 'insertions').map(x => x.id)])]; }
/** Où va l'appendice quand on le sort par la plaie o0 : sa base au milieu de l'ouverture, son bout couché sur la peau, son artère dans l'axe de la plaie. */
export function sortie(o0) {
  const O = Ch.base0(), N = o0.N, plat = v => v.clone().addScaledVector(N, -v.dot(N)).normalize(), a = Ch.bout0().sub(O).normalize(), g = Math.sign(o0.T.y) || 1, but = C.surTrace(o0, -g * .26 * o0.H).addScaledVector(N, -.003), axe = N.clone().multiplyScalar(.42).addScaledVector(plat(a), .88).normalize();
  const Q0 = new THREE.Quaternion().setFromUnitVectors(a, axe), p0 = plat(V(0, 1, 0).applyQuaternion(Q0)), p1 = plat(o0.T.clone().multiplyScalar(g)), R = new THREE.Quaternion().setFromAxisAngle(N, Math.atan2(p0.clone().cross(p1).dot(N), p0.dot(p1))); return { O, a, T: but.clone().sub(O), Q: R.multiply(Q0), but };
}
export function saisit(id, p) {
  const s = structures[id], pc = E().pieces.get(id); if (s.couche === 'peau') { dire('La pince à disséquer saisit un organe, un vaisseau ou un morceau libre. Pour ouvrir la peau, prends l’écarteur.'); return null; } if (os(s) && !pc?.libre) { dire('Cet os est solidement attaché : la pince ne le bouge pas.'); return null; }
  if (pc?.libre && petit(pc)) { const k = Ch.tirer([id], p, 0); return k < 0 ? plein() : { k, id, libre: true, R: 0 }; }
  if ((APPENDICE.test(s.en) || CAECUM.test(s.en)) && s.couche !== 'peau') {   // l'appendice sort par la plaie, le cæcum suit
    const d = E().ops.findIndex(o => o?.type === 2 && o.T1); if (d >= 0) return { k: d, id, sortie: true, u0: E().ops[d].u, T0: V() }; const o0 = E().plaies.length && Ch.opsDe(E().plaies[0])[0]; if (o0 && o0.w > .006 && p.distanceTo(Ch.base0()) < .075 && o0.O.distanceTo(Ch.base0()) < .14) {
      const s = sortie(o0), k = Ch.sortir(tousDe(APPENDICE), s.O, s.T, s.Q, tousDe(CAECUM), { N: V(0, 1, 0), W: o0.N, axe: s.a }); return k < 0 ? plein() : { k, id, sortie: true, u0: 0 };
    }
  }
  const dep = E().ops.findIndex(o => o?.type === 1 && o.ids.includes(id) && o.R > 0); if (dep >= 0) return { k: dep, id, R: E().ops[dep].R, T0: E().ops[dep].T.clone() }; const R = s.couche === 'organes' || s.couche === 'fascias' ? .085 : .035, k = Ch.tirer(solidaires(id), p, R); return k < 0 ? plein() : { k, id, R };
}
const plein = () => { dire('Douze gestes sont déjà en cours. Referme une plaie ou annule un geste.'); return null; };
/** Un morceau détaché assez petit pour sortir en entier. */
const petit = pc => { const b = new THREE.Box3().setFromArray(pc.p.pos); return b.getSize(V()).length() < .16; };
export function tire(g, T, fini = false) { const o = E().ops[g.k], m = g.R ? g.R * .72 : 1; if (g.sortie) { Ch.avance(g.k, Math.max(0, Math.min(1, g.u0 + T.length() / .055))); if (fini) { Sa.dresse(); signale('tirer', { id: g.id, src: structures[g.id].src ?? g.id, T: o.T.clone(), k: g.k, u: o.u }); } return; } if (g.libre) { const b = E().ops.find(x => x?.type === 2 && E().pieces.get(g.id)?.masque >> E().ops.indexOf(x) & 1); if (b) T = T.clone().applyQuaternion(new THREE.Quaternion(...b.quat).invert()); } o.T.copy(T); if (o.T.length() > m) o.T.setLength(m); Ch.majOp(g.k); if (g.libre && fini && o.T.length() > .035) { Ch.retirer(g.id); Ch.libere(g.k); Sa.dresse(); dire(`${nom(g.id)} : pièce retirée.`, 'ok'); signale('retirer', { id: g.id, src: structures[g.id].src }); return; } if (fini) { Sa.dresse(); signale('tirer', { id: g.id, src: structures[g.id].src ?? g.id, T: o.T.clone(), k: g.k }); } }

// ------------------------------------------------------------------ vaisseaux et conduits
export function ligature(id, p) { const s = structures[id], c = Ch.conduit(id, p); if (!c || c.r > .009 || !['arteres', 'veines', 'organes', 'nerfs', 'fascias'].includes(s.couche)) { dire('Une ligature se pose sur un vaisseau ou un conduit fin (moins de 18 mm).'); return false; } if (s.couche === 'nerfs') { dire('Ne ligature jamais un nerf : il faut le protéger.', 'danger'); signale('erreur', { t: 'Ligature d’un nerf évitée' }); return false; } Ch.memorise('ligature'); { const r = Ch.pince(id, c.c, c.axe, c.r), n = E().pieces.has(id) ? id : Ch.pieceDe(id)[0].id; E().noeuds = [...E().noeuds, { p: c.c, axe: c.axe, r: r + .0003, id: n, src: s.src ?? id }]; } for (const b of E().saigne) if (b.actif && b.vaisseau === (s.src ?? id) && b.p.distanceTo(c.c) < .03) b.actif = false; Sa.dresse(); signale('ligature', { id, src: s.src ?? id, p: c.c }); return true; }
export function sectionne(id, p) {
  const s = structures[id], c = Ch.conduit(id, p, .008); if (!c || c.r > .0125) { dire('Trop large pour les ciseaux : prends le bistouri.'); return false; } const v = Sa.reposN(new THREE.Vector3().setFromMatrixColumn(Sa.camera().matrixWorld, 2)); let n = v.addScaledVector(c.axe, -v.dot(c.axe)); if (n.length() < .1) n = V(0, 0, 1).addScaledVector(c.axe, -c.axe.z); n.normalize(); const t = V().crossVectors(c.axe, n).normalize(), a = Math.max(.0044, c.r * 1.8 + .0015), h = c.r + .0004, P = [-1, -.5, 0, .5, 1].map(u => c.c.clone().addScaledVector(t, u * a).addScaledVector(n, h));
  const r = Ch.inciser({ points: P, ids: [id], normale: n, mode: 'ciseaux', traverse: true, silencieux: true, w: Math.min(.0022, c.r * .8 + .0005) }); if (r.erreur || !r.faits.length) { dire(r.erreur === 'plein' ? 'Douze gestes sont déjà en cours. Referme une plaie ou annule un geste.' : 'Les ciseaux ont glissé : vise le milieu du vaisseau.'); return false; }
  const src = s.src ?? id; let saigne = false; if (s.couche === 'arteres' || s.couche === 'veines') for (const g of [-1, 1]) { const lie = E().noeuds.some(l => l.src === src && Math.sign(l.p.clone().sub(c.c).dot(r.op.B)) === g && l.p.distanceTo(c.c) < .035); if (!lie) { saigne = true; E().saigne.push({ k: r.k, s: 0, g, h: 0, p: c.c.clone(), debit: s.couche === 'arteres' ? 6 : 3, r: .002, actif: true, gros: c.r > .0009, vaisseau: src }); } }
  Sa.dresse(); signale('section', { id, src, p: c.c, saigne, r: c.r, couche: s.couche, ...r }); return true;
}
// ------------------------------------------------------------------ sang
export function coagule(p) { const b = Ch.coagule(p, .008); if (!b) return false; if (b.gros && b.debit > 5) { b.actif = true; b.brule = false; dire('Artère trop grosse pour la coagulation : pose une ligature.', 'danger'); return false; } E().marques = [...E().marques, { t: 'brule', p: b.p.clone(), id: b.src ?? Sa.idDe(b.k), n: Sa.champ.n }]; Sa.dresse(); signale('coag', { reste: E().saigne.filter(x => x.actif).length }); return true; }
export function aspire(p, dt, r = .02) { Ch.essuie(p, r, Math.min(.6, dt * 5)); let m = 0; for (const pl of E().plaies) { const o = Ch.opsDe(pl)[0]; if (!o) continue; const d = C.dansOp(o, p); if (Math.abs(d.s) < o.H * 1.25 && Math.abs(d.f) < o.w + .03) { pl.niveau = Math.max(0, pl.niveau - dt * .9); m = Math.max(m, pl.niveau); } } signale('aspirer', { niveau: m }); }
export function essuie(p, r = .024) { Ch.essuie(p, r, .4); for (const pl of E().plaies) { const o = Ch.opsDe(pl)[0]; if (o && Math.abs(C.dansOp(o, p).s) < o.H * 1.2) pl.niveau = Math.max(0, pl.niveau - .04); } signale('essuyer', { p }); }

// ------------------------------------------------------------------ os
export function scie(points, ids, normale, o = {}) { return incise(points, ids, normale, { ...o, mode: 'scie', traverse: true }); }
export function perce(id, p, r = .0065) { const n = Sa.normaleEn(id, p, Sa.champ?.n), c = p.clone(), e = Ch.percer(id, c, n, r); if (!e) { dire('Le trépan n’a pas mordu : vise un os plat et dégagé.'); return null; } Ch.retirer(e.disque); Sa.dresse(); signale('percer', { ...e, c, n, r }); return { ...e, c, n, r }; }

// ------------------------------------------------------------------ recoudre
/** a, b : { s, f } dans le repère de la coupe k. */
export function suture(k, a, b, o = {}) {
  const op = E().ops[k], s = (a.s + b.s) / 2, da = Math.abs(a.f), db = Math.abs(b.f), mors = (da + db) / 2, avant = op.points || []; Ch.memorise('point de suture'); const op2 = E().ops[k] = { ...op, T: op.T, profil: op.profil.slice() }; const id = Sa.idDe(k), voisin = Math.min(...avant.map(x => Math.abs(x - s)), 9), q = { s, da, db, mors, voisin, angle: Math.atan2(Math.abs(a.s - b.s), da + db) * 57.3, asym: Math.abs(da - db) / Math.max(mors, .001) };
  E().fils = [...E().fils, { k, id, a: [a.s, a.f], b: [b.s, b.f], profond: op2.tissu !== 0, acier: o.acier, q }]; if (o.acier) { op2.points = [...avant, s]; const u = op2.points.length / (o.sur || 6); op2.w = o.w0 * (1 - u); op2.ferme = u >= 1; if (op2.ferme) op2.w = 0; for (const j of pousses(k)) { const x = E().ops[j]; x.w = Math.min(x.w, Math.max(op2.w, .014)); Ch.majOp(j); } Ch.majOp(k); } else { Ch.pointer(k, s, Math.max(.0075, mors * 1.7)); if (op2.ferme) ferme(k); }
  Sa.dresse(); signale('suture', { k, q, ferme: op2.ferme, n: op2.points.length }); return op2.ferme;
}
const pousses = k => { const pl = E().plaies.find(p => p.ops.includes(k)); return pl ? pl.ops.filter(j => j !== k && E().ops[j] && !E().ops[j].type && !E().ops[j].ferme) : []; };
export function ferme(k) { const o = E().ops[k]; o.ferme = true; o.w = 0; Ch.majOp(k); if (o.tissu === 0) for (const j of pousses(k)) { const x = E().ops[j]; x.w = Math.min(x.w, .0008); Ch.majOp(j); }   // peau refermée : les plans restés ouverts dessous se rapprochent
  for (const b of E().saigne) if (b.k === k && !b.gros) b.actif = false; const pl = E().plaies.find(p => p.ops.includes(k)); if (pl && o.tissu === 0) { pl.niveau = 0; Sa.ecarteurs.delete(pl.n); } }
/** Surjet : un seul fil ferme toute la longueur (plans profonds). */
export function surjet(k, mors = .005) { const op = E().ops[k]; Ch.memorise('surjet'); const o = E().ops[k] = { ...op, profil: new Float32Array(C.PROFIL), w: 0, ferme: true }, L = [], n = Math.max(4, Math.round(o.H * 2 / .007)); for (let i = 0; i <= n; i++) { const s = (i / n * 2 - 1) * o.H * .94; L.push([s, i % 2 ? mors : -mors]); } E().fils = [...E().fils, { k, id: Sa.idDe(k), surjet: L, profond: true }]; ferme(k); Ch.majOp(k); Sa.dresse(); signale('suture', { k, ferme: true, surjet: true, n: 1 }); }
export function panse(k) { Ch.memorise('pansement'); E().pansement = { k }; Sa.dresse(); signale('panser', { k }); }
/** Coupe ouverte la plus proche d'un point, parmi celles qui touchent la structure. */
export function coupeProche(id, p) { const m = E().pieces.get(id)?.masque || 0; let k = -1, d = .02; E().ops.forEach((o, i) => { if (!o || o.type || o.ferme || !(m >> i & 1)) return; const x = C.dansOp(o, p), e = Math.max(Math.abs(x.f), Math.abs(x.s) - o.H + .005); if (e < d && Math.abs(x.h) < .03) { d = e; k = i; } }); return k; }
export function plaieProche(p, marge = .035) { return Ch.plaieA(p, marge); }

