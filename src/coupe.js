// Géométrie de la chirurgie : pièces découpables, incisions, parois, trous, séparation en morceaux.
// Tout se passe dans la position de repos du corps ; l'écartement des berges est fait par la carte graphique (voir OPERATIONS dans matieres.js).
import * as THREE from 'three';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const SLOTS = 12, PROFIL = 64;                             // opérations simultanées, échantillons du profil d'ouverture

/** Morceau autonome d'une structure : tableaux jamais modifiés sur place, pour pouvoir annuler. */
export class Piece {
  constructor(o) { Object.assign(this, { fib: null, coul: null, os: null, poids: null, centre: null }, o); this.n = this.pos.length / 3; this.bord ||= new Int8Array(this.n * 2); }
  avec(o) { return new Piece({ ...this, ...o }); }
}
export function extrait(s, g) {                                  // s : structure, g : géométrie de sa couche
  const a = g.attributes, c = (n, k, T) => a[n] && new T(a[n].array.subarray(s.v0 * k, (s.v0 + s.nv) * k)), nor = new Float32Array(s.nv * 3); for (let i = 0; i < nor.length; i++) nor[i] = a.normal.array[s.v0 * 3 + i] / 32767;
  const idx = new Uint32Array(s.ni); for (let i = 0; i < s.ni; i++) idx[i] = g.index.array[s.i0 + i] - s.v0;
  return new Piece({ pos: c('position', 3, Float32Array), nor, aux: c('aAux', 4, Uint8Array), fib: c('aFibre', 3, Float32Array) || null, coul: c('aCoul', 3, Uint8Array) || null, os: c('aOs', 4, Uint8Array), poids: c('aPoids', 4, Uint8Array), centre: c('aCentre', 3, Float32Array), idx });
}
/** Ajoute des sommets interpolés sur des arêtes : L = [a, b, t, bord0, bord1]… */
function ajoute(p, L, idx) {
  const m = p.n, n = m + L.length, g = (T, a, k) => { if (!a) return null; const r = new T(n * k); r.set(a); return r; };
  const pos = g(Float32Array, p.pos, 3), nor = g(Float32Array, p.nor, 3), aux = g(Uint8Array, p.aux, 4), fib = g(Float32Array, p.fib, 3), coul = g(Uint8Array, p.coul, 3), bord = g(Int8Array, p.bord, 2), os = g(Uint8Array, p.os, 4), poids = g(Uint8Array, p.poids, 4), centre = g(Float32Array, p.centre, 3);
  L.forEach(([a, b, t, u, v], i) => {
    const j = m + i, f = (A, k) => { for (let q = 0; q < k; q++) A[j * k + q] = A[a * k + q] * (1 - t) + A[b * k + q] * t; }; f(pos, 3); f(nor, 3); f(aux, 4); if (fib) f(fib, 3); if (coul) f(coul, 3);
    if (os) { const s = t < .5 ? a : b; os.copyWithin(j * 4, s * 4, s * 4 + 4); poids.copyWithin(j * 4, s * 4, s * 4 + 4); centre.copyWithin(j * 3, s * 3, s * 3 + 3); }
    const l = Math.hypot(nor[j * 3], nor[j * 3 + 1], nor[j * 3 + 2]) || 1; for (let q = 0; q < 3; q++) nor[j * 3 + q] /= l;
    // un sommet créé sur le bord d'une coupe précédente reste sur ce bord
    const h = q => { const x = bord[a * 2 + q], y = bord[b * 2 + q]; return x === y ? x : 0; }; bord[j * 2] = u || h(0); bord[j * 2 + 1] = u ? h(0) || h(1) : h(1); if (v) bord[j * 2 + 1] = v;
  });
  return p.avec({ pos, nor, aux, fib, coul, bord, os, poids, centre, idx: Uint32Array.from(idx) });
}
const cle = (a, b) => a < b ? a * 16777216 + b : b * 16777216 + a;
/** Coupe toutes les arêtes plus longues que long(x, y, z), sans créer de trous dans le maillage. */
export function raffine(p, long, tours = 4) {
  for (let t = 0; t < tours; t++) {
    const { pos, idx } = p, m = new Map(), L = [], lg = new Float32Array(p.n); for (let i = 0; i < p.n; i++) lg[i] = long(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
    const marque = (a, b) => { const l = Math.max(Math.min(lg[a], lg[b]), 0); if (l > 1) return; if (Math.hypot(pos[a * 3] - pos[b * 3], pos[a * 3 + 1] - pos[b * 3 + 1], pos[a * 3 + 2] - pos[b * 3 + 2]) > l) { const k = cle(a, b); if (!m.has(k)) { m.set(k, p.n + L.length); L.push([a, b, .5, 0]); } } };
    for (let i = 0; i < idx.length; i += 3) { const a = idx[i], b = idx[i + 1], c = idx[i + 2]; if (lg[a] > 1 && lg[b] > 1 && lg[c] > 1) continue; marque(a, b); marque(b, c); marque(c, a); }
    if (!L.length) break; const out = [];
    for (let i = 0; i < idx.length; i += 3) {
      let a = idx[i], b = idx[i + 1], c = idx[i + 2], x = m.get(cle(a, b)), y = m.get(cle(b, c)), z = m.get(cle(c, a)); const n = (x !== undefined) + (y !== undefined) + (z !== undefined);
      if (!n) { out.push(a, b, c); continue; } if (n === 3) { out.push(a, x, z, x, b, y, z, y, c, x, y, z); continue; }
      while (n === 1 ? x === undefined : z !== undefined) [a, b, c, x, y, z] = [b, c, a, y, z, x];
      if (n === 1) out.push(a, x, c, x, b, c); else out.push(x, b, y, a, x, y, a, y, c);
    }
    p = ajoute(p, L, out);
  }
  return p;
}
/** Fend le maillage le long de F = 0. dans(a, b, c) dit si un triangle est concerné. Renvoie la pièce et les segments de coupe (sommets côté +, le côté - est au numéro suivant). */
export function fend(p, F, dans, k) {
  const n0 = p.n, { idx } = p, out = [], m = new Map(), L = [], seg = [], pres = new Map();
  const arete = (a, b) => { const q = cle(a, b); let e = m.get(q); if (e === undefined) { const t = F[a] / (F[a] - F[b]); e = n0 + L.length; L.push([a, b, t, k + 1], [a, b, t, -k - 1]); m.set(q, e); } return e; };
  for (let i = 0; i < idx.length; i += 3) {
    let u = idx[i], v = idx[i + 1], w = idx[i + 2]; const a = F[u] > 0, b = F[v] > 0, c = F[w] > 0;
    if ((a === b && b === c) || !dans(u, v, w)) { out.push(u, v, w); continue; }
    if (b !== a && b !== c) [u, v, w] = [v, w, u]; else if (c !== a && c !== b) [u, v, w] = [w, u, v];
    const e1 = arete(u, v), e2 = arete(u, w), o = F[u] > 0 ? 0 : 1, q = 1 - o; out.push(u, e1 + o, e2 + o, v, w, e2 + q, v, e2 + q, e1 + q); seg.push([e1, e2]);
    for (const x of [u, v, w]) if (Math.abs(F[x]) < 2.5e-4) pres.set(x, F[x] > 0 ? k + 1 : -k - 1);
  }
  if (!seg.length) return { p, seg };
  const r = ajoute(p, L, out); for (const [x, b] of pres) if (!r.bord[x * 2]) r.bord[x * 2] = b; else if (r.bord[x * 2] !== b) r.bord[x * 2 + 1] = b;
  return { p: r, seg };
}
// ------------------------------------------------------------------ tracé d'une incision : repère local et courbe lissée (cubique)
function moindres(X, Y, n, C = null) {                           // ajuste Y ~ Σ c_i X^i, avec une légère préférence pour les courbes simples
  const m = Array.from({ length: n }, () => new Float64Array(n + 1)), e = Math.max(1e-6, ...X.map(Math.abs));
  X.forEach((x, k) => { const b = Array.from({ length: n }, (_, i) => (x / e) ** i); for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) m[i][j] += b[i] * b[j]; m[i][n] += b[i] * Y[k]; } }); for (let i = 2; i < n; i++) m[i][i] += .02 * X.length;
  for (let i = 0; i < n; i++) { let q = i; for (let r = i + 1; r < n; r++) if (Math.abs(m[r][i]) > Math.abs(m[q][i])) q = r; [m[i], m[q]] = [m[q], m[i]]; if (Math.abs(m[i][i]) < 1e-12) m[i][i] = 1e-12; for (let r = 0; r < n; r++) if (r !== i) { const f = m[r][i] / m[i][i]; for (let c = i; c <= n; c++) m[r][c] -= f * m[i][c]; } }
  return m.map((l, i) => l[n] / l[i] / e ** i);
}
/** points : tracé (repos), normale : direction moyenne vers l'extérieur. */
export function repere(points, normale) {
  const a = points[0], b = points.at(-1), T = b.clone().sub(a), N = normale.clone().normalize(); T.addScaledVector(N, -T.dot(N)); const L = T.length(); T.normalize(); const B = N.clone().cross(T), O = a.clone().add(b).multiplyScalar(.5);
  const s = [], f = [], h = []; let av = null; for (const p of points) { const r = p.clone().sub(O), x = r.dot(T); if (av !== null && x < av - .001) continue; av = x; s.push(x); f.push(r.dot(B)); h.push(r.dot(N)); }
  const n = s.length < 4 ? 2 : 4, c = moindres(s, f, n); while (c.length < 4) c.push(0); const q = moindres(s, h, s.length < 4 ? 2 : 3); while (q.length < 3) q.push(0);
  return { type: 0, O, T, N, B, H: L / 2, c, q, R: .05, w: 0, leve: .1, d0: .001, d1: .03, mini: .6, plat: 0, profil: lentille(), ouvert: [0, 0], quat: [0, 0, 0, 1] };
}
export const lateral = (op, s) => op.c[0] + s * (op.c[1] + s * (op.c[2] + s * op.c[3])), hauteur = (op, s) => op.q[0] + s * (op.q[1] + s * op.q[2]);
export const surTrace = (op, s, h = hauteur(op, s)) => op.O.clone().addScaledVector(op.T, s).addScaledVector(op.B, lateral(op, s)).addScaledVector(op.N, h);
/** Coordonnées d'un point dans l'incision : s le long du tracé, f de côté, h au-dessus de la peau. */
export function dansOp(op, p) { const r = V().copy(p).sub(op.O), s = r.dot(op.T); return { s, f: r.dot(op.B) - lateral(op, Math.max(-op.H, Math.min(op.H, s))), h: r.dot(op.N) - hauteur(op, Math.max(-op.H, Math.min(op.H, s))) }; }
export function lentille(a = 0, b = 0) { return Float32Array.from({ length: PROFIL }, (_, i) => { const u = i / (PROFIL - 1) * 2 - 1, l = 1 - u * u, o = u < 0 ? a : b; return l + (1 - l) * o; }); }

