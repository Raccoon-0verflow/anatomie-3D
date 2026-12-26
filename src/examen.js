// La fenêtre 3D commune à Anatomie, Mouvements, Chirurgie et Quiz : chargement du corps, souris et doigts, repères, échelle.
import * as THREE from 'three';
import { chargeJSON, structures } from './donnees.js';
import { Squelette } from './squelette.js';
import * as mat from './matieres.js';
import * as S from './scene.js';
import * as corps from './corps.js';
import * as anatomie from './anatomie.js';
import * as quiz from './quiz.js';
import * as mouvements from './mouvements.js';
import * as chirurgie from './chirurgie.js';

const $ = id => document.getElementById(id), PAGES = { anatomie, quiz, mouvements, chirurgie }, TOTAL = 25.7e6; let actif = null, sq = null, pret = null;

// ------------------------------------------------------------------ chargement, une seule fois
export const prepare = () => pret ||= (async () => {
  $('examen').classList.add('attend'); let recu = 0; const avance = n => { recu += n; const p = Math.min(99, recu / TOTAL * 100); $('avance').value = p; $('recu').textContent = Math.round(p) + ' %'; };
  const rig = await chargeJSON('models/rig.json'); sq = new Squelette(rig); mat.commun.uOs = sq.uOs; mat.nbOs(rig.os.length); mat.champs(await chargeJSON('models/champs.json'), rig.os);
  await corps.charger(['os', 'muscles', 'liens', 'reseaux', 'organes', 'peau'], rig, avance);
  for (const m of Object.values(PAGES)) m.init(sq); pointeur(); $('examen').classList.remove('attend'); $('charge').hidden = true;
  $('qualite').onchange = () => { S.reglages.ao = $('qualite').checked; S.redessine(3); };
  document.addEventListener('pointerdown', e => { const a = $('affichage'); if (a.open && !a.contains(e.target)) a.open = false; });
  let forme = 0; new ResizeObserver(() => { const [L, H] = S.fenetre(), f = L / H; if (forme && Math.abs(f / forme - 1) < .12) return; if (forme && actif && !S.reglages.dort) PAGES[actif].recadre?.(); forme = f; }).observe($('cadre'));   // fenêtre d'une autre forme : on recadre le sujet
  S.taille(); S.cam.position.set(1.7, 1.05, 4); S.ctl.target.set(0, .82, 0); S.ctl.update(); return true;
})();

/** Affiche une page 3D. Revenir sur la même page reprend où on en était. */
let lance = false;
export function ouvre(page, id, piece) {
  S.reglages.dort = false; $('avis').hidden = true; $('affichage').open = false; S.taille();
  if (actif === page) PAGES[page].va(id, piece); else { if (actif) PAGES[actif].sortir(); $('legende').textContent = ''; actif = page; PAGES[page].entrer(id, piece); }
  $('examen').scrollTop = 0; for (const c of document.querySelectorAll('.colonne')) c.scrollTop = 0;
  if (!lance) { lance = true; S.demarre(dt => { const r = PAGES[actif].pas(dt); reperes(); return r; }); essais(); }
}
/** Une page sans 3D est affichée : plus rien ne tourne, le corps reste en mémoire. */
export function dort() { S.reglages.dort = true; $('bulle').hidden = true; }
export const ton = () => { mouvements.ton(); S.redessine(3); };

// ------------------------------------------------------------------ souris et doigts
function pointeur() {
  const visibles = () => [...Object.values(corps.pieces).filter(p => p.m.visible && p.m.material.opacity > .35).map(p => p.m), ...(PAGES[actif].objetsVises?.() || [])]; S.canvas.vises = visibles; let appui = null, attente = 0; const bulle = $('bulle');
  S.canvas.addEventListener('pointerdown', e => { bulle.hidden = true; if (PAGES[actif].prise?.(e)) { appui = null; e.stopImmediatePropagation(); return; } appui = [e.clientX, e.clientY]; }, { capture: true });
  S.canvas.addEventListener('pointerup', e => { if (appui && Math.hypot(e.clientX - appui[0], e.clientY - appui[1]) < 5) PAGES[actif].clic(S.vise(e.clientX, e.clientY, visibles(), true), e); appui = null; });
  S.canvas.addEventListener('pointerleave', () => { bulle.hidden = true; });
  S.canvas.addEventListener('pointermove', e => {
    if (appui || e.buttons || e.pointerType === 'touch' || performance.now() - attente < 70 || (actif === 'mouvements' && mouvements.enLecture())) return; attente = performance.now();
    if (PAGES[actif].survol?.(e)) return; const h = S.vise(e.clientX, e.clientY, visibles()), s = h && structures[h.id]; bulle.hidden = !s; if (s) { bulle.textContent = corps.nomComplet(s); bulle.style.left = Math.min(e.clientX, innerWidth - 270) + 'px'; bulle.style.top = Math.min(e.clientY, innerHeight - 60) + 'px'; }
  });
}

