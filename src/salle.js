// La salle d'opération : patient installé, champ stérile, caméra, instrument tenu, fils et ligatures posés, sang.
import * as THREE from 'three';
import { structures } from './donnees.js';
import * as corps from './corps.js';
import * as S from './scene.js';
import * as C from './coupe.js';
import * as Ch from './chantier.js';
import * as I from './instruments.js';
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), YT = .80; const { clamp } = THREE.MathUtils;
export const decor = new THREE.Group(), objets = new THREE.Group(), poses = new THREE.Group(), guides = new THREE.Group(), liquides = new THREE.Group(), bulles = new THREE.Group(); objets.add(poses, guides, liquides, bulles);
export let champ = null; let sq, table = null, drap = null;
export const init = s => { sq = s; };
export const peau = () => structures.find(x => x.couche === 'peau' && x.nv > 5000 && !x.morceau);
export const idPeau = () => { const s = peau(); for (const p of Ch.E.pieces.values()) if (p.src === s.id) return p.id; return s.id; };
export const monde = p => Ch.monde(p, champ?.os ?? 0), mondeN = n => Ch.mondeN(n, champ?.os ?? 0), repos = p => Ch.repos(p, champ?.os ?? 0), reposN = n => V().copy(n).applyQuaternion(sq.q[champ?.os ?? 0].clone().invert());
const masque = id => Ch.E.pieces.get(id)?.masque ?? Ch.E.masques.get(id) ?? 0;
/** Position affichée (salle) d'un point au repos d'une structure, écartement compris. bord : côté d'une coupe, ±(k + 1). */
export const vu = (p, id, bord = 0) => monde(C.deplace(p, masque(id), Ch.E.ops, bord));

export function entre() { S.scene.add(decor, objets, Ch.groupe); decor.add(table ||= I.table(YT)); }
export function sort() { S.scene.remove(decor, objets, Ch.groupe); range(); }
export function range() { for (const g of [poses, guides, liquides, bulles]) vide(g); if (drap) { decor.remove(drap); drap = null; } champ = null; tiens(null); flaques.clear(); gouttes = null; }
export function vide(g) { for (const o of [...g.children]) { g.remove(o); o.traverse(x => x.geometry?.dispose()); } }