// ------------------------------------------------------------------ incision d'une pièce
/** op : repère ; k : emplacement ; dessus, dessous : tranche de profondeur coupée (m). Renvoie la pièce fendue et ses parois. */
export function incise(p, op, k, { dessus = .012, dessous = .1, fin = .0022, large = .03, couleur, tissu = 1, plein = false, fond = null, fixe = false, pas } = {}) {
  const cl = x => Math.max(-op.H, Math.min(op.H, x)), pres = (x, y, z) => { const r = V(x, y, z).sub(op.O), s = r.dot(op.T), h = r.dot(op.N) - hauteur(op, cl(s)), d = Math.hypot(r.dot(op.B) - lateral(op, cl(s)), Math.max(0, Math.abs(s) - op.H)); return h > dessus + .02 || h < -dessous - .02 || d > large ? 9 : d < .008 ? fin : fin + (d - .008) * .35; };
  p = raffine(p, pres, 5);
  const F = new Float32Array(p.n), S = new Float32Array(p.n), D = new Float32Array(p.n); for (let i = 0; i < p.n; i++) { const x = p.pos[i * 3] - op.O.x, y = p.pos[i * 3 + 1] - op.O.y, z = p.pos[i * 3 + 2] - op.O.z, s = x * op.T.x + y * op.T.y + z * op.T.z, u = cl(s); S[i] = s; const f = x * op.B.x + y * op.B.y + z * op.B.z - lateral(op, u); F[i] = f >= 0 ? Math.max(f, 1e-4) : Math.min(f, -1e-4); D[i] = x * op.N.x + y * op.N.y + z * op.N.z - hauteur(op, u); }
  const dans = (a, b, c) => Math.min(Math.abs(S[a]), Math.abs(S[b]), Math.abs(S[c])) < op.H && Math.max(D[a], D[b], D[c]) > -dessous && Math.min(D[a], D[b], D[c]) < dessus;
  const { p: r, seg } = fend(p, F, dans, k); if (!seg.length) return null;
  const coord = i => { const x = V(r.pos[i * 3], r.pos[i * 3 + 1], r.pos[i * 3 + 2]).sub(op.O); return [x.dot(op.T), x.dot(op.N)]; };
  return { p: r, parois: parois(seg.map(([a, b]) => [coord(a), coord(b)]), (s, h) => surTrace(op, cl(s), h).addScaledVector(op.T, s - cl(s)), () => op.B, k, { couleur, tissu, plein, fond, fixe, pas, haut: op.N }), long: etendue(seg, i => S[i] ?? coord(i)[0], coord) };
}
function etendue(seg, _, coord) { let a = 9, b = -9; for (const s of seg) for (const i of s) { const x = coord(i)[0]; if (x < a) a = x; if (x > b) b = x; } return [a, b]; }
/** Trou rond (trépan) : renvoie l'os percé, le disque retiré et la paroi du trou. */
export function perce(p, C, A, r, k, { profond = .03, dessus = .02, couleur, tissu = 2 } = {}) {
  const U = V(1, 0, 0).cross(A).length() > .3 ? V(1, 0, 0).cross(A).normalize() : V(0, 1, 0).cross(A).normalize(), W = A.clone().cross(U), fin = Math.min(.0016, r * .18);
  const loc = (x, y, z) => { const q = V(x, y, z).sub(C), h = q.dot(A); return [Math.hypot(q.dot(U), q.dot(W)) - r, Math.atan2(q.dot(W), q.dot(U)), h]; };
  p = raffine(p, (x, y, z) => { const [f, , h] = loc(x, y, z); return h > dessus + .02 || h < -profond - .02 || Math.abs(f) > r + .02 ? 9 : fin + Math.max(0, Math.abs(f) - .004) * .4; }, 6);
  const F = new Float32Array(p.n), D = new Float32Array(p.n); for (let i = 0; i < p.n; i++) { const [f, , h] = loc(p.pos[i * 3], p.pos[i * 3 + 1], p.pos[i * 3 + 2]); F[i] = f >= 0 ? Math.max(f, 1e-5) : Math.min(f, -1e-5); D[i] = h; }
  const dans = (a, b, c) => Math.max(D[a], D[b], D[c]) > -profond && Math.min(D[a], D[b], D[c]) < dessus, { p: q, seg } = fend(p, F, dans, k); if (!seg.length) return null;
  const co = i => { const [, t, h] = loc(q.pos[i * 3], q.pos[i * 3 + 1], q.pos[i * 3 + 2]); return [t, h]; }, S = []; for (const [a, b] of seg) { const x = co(a), y = co(b); if (Math.abs(x[0] - y[0]) < Math.PI) S.push([x, y]); else { const [i, j] = x[0] < y[0] ? [x, y] : [y, x]; S.push([[i[0] + 2 * Math.PI, i[1]], j], [i, [j[0] - 2 * Math.PI, j[1]]]); } }
  const pt = (t, h) => C.clone().addScaledVector(U, Math.cos(t) * r).addScaledVector(W, Math.sin(t) * r).addScaledVector(A, h), nm = t => U.clone().multiplyScalar(Math.cos(t)).addScaledVector(W, Math.sin(t)), par = parois(S, pt, nm, k, { couleur, tissu, plein: true, pas: .0015 / r, lim: [-Math.PI, Math.PI], haut: A });
  // tri des triangles : dedans (disque) ou dehors
  const ins = [], ext = []; for (let i = 0; i < q.idx.length; i += 3) { const a = q.idx[i], b = q.idx[i + 1], c = q.idx[i + 2], g = v => v < p.n ? Math.sign(F[v]) : (q.bord[v * 2] === k + 1 || q.bord[v * 2 + 1] === k + 1 ? 0 : 0), x = g(a) || g(b) || g(c), h = v => v < p.n ? D[v] : co(v)[1]; (x < 0 && Math.max(h(a), h(b), h(c)) > -profond - .001 && Math.min(h(a), h(b), h(c)) < dessus ? ins : ext).push(a, b, c); }
  return { p: compacte(q.avec({ idx: Uint32Array.from(ext) })), disque: compacte(q.avec({ idx: Uint32Array.from(ins) })), paroi: par?.plus, paroiDisque: par?.moins };
}
export function centre(p) { const c = V(); for (let i = 0; i < p.idx.length; i++) { const j = p.idx[i] * 3; c.x += p.pos[j]; c.y += p.pos[j + 1]; c.z += p.pos[j + 2]; } return c.multiplyScalar(1 / Math.max(1, p.idx.length)); }
export function compacte(p) {                                    // retire les sommets inutilisés
  const m = new Int32Array(p.n).fill(-1), L = []; for (const i of p.idx) if (m[i] < 0) { m[i] = L.length; L.push(i); } const g = (a, T, k) => { if (!a) return null; const r = new T(L.length * k); L.forEach((i, j) => { for (let q = 0; q < k; q++) r[j * k + q] = a[i * k + q]; }); return r; };
  return p.avec({ pos: g(p.pos, Float32Array, 3), nor: g(p.nor, Float32Array, 3), aux: g(p.aux, Uint8Array, 4), fib: g(p.fib, Float32Array, 3), coul: g(p.coul, Uint8Array, 3), bord: g(p.bord, Int8Array, 2), os: g(p.os, Uint8Array, 4), poids: g(p.poids, Uint8Array, 4), centre: g(p.centre, Float32Array, 3), idx: p.idx.map(i => m[i]) });
}
/** Parois de la coupe, une par côté. S : segments [(s, h), (s, h)] sur le rideau de coupe ; découpage en trapèzes, exact même pour une coupe partielle. */
function parois(S, point, normale, k, { couleur = () => [120, 20, 20, 0], tissu = 1, plein = false, fond = null, pas = .002, lim = null, fixe = false, haut = null } = {}) {
  let xs = S.flatMap(([a, b]) => [a[0], b[0]]).sort((a, b) => a - b); if (lim) xs = [lim[0], ...xs.filter(x => x > lim[0] && x < lim[1]), lim[1]]; const X = []; for (const x of xs) if (!X.length || x - X.at(-1) > 2e-5) X.push(x); if (X.length < 2) return null;
  for (let i = X.length - 1; i > 0; i--) { const d = X[i] - X[i - 1]; if (d > pas) { const n = Math.ceil(d / pas); for (let j = n - 1; j > 0; j--) X.splice(i, 0, X[i - 1] + d * j / n); } }
  const tri = S.map(([a, b]) => a[0] < b[0] ? [a, b] : [b, a]).filter(([a, b]) => b[0] - a[0] > 1e-7).sort((a, b) => a[0][0] - b[0][0]), at = (g, x) => { const t = (x - g[0][0]) / (g[1][0] - g[0][0]); return g[0][1] + (g[1][1] - g[0][1]) * Math.max(0, Math.min(1, t)); };
  const P = [], N = [], C = [], A = [], G = [], I = [], Z = [], memo = new Map(), som = (x, h, u, H, bas) => { const q = point(x, h), n = normale(x), c = couleur(u, H, x); Z.push(plein ? 1.1 * Math.exp(-u / .0016) : .95 * Math.exp(-u / .003) + .22); P.push(q.x, q.y, q.z); N.push(n.x, n.y, n.z); C.push(c[0], c[1], c[2]); A.push(tissu, c[3] * 255 | 0, 0, 0); G.push(bas); return P.length / 3 - 1; };
  let deb = 0; for (let i = 0; i + 1 < X.length; i++) {
    const m = (X[i] + X[i + 1]) / 2, act = []; while (deb < tri.length && tri[deb][1][0] < m && deb < i) deb++; for (let j = 0; j < tri.length && tri[j][0][0] <= m; j++) if (tri[j][1][0] >= m) act.push(tri[j]); act.sort((a, b) => at(b, m) - at(a, m)); if (!act.length) continue;
    const paires = []; if (fond) paires.push([act[0], null]); else for (let j = 0; j + 1 < act.length; j += 2) paires.push([act[j], act[j + 1]]);
    for (const [u, v] of paires) {
      const col = x => { const a = at(u, x), b = v ? at(v, x) : a - fond(x), e = a - b, cl = `${x.toFixed(6)}|${a.toFixed(6)}|${b.toFixed(6)}`; let c = memo.get(cl); if (!c) { const r = plein ? [0, Math.min(.0012, e * .2), Math.min(.0024, e * .34), e * .5, e - Math.min(.0024, e * .34), e - Math.min(.0012, e * .2), e] : fond ? [0, Math.min(.0008, e * .15), Math.min(.002, e * .3), ...[.3, .5, .72, 1].map(t => Math.min(.002, e * .3) + (e - Math.min(.002, e * .3)) * t)] : [0, .18, .4, .6, .82, 1].map(t => t * e); c = r.map((d, i) => som(x, a - d, d, e, fixe && i === r.length - 1)); memo.set(cl, c); } return c; };
      const a = col(X[i]), b = col(X[i + 1]); for (let r = 0; r + 1 < a.length; r++) I.push(a[r], a[r + 1], b[r], b[r], a[r + 1], b[r + 1]);
    }
  }
  if (!I.length) return null; const n = P.length / 3, U = haut || V(), nor = g => { const R = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const x = U.x * Z[i] - N[i * 3] * g, y = U.y * Z[i] - N[i * 3 + 1] * g, z = U.z * Z[i] - N[i * 3 + 2] * g, l = Math.hypot(x, y, z) || 1; R[i * 3] = x / l; R[i * 3 + 1] = y / l; R[i * 3 + 2] = z / l; } return R; };
  const face = g => { const J = Uint32Array.from(I); for (let i = 0; i < J.length; i += 3) { const a = J[i] * 3, b = J[i + 1] * 3, c = J[i + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2]; if (((uy * vz - uz * vy) * N[a] + (uz * vx - ux * vz) * N[a + 1] + (ux * vy - uy * vx) * N[a + 2]) * g > 0) { J[i + 1] = c / 3; J[i + 2] = b / 3; } } return J; };
  const fait = g => new Piece({ paroi: true, pos: Float32Array.from(P), nor: nor(g), aux: Uint8Array.from(A), coul: Uint8Array.from(C), bord: Int8Array.from({ length: n * 2 }, (_, i) => i % 2 ? 0 : G[i >> 1] ? k + 17 : g * (k + 1)), idx: face(g) });
  return { plus: fait(1), moins: fait(-1) };
}
/** Sépare une pièce en deux si la coupe k la traverse entièrement. Renvoie null sinon. */
export function separe(p, k, op = null) {
  const pere = new Int32Array(p.n).map((_, i) => i), tr = i => { while (pere[i] !== i) i = pere[i] = pere[pere[i]]; return i; }, vu = new Map(), id = new Int32Array(p.n);   // sommets confondus soudés, sauf de part et d'autre d'une coupe
  for (let i = 0; i < p.n; i++) { const c = `${Math.round(p.pos[i * 3] * 2e5)},${Math.round(p.pos[i * 3 + 1] * 2e5)},${Math.round(p.pos[i * 3 + 2] * 2e5)},${p.bord[i * 2]},${p.bord[i * 2 + 1]}`, a = vu.get(c); if (a === undefined) vu.set(c, i); else pere[tr(i)] = tr(a); }
  for (let i = 0; i < p.idx.length; i += 3) { const a = tr(p.idx[i]), b = tr(p.idx[i + 1]); if (a !== b) pere[a] = b; const c = tr(p.idx[i + 2]), d = tr(p.idx[i + 1]); if (c !== d) pere[c] = d; }
  const A = new Set(), B = new Set(); for (let i = 0; i < p.n; i++) for (let q = 0; q < 2; q++) { if (p.bord[i * 2 + q] === k + 1) A.add(tr(i)); if (p.bord[i * 2 + q] === -k - 1) B.add(tr(i)); }
  if (!A.size || !B.size) return null; for (const a of A) if (B.has(a)) return null;
  // branches sans lien avec la coupe (un vaisseau est fait de plusieurs tubes) : elles suivent le côté où elles se trouvent
  const cote = new Map(), S = new Map(); if (op) { for (let i = 0; i < p.idx.length; i++) { const r = tr(p.idx[i]); if (A.has(r) || B.has(r)) continue; const j = p.idx[i] * 3, s = S.get(r) || [0, 0, 0, 0]; s[0] += p.pos[j]; s[1] += p.pos[j + 1]; s[2] += p.pos[j + 2]; s[3]++; S.set(r, s); } for (const [r, s] of S) cote.set(r, V(s[0], s[1], s[2]).divideScalar(s[3]).sub(op.O).dot(op.B) < 0); }
  const u = [], v = []; for (let i = 0; i < p.idx.length; i += 3) { const r = tr(p.idx[i]); (B.has(r) || cote.get(r) ? v : u).push(p.idx[i], p.idx[i + 1], p.idx[i + 2]); } return [compacte(p.avec({ idx: Uint32Array.from(u) })), compacte(p.avec({ idx: Uint32Array.from(v) }))];
}
// ------------------------------------------------------------------ déplacement d'un point (même calcul que la carte graphique)
/** Relevé de la hauteur de la peau autour d'une plaie : 9 positions le long du tracé, 17 en travers. hauteurDe(x, y) : hauteur au-dessus du plan de la coupe, ou null hors du corps. */
export function releve(op, hauteurDe) {
  const F = Math.max(.055, op.H * 1.5), S = op.H * 1.35, h = new Float32Array(160), g = Array.from({ length: 9 }, (_, i) => Array.from({ length: 17 }, (_, j) => hauteurDe((i / 4 - 1) * S, (j / 8 - 1) * F)));
  for (const l of g) { for (let j = 9; j < 17; j++) { const b = l[j - 1] ?? 0, m = F / 8 * 1.1; l[j] = l[j] === null ? b - m * .7 : Math.max(b - m, Math.min(b + m, l[j])); } for (let j = 7; j >= 0; j--) { const b = l[j + 1] ?? 0, m = F / 8 * 1.1; l[j] = l[j] === null ? b - m * .7 : Math.max(b - m, Math.min(b + m, l[j])); } }
  g.forEach((l, i) => l.forEach((v, j) => { h[i * 17 + j] = v ?? 0; })); return { F, S, h, O: op.O.clone(), T: op.T.clone(), N: op.N.clone(), B: op.B.clone() };
}
/** Hauteur de la peau à (s, f) dans le repère du relevé R. */
export function relief(R, s, f) { const { F, S, h } = R, c = v => Math.max(0, Math.min(1, v)); let x = c(s / S * .5 + .5) * 8, y = c(f / F * .5 + .5) * 16; const i = Math.min(7, x | 0), j = Math.min(15, y | 0), a = i * 17 + j; x -= i; y -= j; return (h[a] * (1 - y) + h[a + 1] * y) * (1 - x) + (h[a + 17] * (1 - y) + h[a + 18] * y) * x; }
/** Montée ou descente d'un point p qui glisse de e vers le côté : tous les plans d'une même plaie suivent le même relevé, donc aucun ne ressort à travers l'autre. */
const glisse = (o, p, e) => { const R = o.relief, a = p.clone().sub(R.O), b = a.clone().addScaledVector(o.B, e); return relief(R, b.dot(R.T), b.dot(R.B)) - relief(R, a.dot(R.T), a.dot(R.B)); };
const tourneQ = (q, v) => v.applyQuaternion(new THREE.Quaternion(...q));
export function deplace(p, masque, ops, b1 = 0, b2 = 0) {
  const d = V(), t = V(), est = (a, k) => Math.abs(a) === k; let blocs = null; for (let k = 0; k < SLOTS; k++) {
    const o = ops[k]; if (!o || !(masque >> k & 1)) continue; const r = t.copy(p).sub(o.O);
    if (o.type === 1) { const x = o.R > 0 ? Math.max(0, 1 - r.lengthSq() / (o.R * o.R)) : 1; d.addScaledVector(o.T, x * x); continue; }
    if (o.type === 2) { (blocs ||= []).push(o); continue; }
    const s = r.dot(o.T), u = s / o.H, c = Math.max(-o.H, Math.min(o.H, s)), f = r.dot(o.B) - lateral(o, c), h = hauteur(o, c) - r.dot(o.N), x = Math.max(0, Math.min(1, u * .5 + .5)) * (PROFIL - 1), i = Math.min(PROFIL - 2, x | 0), pr = (o.profil[i] + (o.profil[i + 1] - o.profil[i]) * (x - i)) * Math.max(0, 1 - Math.max(0, Math.abs(u) - 1) * 1.5);
    const g = est(b1, k + 17) ? 0 : est(b1, k + 1) ? Math.sign(b1) : est(b2, k + 1) ? Math.sign(b2) : f < 0 ? -1 : 1, q = Math.max(0, 1 - Math.max(0, Math.abs(f) - (o.plat || 0)) / (o.R - (o.plat || 0))), z = Math.max(0, Math.min(1, (h - o.d0) / (o.d1 - o.d0))), pf = 1 + (o.mini - 1) * z * z * (3 - 2 * z);
    const e = g * o.w * pr * q * q * pf; if (o.relief) d.addScaledVector(o.relief.N, glisse(o, p, e)); d.addScaledVector(o.N, -(o.enfonce || 0) * Math.abs(e)); d.addScaledVector(o.B, e).addScaledVector(o.N, Math.abs(g) * o.leve * o.w * pr * Math.exp(-Math.abs(f) * 180) * pf);
  }
  d.add(p); if (blocs) for (const o of blocs) { t.copy(d).sub(o.O); const s = t.dot(o.N), x = o.plat === 1 ? Math.max(0, Math.min(1, (s - o.d0) / (o.d1 - o.d0))) : 0; tourneQ(o.quat, t).multiplyScalar(1 + o.leve).add(o.O).add(o.T); if (o.plat === 2) t.addScaledVector(o.B, -o.d1 * Math.max(0, s - o.d0)); d.lerp(t, 1 - x * x * (3 - 2 * x)); } return d;
}
// ------------------------------------------------------------------ rayons dans un petit ensemble de triangles
export class Sonde {
  constructor() { this.T = []; this.I = []; }
  /** Ajoute les triangles d'une géométrie qui touchent la boule (c, r). */
  ajoute(pos, idx, de, a, id, c, r) { const r2 = r * r, g = i => { const x = pos[i * 3] - c.x, y = pos[i * 3 + 1] - c.y, z = pos[i * 3 + 2] - c.z; return x * x + y * y + z * z < r2; }; for (let i = de; i < a; i += 3) { const u = idx[i], v = idx[i + 1], w = idx[i + 2]; if (g(u) || g(v) || g(w)) { this.T.push(pos[u * 3], pos[u * 3 + 1], pos[u * 3 + 2], pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2], pos[w * 3], pos[w * 3 + 1], pos[w * 3 + 2]); this.I.push(id); } } }
  /** Toutes les traversées, triées : [distance, numéro]. */
  perce(o, d, max = .2) {
    const T = this.T, out = []; for (let i = 0, j = 0; i < T.length; i += 9, j++) {
      const ax = T[i], ay = T[i + 1], az = T[i + 2], e1x = T[i + 3] - ax, e1y = T[i + 4] - ay, e1z = T[i + 5] - az, e2x = T[i + 6] - ax, e2y = T[i + 7] - ay, e2z = T[i + 8] - az, px = d.y * e2z - d.z * e2y, py = d.z * e2x - d.x * e2z, pz = d.x * e2y - d.y * e2x, det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-14) continue;
      const q = 1 / det, tx = o.x - ax, ty = o.y - ay, tz = o.z - az, u = (tx * px + ty * py + tz * pz) * q; if (u < 0 || u > 1) continue; const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (d.x * qx + d.y * qy + d.z * qz) * q; if (v < 0 || u + v > 1) continue; const t = (e2x * qx + e2y * qy + e2z * qz) * q; if (t > 0 && t < max) out.push([t, this.I[j]]);
    }
    return out.sort((a, b) => a[0] - b[0]);
  }
}
