// Squelette : 71 os mobiles et 12 os virtuels pour les muscles tendus, cinématique inverse des bras et des jambes, export vers la carte graphique.
import * as THREE from 'three';
const { degToRad: rad, clamp } = THREE.MathUtils;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);

export class Squelette {
  constructor(rig) {
    this.noms = rig.os; this.ix = Object.fromEntries(rig.os.map((n, i) => [n, i])); this.par = rig.parents; const n = rig.os.length;
    this.c = []; this.a = [];
    for (const o of rig.os) { const p = rig.pivots[o.replace(/\.[lr]$/, '')], r = o.endsWith('.r'); this.c.push(V(...p.c).multiply(V(r ? -1 : 1, 1, 1))); this.a.push(r ? V(p.a[0], -p.a[1], -p.a[2]) : V(...p.a)); }
    this.q = Array.from({ length: n }, Q); this.t = Array.from({ length: n }, () => V());        // transformation globale : x' = q x + t
    this.dq = Array.from({ length: n * 2 }, () => new THREE.Vector4());
    this.uOs = { value: this.dq }; this.gl = rig.scapula; this.cordes = rig.cordes || {};
    // repère de la main au repos : direction des doigts et normale de la paume
    this.mainRepos = {}; for (const c of ['l', 'r']) { const g = c === 'l' ? 1 : -1, P = o => this.centre(o + '.' + c), f = P('p3p').clone().sub(P('main')).normalize(), lat = P('p2p').clone().sub(P('p5p')), n = lat.clone().cross(f).multiplyScalar(-g); if (n.z < 0) n.negate(); this.mainRepos[c] = base(f, n); }
    this.repos();
  }
  i(n) { return this.ix[n]; }
  point(n, p, out = V()) { const i = this.ix[n]; return out.copy(p).applyQuaternion(this.q[i]).add(this.t[i]); }
  centre(n) { return this.c[this.ix[n]]; }
  /** Place un os : rotation locale q autour de son centre, à la suite de son parent. */
  local(n, q) { const i = this.ix[n], p = this.par[i]; this.q[i].copy(this.q[p]).multiply(q); this.fixe(i, p); }
  global(n, q) { const i = this.ix[n]; this.q[i].copy(q); this.fixe(i, this.par[i]); }
  fixe(i, p) { const c = this.c[i], w = c.clone().applyQuaternion(this.q[p]).add(this.t[p]); this.t[i].copy(w).sub(c.clone().applyQuaternion(this.q[i])); }
  repos() { this.pose({}); }