// ------------------------------------------------------------------ patient
/** position : dos ou ventre ; tete : rotation de la tête (degrés, positif vers la gauche du patient). */
export function installe(position = 'dos', tete = 0) {
  sq.pose({ bassin: { rot: position === 'ventre' ? [90, 180, 0] : [-90, 0, 0], pos: [0, 0, 0] }, cou: [0, tete, 0] });
  const p = peau(), P = corps.pieces.peau.m.geometry.attributes.position.array, q = V(); let y = 9; for (let i = p.v0; i < p.v0 + p.nv; i += 7) { q.fromArray(P, i * 3); if (q.y > .3 && q.y < 1.45) y = Math.min(y, Ch.monde(q, 0).y); }
  sq.decale(0, YT - y + .002, -Ch.monde(V(0, .87, 0), 0).z);
}
/** Sommets de la peau dans la salle, autour de c : sert à poser le champ stérile. */
export function peauMonde(c, r) { const p = peau(), g = corps.pieces.peau.m.geometry.attributes, P = g.position.array, O = g.aOs.array, W = g.aPoids.array, K = g.aCentre, v = V(), k = V(), o = V(), w = [0, 0, 0, 0], L = []; for (let i = p.v0; i < p.v0 + p.nv; i++) { for (let j = 0; j < 4; j++) w[j] = W[i * 4 + j] / 255; sq.deforme(v.fromArray(P, i * 3), k.fromBufferAttribute(K, i), O.subarray(i * 4, i * 4 + 4), w, o); if (Math.abs(o.x - c.x) < r && Math.abs(o.z - c.z) < r) L.push(o.x, o.y, o.z); } return L; }
/** Point de la peau (repos) en face de p, dans la direction n. */
export function surPeau(p, n, filtre = x => x.couche === 'peau') { const o = p.clone().addScaledVector(n, .12), h = Ch.sonde(p, .2, filtre).perce(o, n.clone().negate(), .3)[0]; return h ? o.addScaledVector(n, -h[0]) : p.clone(); }
/** Projette une ligne brisée sur la première structure rencontrée. */
export function projette(points, n, filtre, pas = .003) {
  const c = V(); for (const p of points) c.addScaledVector(p, 1 / points.length); let r = .05; for (const p of points) r = Math.max(r, p.distanceTo(c) + .05); const so = Ch.sonde(c, r + .06, filtre), L = [], d = n.clone().normalize();
  for (let i = 0; i + 1 < points.length; i++) { const m = Math.max(1, Math.round(points[i].distanceTo(points[i + 1]) / pas)); for (let j = i ? 1 : 0; j <= m; j++) { const o = points[i].clone().lerp(points[i + 1], j / m).addScaledVector(d, .06), h = so.perce(o, d.clone().negate(), .16)[0]; if (h) L.push(o.addScaledVector(d, -h[0])); } } return L;
}
const tab = id => { const pc = Ch.E.pieces.get(id), st = structures[id], g = pc ? null : corps.pieces[st.couche].m.geometry.attributes; return pc ? { P: pc.p.pos, N: pc.p.nor, O: pc.p.os, B: pc.p.bone, a: 0, b: pc.p.n, k: 1 } : { P: g.position.array, N: g.normal.array, O: g.aOs.array, a: st.v0, b: st.v0 + st.nv, k: 1 / 32767 }; };
export const sommets = tab;
export function normaleEn(id, p, vers) { const { P, N, a, b, k } = tab(id), n = V(), L = []; let r = 4e-4; for (let t = 0; t < 3 && L.length < 4; t++, r *= 6) { L.length = 0; for (let i = a; i < b; i++) { const d = (P[i * 3] - p.x) ** 2 + (P[i * 3 + 1] - p.y) ** 2 + (P[i * 3 + 2] - p.z) ** 2; if (d < r) L.push([d, i]); } } L.sort((x, y) => x[0] - y[0]); for (const [d, i] of L.slice(0, 14)) { const m = V(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]).multiplyScalar(k); if (vers && m.dot(vers) < 0) m.negate(); n.addScaledVector(m, 1 / (d * 1e4 + .05)); } return n.length() < 1e-6 ? (vers?.clone() || V(0, 0, 1)) : n.normalize(); }
export function osDe(id, p) { const { P, O, B, a, b } = tab(id); if (!O) return B || 0; let d = 9, o = 0; for (let i = a; i < b; i += 2) { const e = (P[i * 3] - p.x) ** 2 + (P[i * 3 + 1] - p.y) ** 2 + (P[i * 3 + 2] - p.z) ** 2; if (e < d) { d = e; o = O[i * 4]; } } return o; }

