// Les mouvements : pose du squelette à chaque instant, matériel, muscles et sources.
// u va de 0 à 1 sur un cycle. Repère : x vers la gauche du corps, y vers le haut, z vers l'avant ; mètres et degrés.
import * as THREE from 'three';
import { eul, pose as avantPied } from './squelette.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), rad = THREE.MathUtils.degToRad;
export const lisse = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
const mix = (a, b, k) => a + (b - a) * k, cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
/** Répétition de musculation : 0 -> 1 en m, arrêt h, retour, arrêt h. */
const rep = (u, m = .42, h = .06) => u < m ? lisse(u / m) : u < m + h ? 1 : u < 1 - h ? 1 - lisse((u - m - h) / (1 - m - 2 * h)) : 0;
/** Courbe périodique passant par des points [pourcentage du cycle, valeur…] (Catmull-Rom). */
export function courbe(P) {
  const n = P.length, d = P[0].length - 1;
  const at = i => { const k = ((i % n) + n) % n; return [P[k][0] + Math.floor(i / n) * 100, P[k]]; };
  return u => {
    let t = ((u % 1) + 1) % 1 * 100, i = n - 1; if (t < P[0][0]) t += 100; else for (let j = 0; j < n; j++) if (P[j][0] <= t) i = j;
    const [t0, a] = at(i - 1), [t1, b] = at(i), [t2, c] = at(i + 1), [t3, e] = at(i + 2), h = t2 - t1, s = (t - t1) / h, r = [];
    for (let k = 1; k <= d; k++) { const m1 = (c[k] - a[k]) / (t2 - t0) * h, m2 = (e[k] - b[k]) / (t3 - t1) * h, s2 = s * s, s3 = s2 * s; r.push((2 * s3 - 3 * s2 + 1) * b[k] + (s3 - 2 * s2 + s) * m1 + (3 * s2 - 2 * s3) * c[k] + (s3 - s2) * m2); }
    return d === 1 ? r[0] : r;
  };
}
/** Même chose en segments droits, pour l'activité musculaire (jamais négative). */
const emg = (...p) => { const P = []; for (let i = 0; i < p.length; i += 2) P.push([p[i], p[i + 1]]); return u => { const t = ((u % 1) + 1) % 1 * 100, n = P.length; for (let i = 0; i < n; i++) { const a = P[i], b = i + 1 < n ? P[i + 1] : [P[0][0] + 100, P[0][1]], x = t < P[0][0] ? t + 100 : t; if (x >= a[0] && x <= b[0]) return mix(a[1], b[1], lisse((x - a[0]) / (b[0] - a[0] || 1))); } return P[0][1]; }; };
/** Translate le corps pour qu'un point (repos) d'un os arrive à l'endroit voulu. */
function place(sq, p, os, pt, cible) { p.bassin ||= { rot: [0, 0, 0] }; p.bassin.pos = [0, 0, 0]; sq.pose({ bassin: p.bassin, lombaire: p.lombaire, cou: p.cou }); const w = sq.point(os, V(...pt)); p.bassin.pos = [cible[0] - w.x, cible[1] - w.y, cible[2] - w.z]; return p; }
/** Main serrée sur une barre d'axe X : barre [x, y, z], direction des doigts, normale de la paume. */
const saisie = (b, doigts, paume, a = .086, e = .026) => { const f = V(...doigts).normalize(), n = V(...paume).normalize(); return { main: [b[0] - a * f.x - e * n.x, b[1] - a * f.y - e * n.y, b[2] - a * f.z - e * n.z], prise_main: { doigts, paume }, prise: 1 }; };
const plat = (x, z, ouv = 0, y = 0) => ({ pied: [x, y + .0685, z], pied_rot: [0, ouv, 0] });
const HANCHE = [0, .8577, -.0049], EPAULE = [0, 1.3828, -.0265], BRASD = { epaule: [6, 9, 0], coude: 16, pron: 45, prise: .28 };
/** Inclinaison du tronc pour que l'épaule soit à la distance voulue du poignet (bras tendus). */
function tronc(hy, hz, wy, wz, dist) { let a = -8, b = 88; const d = t => Math.hypot(hy + .5251 * Math.cos(rad(t)) + .0216 * Math.sin(rad(t)) - wy, hz + .5251 * Math.sin(rad(t)) - .0216 * Math.cos(rad(t)) - wz); for (let i = 0; i < 24; i++) { const m = (a + b) / 2; d(m) > dist ? a = m : b = m; } return (a + b) / 2; }

// ------------------------------------------------------------------ marche et course : le pied posé suit exactement le tapis
function foulee({ T, S, appui, zA, plat0, plat1, talon0, talon1, vol, larg, ouv }) {   // S : longueur du cycle (m) ; appui, plat0, plat1 en fraction du cycle ; vol : points [%, z, y, talon] en l'air
  const f = u => {                                             // position de la cheville et angle du pied pendant l'appui
    const tap = -S * u;                                        // avance du tapis depuis la pose du pied
    if (u < plat0) { const t = mix(talon0, 0, lisse(u / plat0)), r = V(0, .0685 - .012, .036).applyQuaternion(eul([t, 0, 0])); return [zA - .036 + tap + r.z, .012 + r.y, t, 0]; }          // pivote sur le talon
    const t = u < plat1 ? 0 : talon1 * ((u - plat1) / (appui - plat1)) ** 1.6, r = V(0, .0457, -.1208).applyQuaternion(eul([t, 0, 0])); return [zA + .1208 + tap + r.z, .0228 + r.y, t, t]; // pivote sur l'avant-pied
  };
  const a = f(appui), d = f(0), P = [[appui * 100, a[0], a[1], a[2]], ...vol, [100, d[0], d[1], d[2]]], e = 1e-3, va = f(appui - e), vd = f(e);
  const tang = P.map((p, i) => i === 0 ? [1, 2, 3].map(k => (p[k] - va[k - 1]) / (e * 100)) : i === P.length - 1 ? [1, 2, 3].map(k => (vd[k - 1] - p[k]) / (e * 100)) : [1, 2, 3].map(k => (P[i + 1][k] - P[i - 1][k]) / (P[i + 1][0] - P[i - 1][0])));
  return u => {
    u = ((u % 1) + 1) % 1; let r; if (u <= appui) r = f(u); else {
      const t = u * 100; let i = 0; while (i < P.length - 2 && P[i + 1][0] < t) i++; const h = P[i + 1][0] - P[i][0], s = (t - P[i][0]) / h, s2 = s * s, s3 = s2 * s;
      r = [1, 2, 3].map(k => (2 * s3 - 3 * s2 + 1) * P[i][k] + (s3 - 2 * s2 + s) * tang[i][k - 1] * h + (3 * s2 - 2 * s3) * P[i + 1][k] + (s3 - s2) * tang[i + 1][k - 1] * h); r.push(Math.max(0, r[2]) * Math.max(0, 1 - (u - appui) / .1));
    }
    return { pied: [larg, r[1], r[0]], pied_rot: [r[2], ouv, 0], orteils: r[3], genou_vers: [.1, 0, 1] };
  };
}
const MARCHE = { T: 1.08, S: 1.22, appui: .62, zA: .285, plat0: .11, plat1: .33, talon0: -17, talon1: 56, larg: .062, ouv: 6, vol: [[68, -.335, .185, 64], [75, -.17, .182, 46], [83, .07, .118, 14], [91, .25, .088, -8], [96.5, .312, .088, -17]] };
const COURSE = { T: .72, S: 2.0, appui: .34, zA: .235, plat0: .05, plat1: .14, talon0: -6, talon1: 60, larg: .045, ouv: 4, vol: [[42, -.44, .33, 82], [50, -.37, .455, 88], [58, -.17, .46, 74], [68, .10, .375, 46], [79, .335, .265, 14], [89, .355, .165, -6], [95, .30, .115, -8]] };
const pasMarche = foulee(MARCHE), pasCourse = foulee(COURSE);
/** Une seule jambe travaille : effort à la montée, à la descente, et niveau de l'autre jambe. */
const unCote = (a, b, autre) => (u, c) => { if (c === 'r') return autre; const k = rep(u, .42, .07), m = 1 - lisse((u - .4) / .1) + lisse((u - .95) / .05); return mix(b, a, m) * (.38 + .62 * Math.min(1, (1 - k) * 1.6)); };

