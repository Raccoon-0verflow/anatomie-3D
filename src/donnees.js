// Chargement des modèles et regroupement : une seule pièce graphique par couche, quel que soit le nombre de structures.
import * as THREE from 'three';
import { CORRIGE } from './catalogue.js';

export const TEX = 64;                                          // 64×64 = 4096 structures au maximum
export const structures = [];                                   // toutes les structures (gauche, droite, milieu)
const etatTab = new Uint8Array(TEX * TEX * 4);                  // R activation, G visible, B sélection, A estompe
export const etatTex = new THREE.DataTexture(etatTab, TEX, TEX, THREE.RGBAFormat); etatTex.needsUpdate = true;
export function etat(id, canal, v) { const i = id * 4 + canal; if (canal === 1 && v === 1 && structures[id]?.couche === 'peau') v = .8; v = v * 255 | 0; if (etatTab[i] !== v) { etatTab[i] = v; etatTex.needsUpdate = true; } }
export function etatBrut(id, canal, v) { const i = id * 4 + canal; if (etatTab[i] !== v) { etatTab[i] = v; etatTex.needsUpdate = true; } }
export const lireEtat = (id, canal) => etatTab[id * 4 + canal] / 255;

const b64 = (s, T) => {
  const b = Uint8Array.fromBase64 ? Uint8Array.fromBase64(s) : (() => { const d = atob(s), u = new Uint8Array(d.length); for (let i = 0; i < u.length; i++) u[i] = d.charCodeAt(i); return u; })();
  return new T(b.buffer, 0, b.byteLength / T.BYTES_PER_ELEMENT);
};
async function lire(url, avance) {
  const r = await fetch(url); if (!r.ok) throw new Error(url + ' : ' + r.status);
  if (!r.body) return r.json();
  const l = r.body.getReader(), m = []; for (;;) { const { done, value } = await l.read(); if (done) break; m.push(value); avance?.(value.length); }
  return JSON.parse(await new Blob(m).text());
}
export const chargeJSON = url => lire(url);