// ------------------------------------------------------------------ champ opératoire et caméra
/** f : c (repos), n, u (axe long), a × b (demi-fenêtre), d (distance de la caméra), r (rayon affiché), haut (vers le haut de l'écran). */
export function ouvreChamp(f, vole = true) {
  champ = { a: .075, b: .06, d: .42, az: 0, el: 62, r: .22, ...f, n: f.n.clone().normalize() }; champ.c = surPeau(f.c, champ.n); champ.os = osDe(peau().id, champ.c); if (sq.noms[champ.os] !== 'crane') champ.os = 0;
  Ch.zone(champ.c, champ.r, champ.sans); if (drap) { decor.remove(drap); vide(drap); drap = null; } if (champ.drap !== false) montreDrap(true); S.eclaire(monde(champ.c), champ.rl || .34, 2.1, champ.lum ?? .7); if (vole) cadre();
}
const axe = () => mondeN(champ.u || V(0, 1, 0)).setY(0).normalize();
/** Fenêtre adaptée au membre : elle s'arrête là où la peau plonge. Rend le centre (repos) et les demi-longueurs, long du corps et travers. */
export function fenetre(p, n0, a, b, creux = .030) {
  champ = null; const m = monde(p), u = mondeN(V(0, 1, 0)).setY(0).normalize(), t = V(-u.z, 0, u.x), N = reposN(V(0, 1, 0)), so = Ch.sonde(p, .22, x => x.couche === 'peau'), haut = q => { const o = repos(q.clone().setY(m.y + .16)), h = so.perce(o, N.clone().negate(), .32)[0]; return h ? m.y + .16 - h[0] : -1; };
  const y0 = haut(m), q0 = mondeN(n0), pente = d => -q0.dot(d) / Math.max(.45, q0.y), loin = (d, max) => { const k = pente(d); let y = y0; for (let x = .006; x <= max; x += .006) { const z = haut(m.clone().addScaledVector(d, x)); if (z < y0 + k * x - creux || z < y - .0115 || z > y + .0125) return Math.max(.010, x - .008); y = z; } return max; };   // la pente de la peau compte pour rien, seul le bord du membre arrête la fenêtre
  const [a1, a2, b1, b2] = [loin(u, a * 1.5), loin(u.clone().negate(), a * 1.5), loin(t, b * 1.5), loin(t.clone().negate(), b * 1.5)], serre = (x, y, r) => { const l = clamp((x + y) / 2, .026, r); return [clamp((x - y) / 2, -l * .5, l * .5) * (x < r || y < r ? 1 : 0), l]; }, [du, A] = serre(a1, a2, a), [dt, B] = serre(b1, b2, b), c = m.clone().addScaledVector(u, du).addScaledVector(t, dt), y = haut(c);
  return { fen: repos(c.setY(y < 0 ? m.y : y)), a: A, b: B, drap: A > .034 || B > .034 };   // trop de relief tout autour (oreille, mâchoire) : pas de drap
}
/** Triangles de la peau autour d'un point, dans la salle. */
const peauFine = (p, r) => { const T = Ch.sonde(p, r, x => x.couche === 'peau').T, L = new Float32Array(T.length), v = V(); for (let i = 0; i < T.length; i += 3) monde(v.fromArray(T, i)).toArray(L, i); return L; };
export function montreDrap(oui) { if (drap) { decor.remove(drap); vide(drap); drap = null; } if (oui && champ) { const c = monde(champ.fen || champ.c); decor.add(drap = I.champSterile(peauMonde(c, .72), c, axe(), champ.a, champ.b, YT, champ.ext, peauFine(champ.fen || champ.c, Math.hypot(champ.a, champ.b) + .06))); if (champ.sous) drap.add(I.drapPlat(c, YT)); } S.ombres(); S.redessine(3); return !!drap; }
export const drape = () => !!drap;
/** Vrai si un point de la salle est dans la fenêtre du champ stérile. */
export function dansFenetre(m) { if (!drap || !champ) return true; const c = monde(champ.fen || champ.c), u = axe(), x = (m.x - c.x) * u.x + (m.z - c.z) * u.z, z = -(m.x - c.x) * u.z + (m.z - c.z) * u.x; return Math.abs(x / (champ.a + .004)) ** 5 + Math.abs(z / (champ.b + .004)) ** 5 < 1; }
export function cadre(k = 1, t = .9, vers = null) {                // champ.dir : direction de la caméra (repos), sinon azimut et élévation
  const [L, H] = S.fenetre(), etroit = Math.max(.82, .74 * H / L);
  if (!champ) { S.vole(V(1.05 * etroit, YT + 1.25 * etroit, 1.25 * etroit), V(0, YT + .05, 0), t); return; }
  const c = monde(vers || champ.c), n = mondeN(champ.n), haut = champ.haut ? mondeN(champ.haut).setY(0).normalize() : V(0, 0, -1), e = champ.el * Math.PI / 180, dir = haut.clone().multiplyScalar(-Math.cos(e)).applyAxisAngle(V(0, 1, 0), champ.az * Math.PI / 180).add(V(0, Math.sin(e), 0)); if (champ.dir) dir.copy(mondeN(champ.dir)); else if (n.y < .75) dir.addScaledVector(n, .6);
  S.vole(c.clone().addScaledVector(dir.normalize(), champ.d * k * etroit), c.addScaledVector(n, -.012), t);
}
/** Rayon de la souris, en position de repos. */
export function rayon(x, y) { const o = S.cam.position.clone(), d = V(...S.ndc(x, y), .5).unproject(S.cam).sub(o).normalize(); return { o: repos(o), d: reposN(d), om: o, dm: d }; }
export function surPlan(x, y, p, n) { const { o, d } = rayon(x, y), k = d.dot(n); if (Math.abs(k) < 1e-4) return null; const t = p.clone().sub(o).dot(n) / k; return t > 0 ? o.addScaledVector(d, t) : null; }

