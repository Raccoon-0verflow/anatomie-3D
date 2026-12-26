// Page Anatomie : couches à montrer ou à cacher, fiche de la pièce touchée, régions.
import * as THREE from 'three';
import { structures, etat } from './donnees.js';
import { COUCHES, vue, appliquer, caches, majVisibles, isoler, estIsole, boite } from './corps.js';
import { cam, ctl, vole, redessine, eclaire, recul, reglages } from './scene.js';
import { fiche } from './fiches.js';
import { REGIONS, adresse, decoupe } from './catalogue.js';
import { ANGLES, PROFONDES } from './angles.js';
import { avis } from './avis.js';
const $ = id => document.getElementById(id), maj = s => s && s[0].toUpperCase() + s.slice(1), COTE = { l: 'côté gauche', r: 'côté droit', '': '' }, V = (x, y, z) => new THREE.Vector3(x, y, z);
let sq, sel = null, actif = false, ici = 'corps', avant = null;

// ------------------------------------------------------------------ caméra
/** Direction d'où l'on voit le mieux une pièce : mesurée d'avance pour les muscles et les os, sinon devinée d'après sa place. */
export function direction(s, c) {
  const g = ANGLES[s.en]; if (g) { const a = g[0] * (s.cote === 'r' ? -1 : 1) * Math.PI / 180, e = g[1] * Math.PI / 180; return V(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)); }
  return V(c.x * 2.2, .15, Math.abs(c.z) < .02 ? 1 : Math.sign(c.z)).normalize();
}
/** Muscle ou os que les autres muscles cachent : on ne le voit qu'en l'isolant. */
export const profonde = s => (s.couche === 'muscles' || s.couche === 'os') && PROFONDES.has(s.en);
export function vaVers(id, k = 1) { const { c, r } = boite([id], sq); vole(c.clone().addScaledVector(direction(structures[id], c), Math.max(.3, r * 5.2) * k * recul(.8)), c); }
function cadre(id) {
  const z = REGIONS.find(r => r[0] === id)?.[2]; if (!z) { const d = 4.05 * recul(.55); return vole(V(d * .38, 1.05, d * .92), V(0, .865, 0), .9); }
  const c = V(z[0], z[1], z[2]); vole(c.clone().add(V(z[0] * 1.6 + .25, .1, 1).normalize().multiplyScalar(z[3] * 5.4 * recul(.8))), c, .9);
}

