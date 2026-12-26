// Page Quiz : toucher la bonne pièce sur le corps, ou choisir le nerf ou l'action d'un muscle.
import * as THREE from 'three';
import { structures, etat } from './donnees.js';
import * as corps from './corps.js';
import { redessine, eclaire, vole, recul } from './scene.js';
import { fiche } from './fiches.js';
import { QUIZ, decoupe } from './catalogue.js';
import { VISIBLES } from './angles.js';
import { vaVers, profonde } from './anatomie.js';
const $ = id => document.getElementById(id), hasard = a => a[Math.random() * a.length | 0];
let sq, mode = null, bon = 0, total = 0, cible = null, fige = false, minuteur = 0, avant = null, allume = [], vus = [];

const connus = () => structures.filter(s => s.couche === 'muscles' && s.cote !== 'r' && fiche(s.en));
/** Seules les pièces qu'on voit sans rien enlever sont demandées : on peut toujours les toucher. */
const touchables = () => structures.filter(s => s.cote !== 'r' && VISIBLES.includes(s.en) && (s.couche === 'os' || (s.couche === 'muscles' && fiche(s.en))));
const nom = s => { const [t, chef] = s.couche === 'muscles' ? decoupe(s.nom) : [s.nom, '']; return [t, chef]; };
const eteint = () => { for (const i of allume) etat(i, 2, 0); allume = []; }, eclairePiece = id => { etat(id, 2, 1); allume.push(id); redessine(3); };
/** Allume une pièce et tourne vers elle ; si les muscles la cachent, elle reste seule avec les os. */
function devoile(s, k) { if (profonde(s)) corps.isoler(x => x.couche === 'os' || x.id === s.id); eclairePiece(s.id); vaVers(s.id, k); }
function pose(titre, [t, chef]) { const b = document.createElement('b'); b.textContent = t; $('q-texte').replaceChildren(titre, b, ...(chef ? [chef] : [])); }
function retour(titre, suite) { const b = document.createElement('b'); b.textContent = titre; $('q-retour').replaceChildren(b, ...(suite ? [document.createElement('br'), suite] : [])); }

function question() {
  clearTimeout(minuteur); eteint(); fige = false; $('q-choix').replaceChildren(); $('q-retour').replaceChildren(); $('q-suite').hidden = true; $('q-aide').hidden = mode !== 'trouver'; if (corps.estIsole()) corps.isoler(null);
  const L = (mode === 'trouver' ? touchables() : connus()).filter(s => !vus.includes(s.en)); cible = hasard(L); vus.push(cible.en); if (vus.length > 40) vus.shift();
  if (mode === 'trouver') { pose('Touche cette pièce :', nom(cible)); redessine(); return; }
  const f = fiche(cible.en), k = Math.random() < .5 ? 1 : 2, faux = new Set(); while (faux.size < 3) { const x = fiche(hasard(connus()).en)[k]; if (x !== f[k]) faux.add(x); }
  pose(k === 1 ? 'Quel nerf commande ce muscle ?' : 'Que fait ce muscle ?', nom(cible)); devoile(cible, 1.35);
  const R = [f[k], ...faux]; for (let i = R.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [R[i], R[j]] = [R[j], R[i]]; }
  $('q-choix').replaceChildren(...R.map(r => { const b = document.createElement('button'); b.type = 'button'; b.textContent = r; b.dataset.juste = r === f[k]; b.onclick = () => { if (fige) return; const ok = r === f[k]; for (const x of $('q-choix').children) { x.disabled = true; if (x.dataset.juste === 'true') x.className = 'bon'; } if (!ok) b.className = 'faux'; note(ok); }; return b; }));
}
/** Juste : la suite vient toute seule. Raté : on laisse le temps de regarder la bonne réponse. */
function note(ok, detail = '') { fige = true; total++; if (ok) bon++; score(); retour(ok ? 'Juste.' : 'Raté.', detail); $('q-aide').hidden = true; if (ok) minuteur = setTimeout(question, 1300); else $('q-suite').hidden = false; }
const score = () => { $('q-score').textContent = total ? `Score : ${bon} sur ${total}` : ''; };
function montre(cote) { const s = structures.find(x => x.en === cible.en && x.cote === cote) || cible; devoile(s, 1.5); }

export function clic(h) {
  if (mode !== 'trouver' || fige || !h) return; const s = structures[h.id]; if (s.en === cible.en) { eclairePiece(s.id); note(true); return; }
  note(false, `Tu as touché : ${corps.nomComplet(s)}. La bonne pièce est en ambre.`); montre(s.cote || 'l');
}
/** Le nom sous la souris donnerait la réponse. */
export const survol = () => true, pas = () => false;
export function init(squelette) { sq = squelette; $('q-suite').onclick = question; $('q-aide').onclick = () => { if (fige) return; note(false, 'La voici, en ambre.'); montre('l'); }; }
export function entrer(id) {
  avant = Object.fromEntries(Object.entries(corps.vue).map(([k, v]) => [k, { ...v }])); for (const [k, v] of Object.entries(corps.vue)) { v.vis = ['muscles', 'os', 'ligaments'].includes(k); v.op = 1; } mode = null;
  sq.repos(); corps.appliquer(); corps.majVisibles(); eclaire(new THREE.Vector3(0, .85, 0), 1.0); va(id);
}
export function va(id) {
  if (mode === id) return; mode = id; bon = total = 0; vus = []; $('q-titre').textContent = QUIZ.find(q => q[0] === id)[1]; score(); entier(); question();
}
function entier() { const d = 4.05 * recul(.55); vole(new THREE.Vector3(d * .38, 1.05, d * .92), new THREE.Vector3(0, .865, 0), .6); }
export const recadre = () => { if (mode === 'muscles') vaVers(cible.id, 1.35); else if (!fige) entier(); };
export function sortir() { clearTimeout(minuteur); eteint(); mode = null; cible = null; corps.isoler(null); Object.assign(corps.vue, avant); corps.appliquer(); }
export const etatQuiz = () => ({ mode, bon, total, cible, fige });