  /** pose : angles anatomiques en degrés (voir mouvements.js) ; les champs absents valent 0. */
  pose(p) {
    const b = this.ix.bassin; const br = p.bassin?.rot || [0, 0, 0], bp = p.bassin?.pos || [0, 0, 0];
    this.q[b].copy(eul(br)); this.t[b].copy(this.c[b]).add(V(...bp)).sub(this.c[b].clone().applyQuaternion(this.q[b]));
    const lo = p.lombaire || [0, 0, 0], co = p.cou || [0, 0, 0];
    for (const o of ['L5', 'L4', 'L3', 'L2', 'L1', 'thorax']) this.local(o, eul(lo.map(x => x / 6)));
    for (const o of ['C7', 'C6', 'C5', 'C4', 'C3']) this.local(o, eul([co[0] / 9, co[1] / 12, co[2] / 8]));
    this.local('C2', eul([co[0] / 9, co[1] / 12, co[2] / 8])); this.local('C1', eul([co[0] / 9, co[1] / 2, co[2] / 8])); this.local('crane', eul([co[0] * 2 / 9, 0, co[2] / 8]));
    this.local('machoire', Q().setFromAxisAngle(X, rad(p.machoire || 0))); this.local('larynx', Q());
    for (const s of ['l', 'r']) { this.bras(s, p['bras_' + s] || p.bras || {}); this.jambe(s, p['jambe_' + s] || p.jambe || {}); }
    this.maj();
  }
  // --------------------------------------------------------------- membre supérieur
  bras(s, p) {
    const g = s === 'l' ? 1 : -1, T = this.ix.thorax, c = n => n + '.' + s;
    let el = p.epaule_elev || 0, pro = p.protraction || 0, cible = null; const rep = p.repere && this.ix[p.repere];
    const elevation = d => clamp((THREE.MathUtils.radToDeg(Math.acos(clamp(-d.y, -1, 1))) - 25) / 2.8, 0, 55) + (p.epaule_plus || 0);
    if (!p.main && p.epaule) el = elevation(V(0, -1, 0).applyQuaternion(this.angles(p.epaule, g)));
    for (let it = 0; it < (p.main ? 4 : 1); it++) {
      this.omoplate(s, el, pro);
      if (!p.main) break;
      const w = typeof p.main === 'function' ? p.main(this.point(c('scap'), this.centre(c('hum'))).multiply(V(g, 1, 1))) : p.main; cible = V(...w).multiply(V(g, 1, 1)); if (rep !== undefined) cible.applyQuaternion(this.q[rep]).add(this.t[rep]);
      this.brasIK(s, p, cible, g);
      // rythme scapulo-huméral : la scapula prend environ un tiers de l'élévation
      const d = this.point(c('hum'), this.centre(c('uln'))).sub(this.point(c('hum'), this.centre(c('hum')))).normalize().applyQuaternion(this.q[T].clone().invert());
      el = elevation(d);
    }
    if (!p.main) {
      (this.bilan ||= {})[s] = { coude: p.coude || 0, pron: p.pron || 0, ecart_mm: 0, poignet: 0 }; this.global(c('hum'), this.q[T].clone().multiply(this.angles(p.epaule, g)));                // angles donnés par rapport au thorax
      this.local(c('uln'), Q().setFromAxisAngle(this.a[this.i(c('uln'))], -rad(p.coude || 0))); this.local(c('rad'), Q().setFromAxisAngle(this.a[this.i(c('rad'))], rad(p.pron || 0)));
      this.local(c('main'), this.angles(p.poignet, g));
    }
    this.doigts(s, p.prise || 0, p.pouce ?? p.prise ?? 0);
  }
  /** La scapula tourne de `phi` degrés vers le haut et glisse sur les côtes : clavicule, bascule et rotation interne viennent d'une table calculée d'avance (champs.py). */
  omoplate(s, phi, pro) {
    const G = this.gl, m = (q) => s === 'l' ? q : q.set(q.x, -q.y, -q.z, q.w), ax = (a, d) => Q().setFromAxisAngle(a, rad(d)), T = this.q[this.ix.thorax], pl = (L, x) => { x = clamp(x, L[0], L[L.length - 1]); let i = 0; while (i < L.length - 2 && L[i + 1] < x) i++; return [i, (x - L[i]) / (L[i + 1] - L[i]), x]; };
    const [i, a, f] = pl(G.phi, phi), [j, b] = pl(G.pro, pro), [el, av, bas, inte] = [0, 1, 2, 3].map(k => (G.t[i][j][k] * (1 - a) + G.t[i + 1][j][k] * a) * (1 - b) + (G.t[i][j + 1][k] * (1 - a) + G.t[i + 1][j + 1][k] * a) * b);
    this.local('clav.' + s, m(ax(Y, -av).multiply(ax(Z, el)))); this.global('scap.' + s, T.clone().multiply(m(ax(Y, -inte).multiply(ax(V(...G.b), bas)).multiply(ax(V(...G.n), f)))));
  }
  doigts(s, k, kp) {                                            // 0 = main au repos, 1 = poing fermé sur une barre
    const c = n => n + '.' + s, plie = (n, d) => { const i = this.i(c(n)); this.local(c(n), Q().setFromAxisAngle(this.a[i], -rad(d))); };
    for (let i = 2; i < 6; i++) { plie(`p${i}p`, 62 * k); plie(`p${i}m`, 58 * k); plie(`p${i}d`, 28 * k); }
    plie('p1m', 14 * kp); plie('p1p', 22 * kp); plie('p1d', 30 * kp);
  }
  /** [flexion, abduction, rotation externe] en degrés -> rotation (côté droit en miroir) */
  angles(a, g) { if (!a) return Q(); const [f, ab, r] = a; return Q().setFromAxisAngle(Z, g * rad(ab || 0)).multiply(Q().setFromAxisAngle(X, -rad(f || 0))).multiply(Q().setFromAxisAngle(Y, g * rad(r || 0))); }
  brasIK(s, p, cible, g) {
    const c = n => n + '.' + s, S = this.centre(c('hum')), E = this.centre(c('uln')), R = this.centre(c('rad')), W = this.centre(c('main')), aE = this.a[this.i(c('uln'))], aR = this.a[this.i(c('rad'))];
    const Sw = S.clone().applyQuaternion(this.q[this.i(c('scap'))]).add(this.t[this.i(c('scap'))]);
    const poignet = (fl, pr) => { const w = W.clone().sub(R).applyAxisAngle(aR, rad(pr)).add(R); return w.sub(E).applyAxisAngle(aE, -rad(fl)).add(E).sub(S); };
    const d = cible.clone().sub(Sw), L = d.length(); let pr = p.pron ?? 60, fl = 0;
    const plie = () => { let a = 0, b = 150; for (let i = 0; i < 18; i++) { const m = (a + b) / 2; poignet(m, pr).length() > L ? a = m : b = m; } return (a + b) / 2; };
    const pole = V(...(p.coude_vers || [.3, -1, -.3])).multiply(V(g, 1, 1)); let qh, best = null;
    const oriente = () => {
      const w = poignet(fl, pr), e = E.clone().sub(S); qh = aligne(w, e, d, pole);
      const qu = qh.clone().multiply(Q().setFromAxisAngle(aE, -rad(fl))), qr = qu.clone().multiply(Q().setFromAxisAngle(aR, rad(pr))); return [qu, qr];
    };
    fl = plie(); let q = oriente(), but = null;
    if (p.prise_main) {                                         // orientation de la main : { doigts, paume }, la prono-supination s'y adapte
      const f = V(...p.prise_main.doigts).multiply(V(g, 1, 1)), n = V(...p.prise_main.paume).multiply(V(g, 1, 1)); if (p.repere) { f.applyQuaternion(this.q[this.ix[p.repere]]); n.applyQuaternion(this.q[this.ix[p.repere]]); }
      but = base(f, n).multiply(this.mainRepos[s].clone().invert());
      const lat = V(1, 0, 0), vis = lat.clone().applyQuaternion(but);
      for (let k = 0; k <= 150; k += 5) { pr = k; fl = plie(); const v = lat.clone().applyQuaternion(oriente()[1]).dot(vis); if (!best || v > best.v) best = { v, k }; }
      pr = best.k; fl = plie(); q = oriente();
    }
    this.global(c('hum'), qh); this.global(c('uln'), q[0]); this.global(c('rad'), q[1]);
    if (but) {                                                  // le poignet absorbe le reste, limité à 80°
      const rel = q[1].clone().invert().multiply(but); if (rel.w < 0) rel.set(-rel.x, -rel.y, -rel.z, -rel.w);
      const a = 2 * Math.acos(clamp(rel.w, -1, 1)), m = rad(80); this.poignetDeg = THREE.MathUtils.radToDeg(a); if (a > m) rel.slerp(Q(), 1 - m / a); this.local(c('main'), rel);
    } else this.local(c('main'), this.angles(p.poignet, g));
    this.dernier = { fl, pr, reste: cible.distanceTo(this.point(c('rad'), W)) }; (this.bilan ||= {})[s] = { coude: +fl.toFixed(0), pron: pr, ecart_mm: +(this.dernier.reste * 1000).toFixed(1), poignet: but ? +this.poignetDeg.toFixed(0) : 0 };
  }
  // --------------------------------------------------------------- membre inférieur
  jambe(s, p) {
    const g = s === 'l' ? 1 : -1, c = n => n + '.' + s, aK = this.a[this.i(c('tib'))]; let k = p.genou || 0;
    if (p.pied) {
      const H = this.centre(c('fem')), K = this.centre(c('tib')), A = this.centre(c('pied')), Hw = this.point('bassin', H), d = V(...p.pied).multiply(V(p.absolu ? 1 : g, 1, 1)).sub(Hw), L = d.length();
      const chev = f => A.clone().sub(K).applyAxisAngle(aK, rad(f)).add(K).sub(H); let a = 0, b = 150; for (let i = 0; i < 18; i++) { const m = (a + b) / 2; chev(m).length() > L ? a = m : b = m; } k = (a + b) / 2;
      this.global(c('fem'), aligne(chev(k), K.clone().sub(H), d, V(...(p.genou_vers || [.15, 0, 1])).multiply(V(g, 1, 1))));
    } else this.local(c('fem'), this.angles(p.hanche, g));
    this.local(c('tib'), Q().setFromAxisAngle(aK, rad(k)));
    // patella : glisse dans la trochlée, environ 0,7 fois l'angle du genou
    this.local(c('pat'), Q().setFromAxisAngle(aK, rad(k * .72)));
    if (p.pied_rot) this.global(c('pied'), eul([p.pied_rot[0], g * p.pied_rot[1], g * p.pied_rot[2]])); else this.local(c('pied'), Q().setFromAxisAngle(this.a[this.i(c('pied'))], -rad(p.cheville || 0)));
    for (const o of ['ort1', 'ort']) this.local(c(o), Q().setFromAxisAngle(this.a[this.i(c(o))], -rad(p.orteils || 0)));
    this.genou = k; (this.bilanJ ||= {})[s] = { genou: +k.toFixed(0), ecart_mm: p.pied ? +(this.point(c('tib'), this.centre(c('pied'))).distanceTo(V(...p.pied).multiply(V(p.absolu ? 1 : g, 1, 1))) * 1000).toFixed(1) : 0 };
  }
  /** Décale tout le corps pour que le point le plus bas des pieds touche le sol (y = 0). */
  auSol(y = 0) { let m = 9; for (const s of ['l', 'r']) for (const [o, x, h, z] of SEMELLE) { const p = this.point(o + '.' + s, V(s === 'l' ? x : -x, h, z)); if (p.y < m) m = p.y; } this.decale(0, y - m, 0); return y - m; }
  decale(x, y, z) { for (const t of this.t) { t.x += x; t.y += y; t.z += z; } this.maj(); }
  /** Muscles tendus en ligne droite (ischio-jambiers, gracile, chef long du triceps) : deux os virtuels suivent l'origine et la terminaison. */
  tends() {
    for (const [k, [A, B, R]] of Object.entries(this.cordes)) for (const s of ['l', 'r']) {
      const c = n => this.ix[n + '.' + s] === undefined ? n : n + '.' + s, a = this.ix[k + '1.' + s], b = this.ix[k + '2.' + s], o = this.c[a], i = this.c[b], O = this.point(c(A), o), I = this.point(c(B), i), r = this.q[this.ix[c(R)]];
      const q = Q().setFromUnitVectors(i.clone().sub(o).applyQuaternion(r).normalize(), I.clone().sub(O).normalize()).multiply(r); this.q[a].copy(q); this.q[b].copy(q); this.t[a].copy(O).sub(o.clone().applyQuaternion(q)); this.t[b].copy(I).sub(i.clone().applyQuaternion(q));
    }
  }
  maj() {                                                       // envoi à la carte graphique ; le signe suit la chaîne des os pour que le mélange prenne le chemin anatomique
    this.tends();
    for (let i = 0; i < this.q.length; i++) { const q = this.q[i], t = this.t[i], r = this.dq[i * 2], p = this.par[i], a = p >= 0 ? this.dq[p * 2] : null, s = a && a.x * q.x + a.y * q.y + a.z * q.z + a.w * q.w < 0 ? -1 : 1; r.set(q.x * s, q.y * s, q.z * s, q.w * s); this.dq[i * 2 + 1].set(t.x, t.y, t.z, 0); }
  }
  /** Même calcul que la carte graphique, pour un seul point (sélection, suivi de caméra). */
  deforme(p, c, os, w, out = V()) {
    const r = new THREE.Quaternion(0, 0, 0, 0), m = V(), t = V(), q = new THREE.Quaternion();
    for (let k = 0; k < 4; k++) if (w[k]) { const a = this.dq[os[k] * 2], b = this.dq[os[k] * 2 + 1], s = w[k]; r.x += a.x * s; r.y += a.y * s; r.z += a.z * s; r.w += a.w * s; q.set(a.x, a.y, a.z, a.w); t.copy(c).applyQuaternion(q); m.x += (t.x + b.x) * s; m.y += (t.y + b.y) * s; m.z += (t.z + b.z) * s; }
    return out.copy(p).sub(c).applyQuaternion(r.normalize()).add(m);
  }
}
const SEMELLE = [['pied', .085, .004, -.085], ['pied', .07, .006, .078], ['pied', .125, .006, .045], ['ort1', .078, .004, .115], ['ort', .115, .004, .10]];
const eul = a => new THREE.Quaternion().setFromEuler(new THREE.Euler(rad(a[0]), rad(a[1]), rad(a[2]), 'YXZ'));
/** Rotation qui amène w sur la direction d, en plaçant e du côté du pôle. */
function aligne(w, e, d, pole) {
  const rep = (u, v) => { const x = u.clone().normalize(), y = v.clone().addScaledVector(x, -v.dot(x)).normalize(), z = x.clone().cross(y); return new THREE.Matrix4().makeBasis(x, y, z); };
  return new THREE.Quaternion().setFromRotationMatrix(rep(d, pole).multiply(rep(w, e).transpose()));
}
/** Quaternion dont l'axe X suit u et l'axe Y suit v (redressé). */
function base(u, v) { const x = u.clone().normalize(), y = v.clone().addScaledVector(x, -v.dot(x)).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y))); }
/** Pied posé sur l'avant : l'avant-pied reste fixe au sol en (x, z), le talon se lève de `talon` degrés, pointe ouverte de `ouv`. */
export function pose(sq, x, z, talon = 0, ouv = 0, y = 0) {
  const m = sq.centre('ort1.l'), a = sq.centre('pied.l'), r = a.clone().sub(m).applyQuaternion(eul([talon, ouv, 0])); return { pied: [x + r.x, y + m.y + r.y, z + r.z], pied_rot: [talon, ouv, 0], orteils: talon };
}
export { eul };