export const camera = () => S.cam;

// ------------------------------------------------------------------ instrument tenu
const modeles = {}; let tenu = null, nomTenu = null; const INCL = { bistouri: [.6, .74, .16], trepan: [1, 0, 0], scie: [1, .16, .04], antisep: [.72, .7, .1], ecarteur: [1, 0, 0] };
export function tiens(nom) { if (tenu) objets.remove(tenu); nomTenu = nom; tenu = nom && I.FAB[nom] ? modeles[nom] ||= I.FAB[nom]() : null; if (tenu) { tenu.visible = false; objets.add(tenu); } }
/** Pose la pointe en m (salle), manche vers la main droite ; t : sens du geste. */
export function pose(m, n, t = null, recul = 0) {
  if (!tenu) return; const [a, b, c] = INCL[nomTenu] || [.66, .74, .12], q = S.cam.matrixWorld.elements, droite = V(q[0], q[1], q[2]), vers = V().subVectors(S.cam.position, m).normalize(), y = n.clone().multiplyScalar(a).addScaledVector(droite, b).addScaledVector(vers, c).normalize(), x = (t && t.lengthSq() > 1e-10 ? t.clone() : V(-q[4], -q[5], -q[6])).addScaledVector(y, 0); x.addScaledVector(y, -x.dot(y)); if (x.length() < 1e-5) x.copy(droite); x.normalize();
  tenu.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, V().crossVectors(x, y))); tenu.position.copy(m).addScaledVector(y, recul); tenu.scale.setScalar(clamp(S.cam.position.distanceTo(m) / .42, .8, 2.2)); tenu.visible = true; S.redessine();
}
export const cache = () => { if (tenu?.visible) { tenu.visible = false; S.redessine(); } };
export const ouvreTenu = k => { if (tenu) tenu.rotation.z += k; };

// ------------------------------------------------------------------ guides : ligne à suivre, points à viser
export function trace(points, n, mater = I.feutre, l = .0016, tirets = .0035) { const m = I.ruban(points.map(p => monde(p)), mondeN(n), l, mater, tirets); guides.add(m); S.redessine(); return m; }
const cible = new THREE.MeshBasicMaterial({ color: 0x0d6275, transparent: true, opacity: .9, depthTest: false });
export function anneau(m, n, r = .004) { const o = new THREE.Mesh(new THREE.TorusGeometry(r, Math.min(.0004, r * .11), 8, 48), cible); o.position.copy(m).addScaledVector(n, .001); o.quaternion.setFromUnitVectors(V(0, 0, 1), n); o.renderOrder = 9; guides.add(o); S.redessine(); return o; }

/** Nom flottant au-dessus d'un point. bref : disparaît tout seul. */
export function etiquette(m, texte, bref = false) {
  const c = document.createElement('canvas'), x = c.getContext('2d'), f = '620 32px Sofia, sans-serif'; x.font = f; const l = Math.ceil(x.measureText(texte).width) + 30, h = 48; c.width = l; c.height = h; x.font = f; x.fillStyle = '#f3f3f0'; x.fillRect(0, 0, l, h); x.fillStyle = '#000'; x.textBaseline = 'middle'; x.fillText(texte, 15, h / 2 + 1);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, sizeAttenuation: false, toneMapped: false })), k = .5 * 13 / Math.max(420, S.fenetre()[1]); s.scale.set(k * l / h * 2, k * 2, 1); s.center.set(.5, -.7); s.position.copy(m); s.renderOrder = 20;
  if (bref) { vide(bulles); bulles.add(s); setTimeout(() => { bulles.remove(s); t.dispose(); S.redessine(); }, 2600); } else guides.add(s); S.redessine(); return s;
}
/** Cercle pointillé posé sur la peau : zone à désinfecter. */
export function cercle(c, n, r) { const u = V(0, 1, 0).cross(n).length() > .2 ? V(0, 1, 0).cross(n).normalize() : V(1, 0, 0), v = n.clone().cross(u), so = Ch.sonde(c, r + .05, s => s.couche === 'peau'), P = []; for (let i = 0; i <= 72; i++) { const a = i / 72 * Math.PI * 2, o = c.clone().addScaledVector(u, Math.cos(a) * r).addScaledVector(v, Math.sin(a) * r).addScaledVector(n, .06), h = so.perce(o, n.clone().negate(), .16)[0]; if (h) P.push(o.addScaledVector(n, -h[0])); } if (P.length > 3) trace(P, n, I.repereM, .0012, .003); }