// ------------------------------------------------------------------ repères : côtés du corps, vue, échelle
const LONGUEURS = [.005, .01, .02, .05, .1, .2, .5], q = new THREE.Quaternion(), d = new THREE.Vector3(), r = new THREE.Vector3(); let vuA = 0, cle = '';
const COTES = { x: ['D', 'G'], y: ['Pieds', 'Tête'], z: ['Arrière', 'Avant'] }, fort = v => { const L = [['x', v.x], ['y', v.y], ['z', v.z]].sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])); return L[0]; };
const nomVue = v => { if (Math.abs(v.y) > .8) return v.y > 0 ? 'Vu de la tête' : 'Vu des pieds'; const a = Math.abs(Math.atan2(v.x, v.z)) * 180 / Math.PI, c = v.x > 0 ? 'gauche' : 'droit'; return a < 26 ? 'Face' : a < 62 ? 'Trois quarts face' : a < 118 ? 'Profil ' + c : a < 158 ? 'Trois quarts dos' : 'Dos'; };
/** Le repère est celui du thorax : il reste juste quand le corps se penche ou s'allonge. */
function reperes() {
  const t = performance.now(); if (t - vuA < 130) return; vuA = t; const b = sq.dq[sq.ix.thorax * 2]; q.set(b.x, b.y, b.z, b.w).normalize().invert();
  d.subVectors(S.cam.position, S.ctl.target); const dist = d.length(); d.normalize().applyQuaternion(q); r.setFromMatrixColumn(S.cam.matrixWorld, 0).applyQuaternion(q); const [L, H] = S.fenetre(), [axe, v] = fort(r), [a, z] = v > 0 ? COTES[axe] : [...COTES[axe]].reverse();
  const m = H / 2 / Math.tan(S.cam.fov * Math.PI / 360) / dist, l = LONGUEURS.filter(x => x * m <= Math.min(130, L * .26)).at(-1) || LONGUEURS[0], vue = actif === 'chirurgie' ? '' : nomVue(d), c = [vue, a, z, l, Math.round(l * m)].join();
  if (c === cle) return; cle = c; $('orient').textContent = vue; $('rep-g').textContent = a; $('rep-d').textContent = z; $('echelle').textContent = l < .01 ? `${l * 1000} mm` : `${Math.round(l * 100)} cm`; $('echelle').style.width = l * m + 'px';
}

// ------------------------------------------------------------------ mise à jour de la page : on retrouve la même vue
export const etatCourant = () => actif && { o: actif, cam: [...S.cam.position.toArray(), ...S.ctl.target.toArray()], vue: actif === 'anatomie' ? corps.vue : null, m: actif === 'mouvements' ? mouvements.courant() : null };
export function reprend(x) { try { if (x?.o !== actif || actif === 'chirurgie') return; if (x.vue) anatomie.reprend(x.vue); if (x.m) mouvements.reprend(x.m); if (x.cam?.length === 6) S.vole(new THREE.Vector3(...x.cam.slice(0, 3)), new THREE.Vector3(...x.cam.slice(3)), .001); } catch { } }
/** Poignées des essais automatiques (?test). */
function essais() { if (new URLSearchParams(location.search).has('test')) Object.assign(window, { T: { S, sq, corps, structures, PAGES, THREE, mat, page: () => actif, vue(p, c) { S.vole(new THREE.Vector3(...p), new THREE.Vector3(...c), .001); }, fige() { for (let i = 0; i < 40; i++) S.ctl.update(); } }, pret: true }); }