// ------------------------------------------------------------------ fiche
export function choisir(id) {
  if (sel !== null) etat(sel, 2, 0); sel = id ?? null; const s = sel === null ? null : structures[sel]; $('f-vide').hidden = !!s; $('f-plein').hidden = !s; if (!s) remets();
  if (s) {
    etat(sel, 2, 1); const f = s.couche === 'muscles' && fiche(s.en), [t, chef] = s.couche === 'muscles' ? decoupe(s.nom) : [s.nom, ''], d = $('f-info'), l = (t, v) => { if (!v) return; const g = document.createElement('div'), a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = t; b.textContent = v; g.append(a, b); d.append(g); };
    $('f-nom').textContent = t; $('f-nom').className = t.length > 22 || /[^ -]{13}/.test(t) ? 'long' : ''; $('f-part').textContent = maj([chef, COTE[s.cote]].filter(Boolean).join(', ')) || COUCHES[s.couche][0]; d.textContent = '';
    if (s.couche === 'insertions') l('Zone d’attache', s.en.endsWith('#o') ? 'Origine du muscle' : 'Terminaison du muscle'); else if (!f && (chef || s.cote)) l('Couche', COUCHES[s.couche][0]);
    if (f) { l('Origine', f[3]); l('Terminaison', f[4]); l('Innervation', f[1]); l('Action', f[2]); } l('En anglais', s.en.replace(/#[oe]$| \(\/\/.*$/, ''));
    $('f-note').textContent = s.couche === 'muscles' && !f ? 'Pas encore de fiche détaillée pour ce muscle.' : ''; if (estIsole()) isoleSel(); $('fiche').scrollTop = 0;
  }
  redessine(3);
}
function isoleSel() { const s = structures[sel]; avant ??= vue.insertions.vis; isoler(x => x.couche === 'os' || x.id === sel || (x.couche === 'insertions' && x.pour?.includes(s.en) && x.cote === s.cote)); vue.insertions.vis = true; vue[s.couche].vis = true; vue.os.vis = true; appliquer(); majCases(); $('f-isoler').setAttribute('aria-pressed', true); }
/** Fin d'« Isoler » : les insertions reprennent leur réglage d'avant. */
function remets() { if (!estIsole()) return; isoler(null); if (avant !== null) vue.insertions.vis = avant; avant = null; appliquer(); majCases(); $('f-isoler').setAttribute('aria-pressed', false); }
/** Amène une pièce sous les yeux : sa couche s'allume, ce qui la recouvre devient transparent ou s'en va. */
function voir(id) {
  const s = structures[id], v = vue[s.couche]; caches.delete(id); remets(); if (!v.vis || v.op < .3) { v.vis = true; v.op = Math.max(v.op, .3); }
  if (s.couche !== 'peau') { vue.peau.vis = false; if (s.couche !== 'fascias') vue.fascias.vis = false; if (!['muscles', 'fascias', 'os'].includes(s.couche) && vue.muscles.vis) vue.muscles.op = Math.min(vue.muscles.op, .28); if (['muscles', 'fascias'].includes(s.couche)) v.op = 1; }
  appliquer(); majCases(); majVisibles(); choisir(id); vaVers(id);
  if (profonde(s)) { isoleSel(); avis(`${s.couche === 'os' ? 'Os caché par les muscles, montré avec le squelette seul' : 'Muscle profond, montré seul sur les os'}. « Isoler » remet le reste.`); }
}

// ------------------------------------------------------------------ couches
const cases = {};
function majCases() { for (const [k, c] of Object.entries(cases)) { const v = vue[k], p = Math.round(v.op * 100); c.b.checked = v.vis; c.d.classList.toggle('on', v.vis); c.r.value = p; c.r.style.setProperty('--v', (p - 8) / .92 + '%'); c.o.textContent = p + ' %'; } }
function ligne(k, [nom, couleur]) {
  const d = document.createElement('div'); d.className = 'couche' + (k === 'muscles' ? ' regle' : ''); d.style.setProperty('--k', couleur);
  d.innerHTML = `<label><input type="checkbox" id="c-${k}"><span>${nom}</span></label><button class="op" type="button" aria-expanded="${k === 'muscles'}" aria-controls="r-${k}" title="Régler l’opacité"></button><input type="range" min="8" max="100" id="r-${k}" aria-label="Opacité : ${nom}">`;
  const [b, r] = d.querySelectorAll('input'), o = d.querySelector('button'); cases[k] = { d, b, r, o };
  b.onchange = () => { vue[k].vis = b.checked; appliquer(); majCases(); }; r.oninput = () => { vue[k].op = r.value / 100; appliquer(); majCases(); }; o.onclick = () => o.setAttribute('aria-expanded', d.classList.toggle('regle')); return d;
}
export const reprend = v => { for (const k in v) if (vue[k]) Object.assign(vue[k], { vis: !!v[k].vis, op: +v[k].op || 1 }); appliquer(); majCases(); };

export function init(squelette) {
  sq = squelette; $('liste-couches').append(...Object.entries(COUCHES).map(([k, c]) => ligne(k, c))); majCases();
  $('a-voir').onclick = () => { caches.clear(); remets(); for (const [k, c] of Object.entries(COUCHES)) Object.assign(vue[k], { vis: c[2], op: 1 }); appliquer(); majCases(); };
  $('f-isoler').onclick = () => { if (estIsole()) remets(); else isoleSel(); };
  $('f-masquer').onclick = () => { caches.add(sel); choisir(null); majVisibles(); }; $('f-centrer').onclick = () => vaVers(sel);
  addEventListener('keydown', e => { if (actif && !reglages.dort && e.key === 'Escape' && sel !== null && !/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) choisir(null); });
}
export function entrer(id, piece) { actif = true; sq.repos(); majCases(); appliquer(); majVisibles(); eclaire(V(0, .85, 0), 1.0); va(id, piece); }
export function va(id, piece) {
  ici = id; $('r-titre').textContent = REGIONS.find(r => r[0] === id)[1]; if (!piece) { choisir(null); cadre(id); return; }
  const s = structures.find(s => s.couche !== 'insertions' && s.cote !== 'r' && adresse(s.en) === piece); if (s) voir(s.id); else { choisir(null); cadre('corps'); avis('Cette pièce n’existe pas dans le modèle.'); }
}
export const recadre = () => { if (sel === null) cadre(ici); else vaVers(sel); };
export function sortir() { actif = false; choisir(null); }
export const clic = h => choisir(h && h.id !== sel ? h.id : null), pas = () => false;