/** Rang de superposition des muscles, du plus superficiel (6) au plus profond (0) : voir RANG dans matieres.js. */
const RANGS = [[6, /trapezius|^Platysma|^Iliotibial|deltoid|^Palmaris longus|^Orbicularis/], [5, /^Latissimus|^Gluteus maximus|pectoralis major|^External abdominal|^Sartorius|^Gracilis|^Tensor fasciae|^Sternocleido/], [4, /^Gluteus medius|biceps brachii|gastrocnemius|^Rectus (femoris|abdominis)|^Semitendinosus|^Long head of biceps f|^Teres major|^Brachioradialis|^Extensor digitorum$|flexor carpi|^Tibialis anterior/i], [3, /^Vastus (lateralis|medialis)|^(Long|Lateral) head of triceps|^Infraspinatus|^Serratus anterior|^Teres minor|extensor carpi|^Fibularis longus/i], [2, /^Rhomboid|^Serratus posterior|^Internal abdominal|^Brachialis|^Soleus|^Semimembranosus|^Medial head of triceps|^Adductor longus|^Pectoralis minor|flexor digitorum superficialis|^Splenius/i], [1, /^(Iliocostalis|Longissimus|Spinalis)|^Adductor|^Vastus|^Levator scap|^Coracobr|^Gluteus min/]];
const rangCouche = en => { for (const [r, x] of RANGS) if (x.test(en)) return r; return 0; };
export async function groupe(nom, rig, avance) {
  const [d] = await lire(`models/${nom}.json`, avance);
  const pos = b64(d.pos, Uint16Array), bi = b64(d.bi, Uint8Array), bw = b64(d.bw, Uint8Array), aux = b64(d.aux, Uint8Array), idx = b64(d.idx, Uint16Array), fib = d.fib && b64(d.fib, Int16Array), ce = d.ce && b64(d.ce, Uint16Array), ch = d.ch && b64(d.ch, Uint8Array);
  const { lo, hi } = d, k = lo.map((l, i) => (hi[i] - l) / 65535);
  const miroirOs = rig.os.map(n => n.endsWith('.l') ? rig.os.indexOf(n.replace('.l', '.r')) : n.endsWith('.r') ? rig.os.indexOf(n.replace('.r', '.l')) : rig.os.indexOf(n));
  // regroupement par couche
  const par = {}; let v0 = 0, i0 = 0;
  for (const s of d.st) {
    const q = { ...s, v0, i0 }; v0 += s.v; i0 += s.f * 3;
    (par[s.c] ||= []).push(q);
  }
  const lots = {};
  for (const [c, L] of Object.entries(par)) {
    // le côté droit est le miroir du gauche, sauf quand la source a dessiné les deux (reins, artères iliaques, nerf vague…)
    const droites = new Set(L.filter(s => s.s === 'r').map(s => s.en)), double = s => s.s === 'l' && !droites.has(s.en);
    let nv = 0, nf = 0; for (const s of L) { const m = double(s) ? 2 : 1; nv += s.v * m; nf += s.f * m; }
    const P = new Float32Array(nv * 3), BI = new Uint8Array(nv * 4), BW = new Uint8Array(nv * 4), A = new Uint8Array(nv * 4), S = new Uint16Array(nv), CE = new Float32Array(nv * 3), H = ch && new Uint8Array(nv * 4), F = fib && new Float32Array(nv * 3), I = new Uint32Array(nf * 3);
    let pv = 0, pi = 0;
    const pose = (s, mir) => {
      const id = structures.length, cote = mir ? 'r' : s.s;
      structures.push({ id, nom: CORRIGE[s.en] || s.n, en: s.en, couche: c, cote, L: s.L || 0, origine: s.origine, terminaison: s.terminaison, pour: s.pour, coeur: s.coeur, v0: pv, nv: s.v, i0: pi, ni: s.f * 3 });
      etat(id, 1, 1);
      const gras = c === 'fascias' && /oment|^Mesocolon/i.test(s.en), rg = c === 'muscles' ? rangCouche(s.en) : c === 'fascias' ? 8 : 0, sg = mir ? -1 : 1, cx = (lo[0] + hi[0]) * 0;
      for (let i = 0; i < s.v; i++) {
        const a = s.v0 + i, b = pv + i;
        P[b * 3] = sg * (lo[0] + pos[a * 3] * k[0]) + cx; P[b * 3 + 1] = lo[1] + pos[a * 3 + 1] * k[1]; P[b * 3 + 2] = lo[2] + pos[a * 3 + 2] * k[2];
        if (ce) { CE[b * 3] = sg * (lo[0] + ce[a * 3] * k[0]); CE[b * 3 + 1] = lo[1] + ce[a * 3 + 1] * k[1]; CE[b * 3 + 2] = lo[2] + ce[a * 3 + 2] * k[2]; }
        for (let j = 0; j < 4; j++) { const o = bi[a * 4 + j]; BI[b * 4 + j] = mir ? miroirOs[o] : o; BW[b * 4 + j] = bw[a * 4 + j]; }
        if (ch) { H[b * 4] = ch[a * 3]; H[b * 4 + 1] = ch[a * 3 + 1]; H[b * 4 + 2] = ch[a * 3 + 2]; H[b * 4 + 3] = 1 + rg; }
        A[b * 4] = gras ? 255 : aux[a * 2]; A[b * 4 + 1] = aux[a * 2 + 1]; S[b] = id;
        if (F) { F[b * 3] = sg * fib[a * 3] / 2e4; F[b * 3 + 1] = fib[a * 3 + 1] / 2e4; F[b * 3 + 2] = fib[a * 3 + 2] / 2e4; }
      }
      for (let i = 0; i < s.f * 3; i += 3) {
        const a = idx[s.i0 + i], b = idx[s.i0 + i + 1], e = idx[s.i0 + i + 2];
        I[pi + i] = pv + a; I[pi + i + 1] = pv + (mir ? e : b); I[pi + i + 2] = pv + (mir ? b : e);
      }
      pv += s.v; pi += s.f * 3;
    };
    for (const s of L) { pose(s, false); if (double(s)) pose(s, true); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', normales(P, I));
    g.setAttribute('aOs', new THREE.BufferAttribute(BI, 4)); g.setAttribute('aPoids', new THREE.BufferAttribute(BW, 4, true));
    g.setAttribute('aAux', new THREE.BufferAttribute(A, 4, true)); g.setAttribute('aId', new THREE.BufferAttribute(S, 1));
    if (!ce) articulations(P, BI, BW, CE, rig); g.setAttribute('aCentre', new THREE.BufferAttribute(CE, 3));
    if (H) g.setAttribute('aChoc', new THREE.BufferAttribute(H, 4));
    if (F) g.setAttribute('aFibre', new THREE.BufferAttribute(F, 3));
    g.setIndex(new THREE.BufferAttribute(I, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .8, 0), 1.4);
    lots[c] = g;
    await new Promise(r => setTimeout(r));                      // laisse respirer l'interface
  }
  return lots;
}
/** Centre de rotation d'un sommet partagé entre plusieurs os : l'articulation la plus proche entre ces os. */
let chemins = null;
function articulations(P, BI, BW, C, rig) {
  if (!chemins) {
    const piv = rig.os.map(n => { const c = rig.pivots[n.replace(/\.[lr]$/, '')].c; return n.endsWith('.r') ? [-c[0], c[1], c[2]] : c; }), ch = i => { const r = []; while (i >= 0) { r.push(i); i = rig.parents[i]; } return r; };
    chemins = new Map(); chemins.lit = (a, b) => { const k = a * 256 + b; if (!chemins.has(k)) { const A = ch(a), B = ch(b), c = A.find(x => B.includes(x)); chemins.set(k, [...A.slice(0, A.indexOf(c)), ...B.slice(0, B.indexOf(c))].map(i => piv[i])); } return chemins.get(k); };
  }
  for (let v = 0, n = P.length / 3; v < n; v++) {
    const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2]; let sx = 0, sy = 0, sz = 0, sw = 0;
    if (BW[v * 4 + 1]) for (let a = 0; a < 3; a++) { const wa = BW[v * 4 + a]; if (wa) for (let b = a + 1; b < 4; b++) { const wb = BW[v * 4 + b]; if (!wb) continue; let m = null, dm = 9; for (const j of chemins.lit(BI[v * 4 + a], BI[v * 4 + b])) { const d = (j[0] - x) ** 2 + (j[1] - y) ** 2 + (j[2] - z) ** 2; if (d < dm) { dm = d; m = j; } } if (m) { const w = wa * wb; sx += w * m[0]; sy += w * m[1]; sz += w * m[2]; sw += w; } } }
    if (sw) { C[v * 3] = sx / sw; C[v * 3 + 1] = sy / sw; C[v * 3 + 2] = sz / sw; } else { C[v * 3] = x; C[v * 3 + 1] = y; C[v * 3 + 2] = z; }
  }
}
export function normales(P, I) {
  const n = new Float32Array(P.length);
  for (let i = 0; i < I.length; i += 3) {
    const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    n[a] += x; n[a + 1] += y; n[a + 2] += z; n[b] += x; n[b + 1] += y; n[b + 2] += z; n[c] += x; n[c + 1] += y; n[c + 2] += z;
  }
  const q = new Int16Array(P.length);
  for (let i = 0; i < n.length; i += 3) { const l = 32767 / (Math.hypot(n[i], n[i + 1], n[i + 2]) || 1); q[i] = n[i] * l; q[i + 1] = n[i + 1] * l; q[i + 2] = n[i + 2] * l; }
  return new THREE.BufferAttribute(q, 3, true);
}