// ------------------------------------------------------------------ objets posés : reconstruits à partir de l'état du chantier, donc annulables
export const ecarteurs = new Map();                              // plaie -> 'farabeuf' | 'finochietto'
export function dresse() {
  vide(poses); const E = Ch.E;
  for (const f of E.fils) { const o = E.ops[f.k]; if (!o || E.pansement && o.tissu === 0) continue; if (f.acier && E.plaies.find(p => p.ops.includes(f.k))?.ops.some(k => E.ops[k]?.tissu !== 0 && k !== f.k && !E.ops[k]?.type && E.ops[k]?.w < .006)) continue; const g = (s, x) => vu(C.surTrace(o, s).addScaledVector(o.B, x), f.id, (x < 0 ? -1 : 1) * (f.k + 1)), n = mondeN(o.N); if (f.surjet) { const P = []; f.surjet.forEach(([s, x], i) => P.push(g(s, x).addScaledVector(n, i % 2 ? .0008 : .0014))); const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), P.length * 6, .00035, 6), I.filR); m.castShadow = true; poses.add(m); } else if (f.acier) poses.add(I.pointNoue(g(f.a[0], f.a[1]), g(f.b[0], f.b[1]), n, .0006, 'acier')); else poses.add(I.pointNoue(g(f.a[0], f.a[1]), g(f.b[0], f.b[1]), n, .00032, f.profond)); }
  for (const l of E.noeuds) { if (l.id != null && Ch.E.pieces.get(l.id)?.cache) continue; const a = vu(l.p, l.id), b = vu(l.p.clone().addScaledVector(l.axe, .002), l.id).sub(a).normalize(); poses.add(I.noeudRond(a, b, l.r)); }
  for (const m of E.marques) { const p = vu(m.p, m.id), n = mondeN(m.n); if (m.t === 'pique') { if (E.plaies.length && !E.plaies.some(q => q.n === 1 && E.n === 1)) continue; const o = new THREE.Mesh(new THREE.SphereGeometry(.0045, 20, 10, 0, 6.3, 0, 1.5), papule); o.scale.set(1, .28, 1); o.position.copy(p).addScaledVector(n, -.0004); o.quaternion.setFromUnitVectors(V(0, 1, 0), n); poses.add(o); const q = new THREE.Mesh(new THREE.SphereGeometry(.0005, 8, 6), I.trainee); q.position.copy(p).addScaledVector(n, .001); poses.add(q); } else if (m.t === 'brule') { const o = new THREE.Mesh(new THREE.SphereGeometry(.0008, 10, 8), I.brule); o.position.copy(p); o.scale.set(1, .45, 1); poses.add(o); } else if (m.objet) { const o = m.objet(monde, mondeN, p); if (o) poses.add(o); } }
  for (const [n, type] of ecarteurs) { const pl = E.plaies.find(p => p.n === n); if (!pl) continue; const k = pl.ops.find(k => E.ops[k] && !E.ops[k].type), o = E.ops[k]; if (!o || o.w < .0035) continue; const id = idDe(k); if (type === 'finochietto') { const c = monde(C.surTrace(o, 0, C.hauteur(o, 0) - .004)), w = Math.max(...pl.ops.map(q => E.ops[q]?.w || 0)); let h = -1; if (o.relief) for (let s = -.06; s < .13; s += .01) for (const f of [.002, .012]) for (const g of [-1, 1]) h = Math.max(h, C.relief(o.relief, s, g * (w + f))); poses.add(I.finochietto(c, mondeN(o.T), mondeN(o.B), mondeN(o.N), w, Math.max(.018, h - C.hauteur(o, 0) + .010))); continue; }
    for (const g of [-1, 1]) for (const s of o.H > .035 ? [-.4, .4] : [0]) { const p = vu(C.surTrace(o, s * o.H), id, g * (k + 1)), x = mondeN(o.B).multiplyScalar(g), y = mondeN(o.N), m = I.ecarteurF(); m.scale.setScalar(clamp(o.H / .030, .62, 1)); x.addScaledVector(y, .22).normalize(); y.addScaledVector(x, -y.dot(x)).normalize(); m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, V().crossVectors(x, y))); m.position.copy(p).addScaledVector(y, .0012); poses.add(m); } }
  if (E.pansement) poses.add(pansement(E.pansement)); S.ombres(); S.redessine(3);
}
export const idDe = k => { for (const p of Ch.E.pieces.values()) if (p.masque >> k & 1 && !p.cache) return p.id; return null; };
const papule = new THREE.MeshStandardMaterial({ color: 0xcb8650, roughness: .55 }), trame = (() => { const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = c.height = 64; x.fillStyle = '#d9d6cf'; x.fillRect(0, 0, 64, 64); for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { x.fillStyle = (i + j) % 2 ? '#fffdf8' : '#efece5'; if ((i + j) % 2) x.fillRect(i * 8, j * 8 + 1, 8, 6); else x.fillRect(i * 8 + 1, j * 8, 6, 8); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; })(), bande = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, map: trame, bumpMap: trame, bumpScale: 1.6, roughness: .95, side: THREE.DoubleSide }), colle = new THREE.MeshStandardMaterial({ color: 0xe7d6bd, roughness: .8, side: THREE.DoubleSide, transparent: true, opacity: .92 });
function pansement({ k }) {                                      // compresse puis film adhésif : la nappe suit la peau et s'enroule autour du membre
  const o = Ch.E.ops[k], g = new THREE.Group(), so = Ch.sonde(o.O, o.H + .1, x => x.couche === 'peau'), tombe = (q, n, m) => { const h = so.perce(q.clone().addScaledVector(n, m), n.clone().negate(), m * 2.6)[0]; return h ? q.clone().addScaledVector(n, m - h[0]) : null; };
  const nappe = (l, L, e, m) => {
    const a = 9, b = 30, P = [], J = [], U = [], w = 2 * a + 1; for (let j = 0; j <= b; j++) {
      const v = j / b * 2 - 1, c = tombe(o.O.clone().addScaledVector(o.T, v * L).addScaledVector(o.N, C.hauteur(o, 0)), o.N, .05) || C.surTrace(o, v * L), R = Array(w); R[a] = [c, o.N.clone()];
      for (const s of [-1, 1]) { let p = c, n = o.N.clone(), t = o.B.clone().multiplyScalar(s); for (let i = 1; i <= a; i++) { const q = tombe(p.clone().addScaledVector(t, l / a), n, .012) || p.clone().addScaledVector(t, l / a), d = q.clone().sub(p); d.addScaledVector(o.T, -d.dot(o.T)); if (d.lengthSq() > 1e-10) { d.normalize(); n = n.add(s > 0 ? o.T.clone().cross(d) : d.clone().cross(o.T)).normalize(); t = d; } R[a + s * i] = [q, n.clone()]; p = q; } }
      R.forEach(([q, n], i) => { const u = (i - a) / a, r = Math.min(1, (1 - Math.max(Math.abs(u), Math.abs(v))) * 6); P.push(...monde(q.clone().addScaledVector(n, .0005 + e * r)).toArray()); U.push(u * l / .0072, v * L / .0072); });
    }
    for (let j = 0; j < b; j++) for (let i = 0; i < w - 1; i++) { const p = j * w + i; J.push(p, p + 1, p + w, p + 1, p + w + 1, p + w); } const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); G.setIndex(J); G.computeVertexNormals(); const x = new THREE.Mesh(G, m); x.castShadow = x.receiveShadow = true; g.add(x);
  };
  nappe(.028, o.H + .026, .0007, colle); nappe(.014, o.H + .010, .0034, bande); return g;
}

