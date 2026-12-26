// Le corps : couches, matières, visibilité.
import * as THREE from 'three';
import { structures, etat, groupe } from './donnees.js';
import * as mat from './matieres.js';
import { scene, ombres, redessine } from './scene.js';

// clé : [nom, pastille, visible au départ, groupe de fichier]
export const COUCHES = {
  peau: ['Peau', '#c08b72', false, 'peau'], muscles: ['Muscles', '#a33426', true, 'muscles'], fascias: ['Fascias et enveloppes', '#d8d0c2', false, 'liens'], insertions: ['Insertions', '#2f6fb5', false, 'liens'],
  os: ['Os et dents', '#d9cba8', true, 'os'], ligaments: ['Ligaments et disques', '#b9b199', true, 'liens'], arteres: ['Artères', '#b01217', false, 'reseaux'], veines: ['Veines', '#2c4f8f', false, 'reseaux'],
  nerfs: ['Nerfs', '#e3b52e', false, 'reseaux'], cerveau: ['Cerveau et œil', '#d9a79b', false, 'organes'], organes: ['Organes', '#b5675a', false, 'organes'],
};
export const vue = Object.fromEntries(Object.entries(COUCHES).map(([k, c]) => [k, { vis: c[2], op: 1 }]));
export const pieces = {};                                        // couche -> { m : maillage, pre : passe de profondeur }
const MAT = { peau: mat.peau, muscles: mat.muscle, fascias: mat.fascia, insertions: mat.insertion, os: mat.os, ligaments: mat.ligament,
  arteres: () => mat.uni('.52,.02,.03', '.72,.05,.05', .3), veines: () => mat.uni('.05,.10,.30', '.10,.18,.46', .3), nerfs: () => mat.uni('.72,.50,.08', '.93,.72,.22', .4), cerveau: () => mat.organe(true), organes: () => mat.organe(false) };
const TEINTE = [[/ventric.*lung|lung|poumon/i, .72, .44, .42], [/bronch|trachea|larynx|epiglottis|pharynx/i, .74, .62, .56], [/liver/i, .36, .085, .055], [/gallbladder|bile/i, .16, .30, .10], [/stomach/i, .72, .36, .30], [/duoden|jejun|ileum|appendi/i, .74, .40, .33], [/colon|taenia/i, .66, .38, .28], [/pancrea/i, .78, .56, .34], [/spleen/i, .34, .06, .09], [/kidney/i, .42, .12, .09], [/renal pelvis|ureter|bladder/i, .76, .58, .46], [/suprarenal|thyroid|gland|thymus|hypophysis|prostate/i, .74, .50, .34],
  [/leaflet/i, .84, .72, .62], [/ventricle|atrium|papillary/i, .50, .07, .06], [/oesophag|tongue|gingiva|mucosa|palate|uvula/i, .70, .30, .28], [/cornea|sclera|lens/i, .86, .87, .86], [/iris/i, .20, .32, .36], [/lobule|culmen|declive|folium|vermis|flocculus|tonsil|tuber|pyramis|central lob/i, .66, .42, .36], [/white matter|callosum|fornix|commissure|peduncle|pons|medulla|midbrain|optic/i, .84, .76, .68], [/sulcus|sulci|Fis/i, .60, .37, .34], [/ventricle|plexus/i, .40, .52, .66]];
export function teinteOrgane(en, cerveau) { for (const [r, ...c] of TEINTE) if (r.test(en)) return cerveau && /ventricle/i.test(en) ? [.40, .52, .66] : c; return cerveau ? [.80, .56, .50] : [.70, .42, .36]; }
export const matieres = {}, matOmbre = {}; let pre = null, omb = null;

export async function charger(noms, rig, avance) {
  for (const g of noms) {
    const lots = await groupe(g, rig, avance);
    for (const [c, geo] of Object.entries(lots)) {
      if (c === 'cerveau' || c === 'organes') {
        const t = new Uint8Array(geo.attributes.position.count * 3); for (const s of structures) if (s.couche === c) { const k = teinteOrgane(s.en, c === 'cerveau').map(x => x * 255 | 0); for (let i = s.v0; i < s.v0 + s.nv; i++) t.set(k, i * 3); }
        geo.setAttribute('aCoul', new THREE.BufferAttribute(t, 3, true));
      }
      omb ||= mat.profondeur(true); pre ||= mat.profondeur(false); matieres[c] ||= MAT[c]();
      const m = new THREE.Mesh(geo, matieres[c]), p = new THREE.Mesh(geo, pre);
      for (const x of [m, p]) { x.frustumCulled = false; x.matrixAutoUpdate = false; x.name = c; } m.customDepthMaterial = omb; m.receiveShadow = true; m.castShadow = c !== 'insertions';
      pieces[c] = { m, pre: p }; scene.add(p, m);
    }
  }
  appliquer();
}
export const matOmbres = () => omb;
const PROF = ['os', 'cerveau', 'ligaments', 'organes', 'nerfs', 'arteres', 'veines', 'insertions', 'muscles', 'fascias', 'peau'];
export function appliquer() {
  for (const [c, p] of Object.entries(pieces)) {
    const v = vue[c], tr = v.op < .995, m = p.m.material; p.m.visible = v.vis && v.op > .01;
    if (m.transparent !== tr) { m.transparent = tr; m.needsUpdate = true; } m.opacity = v.op; m.depthWrite = !tr; m.depthFunc = THREE.LessEqualDepth;
    // couche transparente : la profondeur est posée d'abord, sinon l'intérieur et l'extérieur se mélangent
    const r = 10 + PROF.indexOf(c) * 2; p.pre.visible = p.m.visible && tr; p.pre.renderOrder = r; p.m.renderOrder = tr ? r + 1 : 0; p.pre.material.transparent = true; p.m.castShadow = c !== 'insertions' && v.op > .6;
  }
  ombres(); redessine(3);
}
// ------------------------------------------------------------------ visibilité par structure
export const caches = new Set(); let isole = null;
export function majVisibles(filtre) { for (const s of structures) etat(s.id, 1, !caches.has(s.id) && (!isole || isole(s)) && (!filtre || filtre(s)) ? 1 : 0); ombres(); redessine(3); }
export function isoler(f) { isole = f; majVisibles(); }
export const estIsole = () => !!isole;
export function boite(ids, sq) {                                  // centre et taille, dans la pose actuelle
  const b = new THREE.Box3(), v = new THREE.Vector3(), o = new THREE.Vector3();
  for (const id of ids) { const s = structures[id], g = pieces[s.couche].m.geometry, P = g.attributes.position, O = g.attributes.aOs.array, W = g.attributes.aPoids.array, C = g.attributes.aCentre, w = new THREE.Vector3(), poids = [0, 0, 0, 0], pas = Math.max(1, s.nv / 60 | 0); for (let i = s.v0; i < s.v0 + s.nv; i += pas) { v.fromBufferAttribute(P, i); for (let j = 0; j < 4; j++) poids[j] = W[i * 4 + j] / 255; b.expandByPoint(sq.deforme(v, w.fromBufferAttribute(C, i), O.subarray(i * 4, i * 4 + 4), poids, o)); } }
  return { c: b.getCenter(new THREE.Vector3()), r: b.getSize(new THREE.Vector3()).length() / 2 };
}
export const COTE = { l: 'gauche', r: 'droit', '': '' };
export const nomComplet = s => s.nom + (s.cote ? ` (${s.cote === 'l' ? 'gauche' : 'droite'})` : '');