// ------------------------------------------------------------------ définitions
// act : groupe -> [montée, descente] (effort relatif au muscle le plus sollicité du mouvement), ou fonction de u pour la marche ; stab : muscles qui stabilisent
export const GESTES = [
  { titre: 'Haut du corps', liste: [
    { id: 'tractions', nom: 'Tractions', sous: 'Dos, biceps, avant-bras', duree: 3.6, vue: [148, 5, 5.2, 1.44], decor: ['fixe'],
      note: 'Le corps monte parce que le grand dorsal ramène le bras vers le tronc pendant que les fléchisseurs plient le coude.',
      phases: [[0, 'Montée', 'le dos et les biceps se raccourcissent'], [.45, 'Descente', 'les mêmes muscles freinent la chute']],
      f(u, sq) {
        const k = rep(u), a = Math.sin(k * Math.PI), p = { bassin: { rot: [mix(-1, -9, k) - 4 * a, 0, 0] }, lombaire: [-5 * k, 0, 0], cou: [mix(-6, -16, k), 0, 0] };
        place(sq, p, 'thorax', EPAULE, [0, mix(1.648, 2.215, k), mix(-.015, -.165, k) - .035 * a]);
        p.bras = { ...saisie([.33, 2.28, 0], [0, 1, .05], [0, -.05, 1]), coude_vers: [.75, -1, -.15 + .1 * k], epaule_plus: mix(0, -9, k), protraction: mix(4, -9, k) }; p.jambe = { hanche: [mix(4, 12, k), 2, 0], genou: mix(22, 48, k), cheville: -22 }; p.jambe_r = { hanche: [mix(4, 14, k), 2, 0], genou: mix(26, 54, k), cheville: -22 }; return p;
      },
      act: { dorsal: [1, .6], grand_rond: [.85, .5], biceps: [.85, .5], brachial: [.85, .5], infra: [.74, .45], brachiorad: [.72, .42], rhomboides: [.6, .4], trap_inf: [.55, .36], trap_moy: [.5, .34], delt_post: [.5, .32], pec: [.5, .28], pec_min: [.4, .24], tri_long: [.3, .2] },
      stab: { flech_av: [.75, .7], erecteurs: [.4, .3], obl_ext: [.34, .26], droit_abdo: [.32, .25], subscap: [.36, .24], elev_scap: [.25, .2] },
      sources: [['Youdas 2010', '10.1519/JSC.0b013e3181f1598c'], ['Dickie 2017', '10.1016/j.jelekin.2016.11.004']] },
    { id: 'pompes', nom: 'Pompes', sous: 'Pectoraux, triceps, gainage', duree: 3, vue: [52, 13, 3.7, .38], decor: ['tapis'],
      note: 'Le grand pectoral et le triceps repoussent le sol ; le dentelé antérieur plaque la scapula et les abdominaux gardent le corps droit.',
      phases: [[0, 'Descente', 'pectoraux et triceps freinent'], [.46, 'Montée', 'ils poussent et se raccourcissent']], sens: -1,
      f(u, sq) {
        const k = rep(u), ta = 77, zo = -.86, m = sq.centre('ort1.l'), r = sq.centre('pied.l').clone().sub(m).applyQuaternion(eul([ta, 0, 0])), az = zo + r.z, ay = m.y + r.y, al = mix(17.6, .8, k);
        const L = .789, hy = ay + L * Math.sin(rad(al)), hz = az + L * Math.cos(rad(al)), p = { bassin: { rot: [90 - al, 0, 0] }, cou: [-24, 0, 0] }; place(sq, p, 'bassin', HANCHE, [0, hy, hz]);
        const zm = az + 1.314 * Math.cos(rad(17.6)) - .035; p.bras = { main: [.27, .034, zm], prise_main: { doigts: [.12, 0, 1], paume: [0, -1, 0] }, prise: .02, pouce: 0, coude_vers: [.75, .35, -.8], protraction: mix(9, -10, k) };
        p.jambe = { pied: [.082, ay, az], pied_rot: [ta, 0, 0], orteils: 62, genou_vers: [0, -1, .2] }; return p;
      },
      act: { pec: [1, .6], triceps: [.9, .5], delt_ant: [.72, .45], pec_clav: [.7, .42], tri_long: [.65, .4], dentele: [.75, .5], ancone: [.5, .3], coraco: [.4, .25], pec_min: [.38, .25] },
      stab: { droit_abdo: [.45, .42], obl_ext: [.45, .42], obl_int: [.4, .38], transverse: [.4, .38], infra: [.32, .28], subscap: [.32, .28], droit_fem: [.28, .28], vastes: [.18, .18], g_fessier: [.16, .16], erecteurs: [.14, .14] },
      sources: [['Marcolin 2015', '10.4085/1062-6050-50.9.09'], ['Calatayud 2014', '10.3810/psm.2014.11.2097']] },
    { id: 'couche', nom: 'Développé couché', sous: 'Pectoraux, triceps, deltoïde antérieur', duree: 3.2, vue: [50, 24, 3.7, .62], decor: ['banc', 'barre'],
      note: 'La barre est poussée depuis la poitrine. Pectoral et triceps travaillent le plus, devant le deltoïde antérieur.',
      phases: [[0, 'Descente', 'la barre est freinée jusqu’à la poitrine'], [.46, 'Poussée', 'pectoraux et triceps se raccourcissent']], sens: -1,
      f(u, sq) {
        const k = rep(u), p = { bassin: { rot: [-90, 0, 0] }, lombaire: [-7, 0, 0], cou: [8, 0, 0] }; place(sq, p, 'thorax', EPAULE, [0, .545, -.3]);
        const y = mix(1.118, .712, k), z = mix(-.30, -.145, lisse(k)); p.barre = [y, z]; p.bras = { ...saisie([.385, y, z], [0, 1, -.08], [0, .08, 1]), coude_vers: [1, -.85, .55], protraction: mix(2, -12, k), epaule_plus: -6 };
        p.jambe = { ...plat(.2, .60, 14), genou_vers: [.35, 1, .25] }; return p;
      },
      act: { pec: [1, .6], triceps: [.95, .5], pec_clav: [.76, .45], tri_long: [.75, .42], delt_ant: [.72, .45], dentele: [.35, .22], ancone: [.5, .3], coraco: [.4, .25] },
      stab: { infra: [.34, .3], subscap: [.32, .3], flech_av: [.4, .4], biceps: [.18, .2], dorsal: [.16, .26], trap_moy: [.22, .22], rhomboides: [.22, .22], g_fessier: [.16, .12], vastes: [.18, .12] },
      sources: [['Stastny 2017', '10.1371/journal.pone.0171632']] },
    { id: 'militaire', nom: 'Développé militaire', sous: 'Épaules, triceps, trapèze', duree: 3.2, vue: [28, 7, 5.5, 1.18], decor: ['barre'],
      note: 'Le deltoïde lève le bras ; au-dessus de l’horizontale, trapèze et dentelé font tourner la scapula, sinon le bras bloque.',
      phases: [[0, 'Poussée', 'deltoïdes et triceps se raccourcissent'], [.45, 'Retour', 'la barre redescend, freinée']],
      f(u, sq) {
        const k = rep(u), y = mix(1.43, 2.022, k), z = k < .35 ? mix(.128, .135, k / .35) : mix(.135, -.03, lisse((k - .35) / .65)), p = { bassin: { rot: [-2, 0, 0] }, lombaire: [-5 * (1 - k), 0, 0], cou: [-9 * Math.sin(Math.min(1, k * 1.5) * Math.PI), 0, 0] };
        place(sq, p, 'bassin', HANCHE, [0, .855, 0]); p.barre = [y, z]; p.bras = { ...saisie([.30, y, z], [0, 1, -.06], [0, .06, 1]), coude_vers: [mix(.5, 1, k), -1, mix(.55, -.05, k)] }; p.jambe = plat(.13, 0, 12); return p;
      },
      act: { delt_ant: [1, .6], delt_moy: [.86, .5], triceps: [.8, .42], tri_long: [.62, .36], supra: [.62, .4], trap_sup: [.72, .45], dentele: [.7, .45], trap_inf: [.5, .34], trap_moy: [.42, .3], pec_clav: [.5, .3], ancone: [.4, .25] },
      stab: { infra: [.46, .36], subscap: [.36, .3], erecteurs: [.38, .34], flech_av: [.4, .4], obl_ext: [.26, .24], droit_abdo: [.22, .22], transverse: [.28, .26], g_fessier: [.22, .2], vastes: [.16, .14] },
      sources: [['Kohler 2010', '10.1519/JSC.0b013e3181c8655a'], ['Błażkiewicz 2022', '10.3390/s22249762']] },
    { id: 'rowing', nom: 'Rowing buste penché', sous: 'Dos, arrière d’épaule, lombaires', duree: 3, vue: [118, 12, 4, .82], decor: ['barre'],
      note: 'Le dos tire la barre vers le ventre. Les érecteurs du rachis ne bougent presque pas : ils tiennent le buste penché.',
      phases: [[0, 'Tirage', 'les scapulas se rapprochent'], [.45, 'Retour', 'les bras se tendent, la charge est freinée']],
      f(u, sq) {
        const k = rep(u), p = { bassin: { rot: [54, 0, 0] }, lombaire: [-6, 0, 0], cou: [-22, 0, 0] }; place(sq, p, 'bassin', HANCHE, [0, .79, -.17]);
        const y = mix(.522, .80, k), z = mix(.225, .085, k); p.barre = [y, z]; p.bras = { ...saisie([.30, y, z], [0, -1, .04], [0, -.04, -1]), coude_vers: [.5, .55, -1], protraction: mix(12, -14, k), epaule_plus: -4 }; p.jambe = plat(.11, -.03, 10); return p;
      },
      act: { dorsal: [1, .55], trap_moy: [.85, .5], rhomboides: [.85, .5], delt_post: [.82, .5], grand_rond: [.8, .46], infra: [.62, .42], trap_inf: [.62, .4], brachial: [.6, .4], brachiorad: [.58, .38], biceps: [.52, .32], tri_long: [.25, .16] },
      stab: { erecteurs: [.76, .72], multifides: [.66, .62], ischios: [.46, .46], g_fessier: [.4, .4], flech_av: [.6, .56], obl_ext: [.26, .24], transverse: [.3, .3], carre_lomb: [.36, .34], vastes: [.22, .22], soleaire: [.28, .28] },
      sources: [['Fenwick 2009', '10.1519/JSC.0b013e3181942019']] },
    { id: 'curl', nom: 'Curl biceps', sous: 'Fléchisseurs du coude', duree: 2.8, vue: [32, 5, 3.6, 1.06], decor: ['haltere_l', 'haltere_r'],
      note: 'Paume vers l’avant, le biceps et le brachial plient le coude. Le bras reste immobile contre le corps.',
      phases: [[0, 'Montée', 'le biceps se raccourcit et gonfle'], [.45, 'Descente', 'il s’allonge en freinant']],
      f(u, sq) { const k = rep(u), p = { bassin: { rot: [0, 0, 0] } }; place(sq, p, 'bassin', HANCHE, [0, .855, 0]); p.bras = { epaule: [mix(0, 11, k), 9, 0], coude: mix(8, 134, k), pron: 4, poignet: [mix(0, 6, k), 0, 0], prise: 1 }; p.jambe = plat(.11, 0, 10); return p; },
      act: { biceps: [1, .6], brachial: [.95, .6], brachiorad: [.66, .42], supinateur: [.4, .28], coraco: [.22, .16] },
      stab: { flech_av: [.42, .38], delt_ant: [.24, .18], trap_sup: [.18, .16], infra: [.16, .14], erecteurs: [.2, .16], ext_av: [.2, .18] },
      sources: [['Neumann, Kinesiology of the Musculoskeletal System', '']] },
    { id: 'laterales', nom: 'Élévations latérales', sous: 'Deltoïde moyen, supra-épineux', duree: 3, vue: [18, 5, 4, 1.12], decor: ['haltere_l', 'haltere_r'],
      note: 'Le supra-épineux amorce l’écartement du bras, puis le deltoïde moyen prend le relais avec l’aide du trapèze.',
      phases: [[0, 'Montée', 'les bras s’écartent jusqu’à l’horizontale'], [.45, 'Descente', 'le deltoïde freine']],
      f(u, sq) { const k = rep(u), p = { bassin: { rot: [0, 0, 0] } }; place(sq, p, 'bassin', HANCHE, [0, .855, 0]); p.bras = { epaule: [mix(4, 14, k), mix(11, 88, k), 0], coude: mix(14, 18, k), pron: 84, prise: 1 }; p.jambe = plat(.11, 0, 10); return p; },
      act: { delt_moy: [1, .6], supra: [.76, .5], delt_ant: [.56, .36], delt_post: [.5, .32], trap_sup: [.6, .4], dentele: [.52, .34], trap_moy: [.44, .3], trap_inf: [.44, .3] },
      stab: { infra: [.42, .32], subscap: [.34, .26], flech_av: [.34, .32], ext_av: [.36, .32], brachiorad: [.2, .16], erecteurs: [.18, .16] },
      sources: [['Coratella 2020', '10.3390/ijerph17176015']] },
  ] },
  { titre: 'Bas du corps', liste: [
    { id: 'squat', nom: 'Squat', sous: 'Quadriceps, fessiers, adducteurs', duree: 3.4, vue: [24, 8, 4.4, .84], decor: ['barre'],
      note: 'Plus on descend, plus les quadriceps et le grand fessier travaillent. Le dos reste rigide, tenu par les érecteurs.',
      phases: [[0, 'Descente', 'quadriceps et fessiers freinent'], [.46, 'Remontée', 'ils se raccourcissent et poussent']], sens: -1, forme: k => .3 + .7 * k,
      f(u, sq) {
        const k = rep(u), t = mix(2, 40, k), p = { bassin: { rot: [t, 0, 0] }, lombaire: [-8 * k, 0, 0], cou: [-t * .55, 0, 0] }; place(sq, p, 'bassin', HANCHE, [0, mix(.845, .405, k), mix(-.005, -.235, lisse(k))]); p.barreT = [1.395, -.142];
        p.bras = { ...saisie([.36, 1.395, -.142], [-.05, 1, -.12], [0, .12, 1]), repere: 'thorax', coude_vers: [.35, -1, -.5] }; p.jambe = { ...plat(.165, 0, 20), genou_vers: [.42, .1, 1] }; return p;
      },
      act: { vastes: [1, .7], g_fessier: [.82, .45], adducteurs: [.62, .4], droit_fem: [.56, .42], ischios: [.4, .24], soleaire: [.45, .34] },
      stab: { erecteurs: [.68, .56], multifides: [.56, .46], m_fessier: [.4, .34], gastro: [.32, .24], tib_ant: [.22, .3], transverse: [.36, .32], obl_ext: [.3, .26], carre_lomb: [.3, .26], trap_sup: [.2, .18] },
      sources: [['Contreras 2016', '10.1123/jab.2015-0113'], ['Mehls 2022', '10.1519/JSC.0000000000003469'], ['Wang 2021', '10.3389/fnbot.2021.625479']] },
    { id: 'fente', nom: 'Fentes avant', sous: 'Fessiers, quadriceps, équilibre', duree: 6, vue: [66, 8, 4.2, .72], decor: [], alterne: true,
      note: 'Un pas en avant, puis les deux genoux plient. La jambe avant fait l’essentiel du travail ; le moyen fessier empêche le bassin de basculer.',
      phases: [[0, 'Pas en avant', 'la jambe gauche avance'], [.14, 'Descente', 'la cuisse avant freine'], [.27, 'Poussée', 'elle ramène le corps en arrière'], [.5, 'Pas en avant', 'la jambe droite avance'], [.64, 'Descente', 'la cuisse avant freine'], [.77, 'Poussée', 'elle ramène le corps en arrière']],
      f(u, sq) {
        const s = u < .5 ? 'l' : 'r', o = s === 'l' ? 'r' : 'l', v = u % .5 * 2, av = cl(v < .28 ? lisse(v / .28) : v < .68 ? 1 : 1 - lisse((v - .68) / .3)), k = v < .2 ? 0 : v < .52 ? lisse((v - .2) / .32) : v < .56 ? 1 : v < .84 ? 1 - lisse((v - .56) / .28) : 0;
        const lev = v < .28 ? Math.sin(v / .28 * Math.PI) : v > .68 && v < .98 ? Math.sin((v - .68) / .3 * Math.PI) : 0, pas = .72, p = { bassin: { rot: [6 * av, 0, 0] }, lombaire: [-2, 0, 0] };
        const hz = av * pas * mix(.42, .47, k), ta = cl(av * 38 + k * 16, 0, 60); place(sq, p, 'bassin', HANCHE, [0, mix(.853 - .062 * av, .47, k), hz]);
        p['jambe_' + s] = { ...plat(.085, av * pas, 4), genou_vers: [.05, 0, 1] }; p['jambe_' + s].pied[1] += lev * .10; p['jambe_' + s].pied_rot[0] = -lev * 12;
        p['jambe_' + o] = { ...avantPied(sq, .085, .1208 - .0419 - .0, ta, 3), genou_vers: [0, -.4, 1] }; p.bras = { epaule: [2, 30, -28], coude: 82, pron: 60, prise: .25 }; return p;
      },
      lateral: true,
      act: Object.fromEntries([['vastes', .1, 1, .3], ['g_fessier', .08, .82, .2], ['adducteurs', .1, .55, .3], ['ischios', .12, .45, .16], ['droit_fem', .2, .5, .5], ['soleaire', .15, .45, .45], ['gastro', .12, .35, .42]].map(([g, r, av, ar]) => [g, u => { const v = ((u % 1) + 1) % 1; if (v < .5) { const w = v * 2, q = w < .2 ? 0 : w < .55 ? lisse((w - .2) / .35) * .72 : w < .72 ? 1 : 1 - lisse((w - .72) / .22); return mix(r, av, cl(q)); } const w = v * 2 - 1; return mix(r, ar, w < .5 ? lisse(w / .5) : 1 - lisse((w - .55) / .4)); }])),
      stab: { m_fessier: u => { const v = ((u % 1) + 1) % 1; return v < .5 ? .3 + .36 * Math.sin(v * 2 * Math.PI) : .3 + .12 * Math.sin((v - .5) * 2 * Math.PI); }, erecteurs: () => .28, obl_ext: () => .24, transverse: () => .26, tib_ant: u => (u % 1) < .16 ? .5 : .2 },
      sources: [['Krause Neto 2020', '', 'https://pubmed.ncbi.nlm.nih.gov/32132843/']] },
    { id: 'caisse', nom: 'Montée sur caisse', sous: 'Grand fessier, quadriceps (step-up)', duree: 3.6, vue: [58, 8, 4.4, .92], decor: ['caisse'], lateral: 'cote', alterne: true,
      note: 'La jambe posée sur la caisse soulève tout le corps. Une revue de 2020 place cette famille d’exercices en tête pour le grand fessier.',
      phases: [[0, 'Montée', 'la jambe gauche pousse et soulève le corps'], [.42, 'En haut', 'la hanche gauche est tendue'], [.5, 'Descente', 'la même jambe freine']],
      f(u, sq) {
        const k = rep(u, .42, .07), h = .38, zc = .40, p = { bassin: { rot: [mix(17, 3, k) + 7 * Math.sin(Math.PI * k), 0, 0] }, lombaire: [-4 * (1 - k), 0, 0], cou: [mix(-8, 0, k), 0, 0] }, hz = mix(.075, zc - .012, lisse(k * 1.15)), hy = mix(.835, h + .852, k); place(sq, p, 'bassin', HANCHE, [.02, hy, hz]);
        p.jambe_l = { ...plat(.095, zc, 6, h), genou_vers: [.1, 0, 1] }; const q = cl((k - .22) / .78), ta = 44 * cl(k / .22) * (1 - q);
        if (k < .22) p.jambe_r = { ...avantPied(sq, .095, .0789, ta, 5), genou_vers: [.1, 0, 1] }; else { const a = avantPied(sq, .095, .0789, 44, 5).pied, s = lisse(q); p.jambe_r = { pied: [.095, mix(a[1], h + .0685, Math.min(1, s * 2.4)) + .07 * Math.sin(Math.PI * q), mix(a[2], zc, s)], pied_rot: [mix(44, 0, Math.min(1, q * 1.6)), 5, 0], orteils: 0, genou_vers: [.1, 0, 1] }; }
        const b = s => ({ epaule: [s * mix(20, 0, k) + 3, 9, 0], coude: mix(34, 16, k), pron: 50, prise: .3 }); p.bras_l = b(-1); p.bras_r = b(1); return p;
      },
      act: { g_fessier: unCote(1, .55, .12), vastes: unCote(.92, .62, .14), adducteurs: unCote(.5, .34, .1), soleaire: unCote(.48, .34, .3), ischios: unCote(.42, .24, .1), droit_fem: unCote(.4, .3, .3), gastro: unCote(.36, .26, .34) },
      stab: { m_fessier: unCote(.66, .5, .14), erecteurs: () => .34, multifides: () => .3, transverse: () => .28, obl_ext: () => .26, tib_ant: unCote(.24, .26, .3) },
      sources: [['Krause Neto 2020', '', 'https://pubmed.ncbi.nlm.nih.gov/32132843/']] },
    { id: 'terre', nom: 'Soulevé de terre', sous: 'Dos, fessiers, cuisses, poigne', duree: 3.8, vue: [48, 8, 4.3, .78], decor: ['barre'],
      note: 'Bras tendus comme des cordes : ce sont les jambes, puis les hanches, qui lèvent la barre. Le dos ne doit pas s’arrondir.',
      phases: [[0, 'Tirage', 'jambes puis hanches se tendent'], [.45, 'Repose', 'la barre redescend, freinée']], forme: k => 1 - .35 * k,
      f(u, sq) {
        const k = rep(u), y = mix(.226, .79, k), z = mix(.075, .098, k), q = cl(k / .5), r = cl((k - .5) / .5), hy = k < .5 ? mix(.525, .715, q) : mix(.715, .8565, r), hz = k < .5 ? mix(-.285, -.235, lisse(q)) : mix(-.235, .0, lisse(r));
        const t = tronc(hy, hz, y + .086, z + .026, .511), p = { bassin: { rot: [t, 0, 0] }, lombaire: [-5, 0, 0], cou: [-t * .4, 0, 0] }; place(sq, p, 'bassin', HANCHE, [0, hy, hz]);
        p.barre = [y, z]; p.bras = { ...saisie([.265, y, z], [0, -1, 0], [0, 0, -1]), coude_vers: [.4, 0, -1], epaule_plus: -8, protraction: 4 }; p.jambe = { ...plat(.11, 0, 9), genou_vers: [.22, 0, 1] }; return p;
      },
      act: { erecteurs: [1, .7], vastes: [.86, .5], g_fessier: [.8, .45], ischios: [.72, .5], adducteurs: [.55, .38], droit_fem: [.4, .28], soleaire: [.4, .3] },
      stab: { flech_av: [.92, .85], multifides: [.82, .6], carre_lomb: [.56, .44], trap_moy: [.56, .46], trap_sup: [.52, .44], rhomboides: [.44, .38], dorsal: [.42, .36], transverse: [.42, .36], obl_ext: [.36, .3], m_fessier: [.34, .28], tri_long: [.2, .16] },
      sources: [['Martín-Fuentes 2020', '10.1371/journal.pone.0229507']] },
    { id: 'pont', nom: 'Relevé de bassin', sous: 'Grand fessier (hip thrust)', duree: 2.8, vue: [54, 1, 3.6, .45], decor: ['banc2', 'barre'],
      note: 'Épaules calées sur le banc, le grand fessier étend la hanche. C’est l’un des exercices où il est le plus sollicité.',
      phases: [[0, 'Montée', 'le bassin monte, fessiers contractés'], [.45, 'Descente', 'les fessiers freinent']], forme: k => .45 + .55 * k,
      f(u, sq) {
        const k = rep(u, .4, .09), p = { bassin: { rot: [mix(-56, -89, k), 0, 0] }, lombaire: [mix(5, -2, k), 0, 0], cou: [mix(14, 34, k), 0, 0] }; place(sq, p, 'thorax', [0, 1.275, -.137], [0, .432, -.40]); p.barreB = [.905, .128];
        p.bras = { ...saisie([.42, .905, .128], [0, -.75, .66], [0, -.66, -.75]), repere: 'bassin', coude_vers: [1, 0, -.6] }; p.jambe = { ...plat(.13, .43, 10), genou_vers: [.12, 1, .5] }; return p;
      },
      act: { g_fessier: [1, .55], ischios: [.52, .32], adducteurs: [.42, .28], vastes: [.5, .35], m_fessier: [.42, .3] },
      stab: { erecteurs: [.48, .38], multifides: [.4, .32], droit_fem: [.2, .18], obl_ext: [.24, .2], transverse: [.28, .24], soleaire: [.18, .15] },
      sources: [['Krause Neto 2020', '', 'https://pubmed.ncbi.nlm.nih.gov/32132843/']] },
    { id: 'mollets', nom: 'Montée sur pointes', sous: 'Gastrocnémiens, soléaire', duree: 2.6, vue: [146, 3, 2.9, .42], decor: ['marche'],
      note: 'Genou tendu, gastrocnémiens et soléaire tirent ensemble sur le tendon calcanéen. Genou plié, le soléaire prend un peu plus de place.',
      phases: [[0, 'Montée', 'le mollet se raccourcit'], [.45, 'Descente', 'il s’étire sous le bord de la marche']],
      f(u, sq) {
        const k = rep(u), ta = mix(-13, 43, k), P = avantPied(sq, .085, .06, ta, 5, .14), hz = mix(-.035, .025, k), hy = P.pied[1] + Math.sqrt(.7885 ** 2 - (hz - P.pied[2]) ** 2) - .0015, p = { bassin: { rot: [1, 0, 0] } }; if (ta < 0) P.orteils = 0; place(sq, p, 'bassin', HANCHE, [0, hy, hz]);
        p.jambe = P; p.bras = { epaule: [4, 10, 0], coude: 18, pron: 50, prise: .3 }; return p;
      },
      act: { gastro: [1, .6], soleaire: [.92, .6], tib_post: [.5, .34], fibulaires: [.5, .34], flech_ort: [.46, .3] },
      stab: { vastes: [.16, .14], g_fessier: [.14, .12], erecteurs: [.14, .12], m_fessier: [.16, .14] },
      sources: [['Hébert-Losier 2012', '10.1519/JSC.0b013e31824435cf']] },
  ] },
  { titre: 'Abdominaux', liste: [
    { id: 'crunch', nom: 'Crunch', sous: 'Droit de l’abdomen, obliques', duree: 2.8, vue: [58, 16, 3.3, .3], decor: ['tapis'],
      note: 'Les côtes se rapprochent du bassin : c’est la colonne qui s’enroule, pas la hanche. Le psoas travaille donc peu.',
      phases: [[0, 'Enroulement', 'le droit de l’abdomen se raccourcit'], [.45, 'Retour', 'le dos se déroule lentement']], forme: k => .4 + .6 * k,
      f(u, sq) {
        const k = rep(u), p = { bassin: { rot: [mix(-90, -95, k), 0, 0] }, lombaire: [mix(0, 40, k), 0, 0], cou: [mix(6, 30, k), 0, 0] }; place(sq, p, 'bassin', [0, .90, -.146], [0, .012, .1]);
        p.bras = { main: [.112, 1.53, .035], repere: 'crane', prise_main: { doigts: [-.25, .8, -.55], paume: [-1, -.2, .1] }, prise: .15, coude_vers: [1, .15, .2] }; p.jambe = { ...plat(.10, .52, 6), genou_vers: [.06, 1, .3] }; return p;
      },
      act: { droit_abdo: [1, .6], obl_ext: [.62, .38], obl_int: [.6, .36] },
      stab: { transverse: [.5, .36], flech_cou: [.5, .42], scm: [.46, .38], psoas: [.16, .12], droit_fem: [.12, .1] },
      sources: [['Escamilla 2016', '10.1177/1941738116653931']] },
    { id: 'gainage', nom: 'Gainage (planche)', sous: 'Sangle abdominale, sans bouger', duree: 5, vue: [56, 11, 3.6, .3], decor: ['tapis'],
      note: 'Rien ne bouge : les abdominaux empêchent le bas du dos de se creuser. C’est une contraction isométrique.',
      phases: [[0, 'Maintien', 'tout le tronc reste contracté']], fixe: true,
      f(u, sq) {
        const o = Math.sin(u * 2 * Math.PI) * .006, ta = 80, zo = -.86, m = sq.centre('ort1.l'), r = sq.centre('pied.l').clone().sub(m).applyQuaternion(eul([ta, 0, 0])), az = zo + r.z, ay = m.y + r.y, al = 8.6 + o * 40;
        const hy = ay + .789 * Math.sin(rad(al)), hz = az + .789 * Math.cos(rad(al)), p = { bassin: { rot: [90 - al, 0, 0] }, cou: [-14, 0, 0] }; place(sq, p, 'bassin', HANCHE, [0, hy, hz]);
        p.bras = { main: [.135, .058, az + 1.314 * Math.cos(rad(8.6)) + .262], prise_main: { doigts: [-.15, 0, 1], paume: [-1, 0, -.15] }, prise: .85, coude_vers: [.12, -1, -.25], protraction: 8 }; p.jambe = { pied: [.082, ay, az], pied_rot: [ta, 0, 0], orteils: 64, genou_vers: [0, -1, .2] }; return p;
      },
      act: { obl_ext: [.95, .95], droit_abdo: [.9, .9], obl_int: [.85, .85], transverse: [.85, .85] },
      stab: { dentele: [.62, .62], droit_fem: [.55, .55], delt_ant: [.42, .42], vastes: [.4, .4], g_fessier: [.38, .38], pec: [.34, .34], psoas: [.34, .34], dorsal: [.3, .3], erecteurs: [.22, .22], tri_long: [.24, .24] },
      sources: [['Escamilla 2016', '10.1177/1941738116653931']] },
  ] },
  { titre: 'Se déplacer', liste: [
    { id: 'marche', nom: 'Marche', sous: 'Chaque muscle agit au bon moment', duree: MARCHE.T, vitesse0: .5, vue: [62, 6, 4.2, .84], decor: [], tapis: -MARCHE.S / MARCHE.T, alterne: true, lateral: true,
      note: 'Aucun muscle ne reste contracté tout le cycle. Le mollet propulse, le quadriceps amortit, les ischio-jambiers freinent la jambe avant la pose.',
      phases: [[0, 'Pose du talon gauche', 'quadriceps et tibial antérieur amortissent'], [.12, 'Appui gauche', 'le moyen fessier tient le bassin'], [.33, 'Poussée gauche', 'le mollet propulse'], [.5, 'Double appui', 'le poids passe à droite'], [.62, 'Jambe gauche en l’air', 'le psoas l’avance, le pied se relève'], [.86, 'Fin du pas', 'les ischio-jambiers freinent la jambe']],
      f(u, sq) {
        const y = -.043 - .017 * Math.cos(4 * Math.PI * (u - .02)), p = { bassin: { pos: [.021 * Math.sin(2 * Math.PI * (u - .06)), y, 0], rot: [2.5, -5 * Math.cos(2 * Math.PI * u), 2.6 * Math.sin(2 * Math.PI * (u + .02))] } };
        p.lombaire = [-1, 10 * Math.cos(2 * Math.PI * u), -4 * Math.sin(2 * Math.PI * (u + .02))]; p.cou = [0, -5 * Math.cos(2 * Math.PI * u), 1.4 * Math.sin(2 * Math.PI * (u + .02))]; p.jambe_l = pasMarche(u); p.jambe_r = pasMarche(u + .5);
        const b = v => { const c = Math.cos(2 * Math.PI * v); return { epaule: [2 - 19 * c, 9, 0], coude: 22 - 11 * c, pron: 52, prise: .3 }; }; p.bras_l = b(u - .02); p.bras_r = b(u + .48); return p;
      },
      act: { gastro: emg(0, .05, 10, .15, 25, .45, 40, .88, 48, 1, 56, .5, 62, .08, 90, .04), soleaire: emg(0, .05, 8, .2, 20, .5, 40, .92, 48, 1, 56, .45, 62, .06), vastes: emg(0, .72, 6, .88, 14, .6, 22, .2, 28, .04, 88, .04, 95, .36), ischios: emg(0, .66, 8, .5, 16, .15, 25, .05, 78, .05, 86, .5, 94, .82), tib_ant: emg(0, .82, 6, .92, 12, .35, 16, .05, 55, .05, 60, .4, 68, .62, 80, .45, 95, .66), g_fessier: emg(0, .62, 8, .76, 18, .35, 28, .05, 88, .05, 95, .36), psoas: emg(0, .05, 30, .1, 42, .4, 55, .72, 66, .66, 76, .2, 84, .05), droit_fem: emg(0, .4, 8, .4, 18, .1, 50, .1, 58, .46, 66, .46, 74, .1, 92, .1), adducteurs: emg(0, .4, 10, .35, 20, .1, 45, .1, 55, .42, 68, .36, 76, .1, 92, .15), tib_post: emg(0, .2, 10, .4, 40, .7, 50, .6, 60, .05, 92, .05), ext_ort: emg(0, .62, 6, .7, 12, .3, 16, .05, 55, .05, 60, .34, 68, .5, 80, .36, 95, .5) },
      stab: { m_fessier: emg(0, .62, 10, .88, 25, .66, 38, .5, 48, .2, 54, .05, 90, .05, 96, .36), tfl: emg(0, .2, 12, .42, 30, .46, 45, .3, 55, .1, 92, .1), fibulaires: emg(0, .05, 10, .2, 30, .42, 48, .7, 56, .5, 62, .05), erecteurs: emg(0, .5, 10, .3, 20, .1, 42, .1, 50, .5, 60, .3, 70, .1, 92, .1), flech_ort: emg(0, .05, 20, .1, 35, .4, 50, .7, 60, .3, 65, .05), sartorius: emg(0, .05, 50, .1, 60, .46, 72, .36, 80, .05) },
      sources: [['Thompson, Univ. d’Oklahoma', '', 'https://ouhsc.edu/bserdac/dthompso/web/gait/kinetics/mmactsum.htm']] },
    { id: 'course', nom: 'Course', sous: 'Rebond, propulsion, phase de vol', duree: COURSE.T, vitesse0: .5, vue: [62, 6, 4.3, .88], decor: [], tapis: -COURSE.S / COURSE.T, alterne: true, lateral: true,
      note: 'À la différence de la marche, les deux pieds quittent le sol. Quadriceps et mollet encaissent le choc puis rendent l’énergie.',
      phases: [[0, 'Réception gauche', 'quadriceps et mollet amortissent'], [.15, 'Propulsion gauche', 'le mollet et le fessier poussent'], [.34, 'Envol', 'aucun pied au sol'], [.5, 'Réception droite', 'la jambe gauche passe devant'], [.84, 'Envol', 'les ischio-jambiers freinent la jambe gauche']],
      f(u, sq) {
        const y = -.054 - .034 * Math.cos(4 * Math.PI * (u - .165)), p = { bassin: { pos: [.012 * Math.sin(2 * Math.PI * (u + .05)), y, 0], rot: [9, -7 * Math.cos(2 * Math.PI * (u - .02)), 2.5 * Math.sin(2 * Math.PI * (u + .06))] } };
        p.lombaire = [-1, 15 * Math.cos(2 * Math.PI * (u - .02)), -3 * Math.sin(2 * Math.PI * (u + .06))]; p.cou = [-6, -8 * Math.cos(2 * Math.PI * (u - .02)), 0]; p.jambe_l = pasCourse(u); p.jambe_r = pasCourse(u + .5);
        const b = v => { const c = Math.cos(2 * Math.PI * v); return { epaule: [-10 - 32 * c, 13, -14], coude: 92 + 8 * c, pron: 60, prise: .55 }; }; p.bras_l = b(u); p.bras_r = b(u + .5); return p;
      },
      act: { vastes: emg(0, .84, 8, 1, 18, .7, 28, .15, 34, .05, 80, .05, 90, .42), gastro: emg(0, .62, 10, .92, 22, 1, 30, .5, 36, .05, 85, .05, 94, .42), soleaire: emg(0, .6, 10, .95, 22, 1, 30, .45, 36, .05, 85, .05, 94, .36), g_fessier: emg(0, .82, 8, .96, 20, .55, 30, .1, 75, .1, 88, .62), ischios: emg(0, .66, 12, .56, 25, .5, 34, .3, 45, .15, 65, .2, 78, .76, 90, .92), psoas: emg(0, .08, 20, .2, 32, .72, 45, .86, 58, .5, 68, .1, 90, .06), droit_fem: emg(0, .5, 10, .6, 20, .3, 30, .2, 38, .52, 50, .52, 60, .15, 88, .15), tib_ant: emg(0, .5, 8, .2, 30, .1, 38, .5, 55, .52, 80, .46, 95, .72), adducteurs: emg(0, .4, 10, .3, 25, .3, 36, .52, 48, .3, 85, .2) },
      stab: { m_fessier: emg(0, .72, 10, .92, 22, .5, 32, .1, 80, .1, 92, .52), erecteurs: emg(0, .52, 12, .3, 30, .1, 44, .2, 50, .52, 62, .3, 80, .1), tib_post: emg(0, .4, 10, .7, 24, .6, 32, .1, 90, .1), fibulaires: emg(0, .4, 10, .66, 24, .66, 32, .1, 90, .1), obl_ext: emg(0, .34, 25, .22, 50, .34, 75, .22), biceps: () => .26, brachial: () => .3, delt_post: emg(0, .4, 20, .15, 60, .1, 85, .36), delt_ant: emg(0, .1, 35, .34, 60, .3, 80, .1) },
      sources: [['Chumanov 2012', '10.1016/j.gaitpost.2012.02.023']] },
    { id: 'saut', nom: 'Saut vertical', sous: 'Des hanches vers les chevilles', duree: 2.6, vitesse0: .5, vue: [46, 6, 4.6, 1.0], decor: [],
      note: 'L’élan étire les muscles, qui se détendent ensuite dans l’ordre : hanche, genou, puis cheville tout à la fin.',
      phases: [[0, 'Élan', 'le corps descend, les muscles s’étirent'], [.33, 'Poussée', 'fessiers, quadriceps, puis mollets'], [.45, 'Vol', 'les muscles se relâchent'], [.655, 'Réception', 'quadriceps et mollets amortissent']],
      f(u, sq) {
        const K = SAUT(u), [hy, hz, t, ta, bf, bc, sol] = K, p = { bassin: { rot: [t, 0, 0] }, lombaire: [-t * .12, 0, 0], cou: [-t * .4, 0, 0] }; place(sq, p, 'bassin', HANCHE, [0, hy, hz]);
        const P = avantPied(sq, .105, .06, Math.max(0, ta), 7); P.pied[1] += sol; P.orteils = Math.max(0, ta) * (sol > .001 ? Math.max(0, 1 - sol * 9) : 1); p.jambe = { ...P, genou_vers: [.2, 0, 1] }; p.bras = { epaule: [bf, 14, 0], coude: bc, pron: 55, prise: .2 }; return p;
      },
      act: { vastes: u => bosse(u, .3, .43, .5) + .85 * bosse(u, .66, .72, .84), g_fessier: u => .95 * bosse(u, .24, .37, .46) + .5 * bosse(u, .66, .73, .86), gastro: u => bosse(u, .37, .44, .475) + .7 * bosse(u, .63, .68, .78), soleaire: u => .95 * bosse(u, .33, .44, .475) + .75 * bosse(u, .64, .69, .82), droit_fem: u => .62 * bosse(u, .27, .37, .46) + .45 * bosse(u, .66, .72, .82), ischios: u => .6 * bosse(u, .2, .36, .45) + .35 * bosse(u, .64, .72, .84), adducteurs: u => .5 * bosse(u, .24, .38, .46) + .4 * bosse(u, .66, .73, .86) },
      stab: { erecteurs: u => .7 * bosse(u, .12, .34, .45) + .45 * bosse(u, .66, .73, .88), delt_ant: u => .6 * bosse(u, .3, .42, .55), tib_ant: u => .35 * bosse(u, .05, .16, .3) + .3 * bosse(u, .5, .6, .68), m_fessier: u => .4 * bosse(u, .25, .38, .46) + .4 * bosse(u, .66, .72, .84), tib_post: u => .5 * bosse(u, .35, .44, .48) + .4 * bosse(u, .64, .69, .8), droit_abdo: u => .3 * bosse(u, .4, .5, .62) },
      sources: [['Čoh 2015', '', 'https://pubmed.ncbi.nlm.nih.gov/26434025/']] },
  ] },
];
const bosse = (u, a, m, b) => u <= a || u >= b ? 0 : u < m ? lisse((u - a) / (m - a)) : 1 - lisse((u - m) / (b - m));
// saut : hauteur et avancée des hanches, inclinaison, talon, bras (flexion, coude), hauteur du pied au-dessus du sol
const SAUT = (() => {
  const T = 2.6, decolle = .45, pose = .655, tv = (pose - decolle) * T / 2, h = 9.81 * tv * tv / 2;
  const K = [[0, .855, 0, 1, 0, 4, 14], [10, .82, -.02, 8, 0, -12, 14], [25, .60, -.15, 38, 2, -46, 18], [33, .565, -.165, 42, 5, -34, 24], [40, .72, -.075, 22, 18, 60, 30], [45, .925, .012, 2, 56, 150, 22], [50, .919, .01, 0, 50, 168, 16], [60, .904, .0, 2, 34, 120, 26], [65.5, .914, -.005, 5, 42, 80, 30], [73, .67, -.12, 30, 0, 30, 34], [84, .80, -.045, 13, 0, 10, 22], [94, .853, -.003, 2, 0, 4, 15]];
  const c = courbe(K); return u => { const r = c(u), t = (u - decolle) * T, s = u > decolle && u < pose ? h - 9.81 * (t - tv) ** 2 / 2 : 0; r[0] += s; r.push(Math.max(0, s)); return r; };
})();