// ------------------------------------------------------------------ sang : gouttes aux points qui saignent, flaque au fond de la plaie
let gouttes = null, battement = 0; const flaques = new Map();
export function sang(dt) {
  battement += dt; const E = Ch.E, L = E.saigne.filter(b => b.actif); if (!gouttes) { gouttes = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 10), I.sangM, 60); gouttes.frustumCulled = false; liquides.add(gouttes); } let n = 0; const M = new THREE.Matrix4(), Qi = new THREE.Quaternion(), pouls = .5 + .5 * Math.sin(battement * 7);
  for (const b of L) { if (n >= 60) break; const p = monde(Ch.affiche(b)), r = (b.gros ? .0030 : .0011) * (.85 + .3 * pouls * (b.gros ? 1.4 : 1)); M.compose(p, Qi, V(r, r * .42, r)); gouttes.setMatrixAt(n++, M); } gouttes.count = n; gouttes.instanceMatrix.needsUpdate = true;
  for (const pl of E.plaies) flaque(pl); for (const [k, m] of flaques) if (!E.plaies.some(p => p.n === k)) { liquides.remove(m); m.geometry.dispose(); flaques.delete(k); }
  return n > 0;
}
/** Liquide au fond d'un trou rond : le niveau baisse et s'éclaircit quand on aspire. */
function bassin(pl) {
  const b = pl.bassin; let m = flaques.get(pl.n); if (m && !m.userData.rond) { liquides.remove(m); m.geometry.dispose(); m = null; } if (!m) { m = new THREE.Mesh(new THREE.CircleGeometry(b.r, 40), new THREE.MeshPhysicalMaterial({ color: 0x1c0705, roughness: .30, specularIntensity: .35, clearcoat: .12, clearcoatRoughness: .2, envMapIntensity: .3 })); m.userData.rond = true; m.receiveShadow = true; m.frustumCulled = false; liquides.add(m); flaques.set(pl.n, m); }
  m.visible = pl.niveau > .02; m.position.copy(monde(b.c.clone().addScaledVector(b.n, b.de + (b.a - b.de) * pl.niveau))); m.quaternion.setFromUnitVectors(V(0, 0, 1), mondeN(b.n)); m.material.color.setRGB(.030 + .16 * (1 - pl.niveau), .007 + .014 * (1 - pl.niveau), .003 + .008 * (1 - pl.niveau));
}
function flaque(pl) {                                            // bande horizontale au fond de la plaie, les parois cachent ce qui dépasse
  if (pl.bassin) { bassin(pl); return; }
  const E = Ch.E, L = pl.ops.map(k => E.ops[k]).filter(o => o && !o.type), h = L[0]; let m = flaques.get(pl.n); if (!h || pl.niveau < .015 || h.w < .0012) { if (m) m.visible = false; return; }
  const cle = `${pl.niveau.toFixed(2)}|${h.w.toFixed(4)}|${L.length}`; if (m && m.userData.cle === cle) { m.visible = true; return; } const N = 28, P = [], J = [], f = Math.min(.05, L.reduce((a, o) => a + (o.fond || 0), 0)), o = L.at(-1).w > .002 && L.at(-1).H > h.H * .5 ? L.at(-1) : h; let yb = 1e9;
  for (let i = 0; i <= N; i++) yb = Math.min(yb, monde(C.surTrace(h, (i / N * 2 - 1) * h.H * .8, C.hauteur(h, 0) - f)).y); const y = yb + Math.max(.0012, pl.niveau * (f * .92 + .002));
  for (let i = 0; i <= N; i++) { const s = (i / N * 2 - 1) * h.H, u = i / N * (C.PROFIL - 1), pr = h.profil[Math.round(u)]; for (const g of [-1, 1]) { const p = monde(C.surTrace(h, s).addScaledVector(h.B, g * (h.w * pr * .985 + .0002))); P.push(p.x, y, p.z); } if (i) { const a = (i - 1) * 2; J.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } }
  if (!m) { m = new THREE.Mesh(new THREE.BufferGeometry(), I.flaqueM); m.frustumCulled = false; m.receiveShadow = true; liquides.add(m); flaques.set(pl.n, m); } m.geometry.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); m.geometry.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); m.geometry.setIndex(J); m.userData.cle = cle; m.visible = true;
}
