// Matériel : barre fixe, barre chargée, haltères, bancs, tapis, marche et sol. Tout est construit ici, rien à charger.
import * as THREE from 'three';
const M = (color, roughness, metalness = 0, o = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, envMapIntensity: .9, ...o });
const acier = M(0xaab2b5, .28, .92), sombre = M(0x2a3134, .62), gomme = M(0x23292c, .78), cuir = M(0x33464d, .6), mousse = M(0x6f8b91, .85), bois = M(0x8f7a5e, .7), anneau = M(0x7c8a8e, .4, .8);
const ajoute = (g, geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
const cylX = (r, l, n = 40) => new THREE.CylinderGeometry(r, r, l, n).rotateZ(Math.PI / 2);
function bloc(l, h, p, r = .012) { const s = new THREE.Shape(), a = l / 2 - r, b = p / 2 - r; s.moveTo(-a, -b - r); s.lineTo(a, -b - r); s.absarc(a, -b, r, -Math.PI / 2, 0); s.lineTo(a + r, b); s.absarc(a, b, r, 0, Math.PI / 2); s.lineTo(-a, b + r); s.absarc(-a, b, r, Math.PI / 2, Math.PI); s.lineTo(-a - r, -b); s.absarc(-a, -b, r, Math.PI, Math.PI * 1.5);
  return new THREE.ExtrudeGeometry(s, { depth: h - r * 1.2, bevelEnabled: true, bevelSize: r * .6, bevelThickness: r * .6, bevelSegments: 3, curveSegments: 6 }).rotateX(-Math.PI / 2).translate(0, r * .6, 0); }
function disque(g, x, r, e) { const s = Math.sign(x) || 1, p = [[.026, -e / 2], [r * .93, -e / 2], [r, -e / 2 + .006], [r, e / 2 - .006], [r * .93, e / 2], [r * .86, e / 2 - .005], [r * .42, e / 2 - .005], [r * .36, e / 2], [.026, e / 2]].map(a => new THREE.Vector2(...a)); ajoute(g, new THREE.LatheGeometry(p, 64).rotateZ(-Math.PI / 2 * s), gomme, x); ajoute(g, new THREE.TorusGeometry(r * .885, .0035, 8, 64).rotateY(Math.PI / 2), anneau, x + s * (e / 2 - .004)); }
export const FAB = {
  fixe() { const g = new THREE.Group(); ajoute(g, cylX(.0155, 1.5), acier, 0, 2.28); for (const s of [-1, 1]) { ajoute(g, new THREE.CylinderGeometry(.024, .024, 2.31, 32), sombre, s * .75, 1.155); ajoute(g, new THREE.SphereGeometry(.024, 24, 12, 0, 7, 0, Math.PI / 2), sombre, s * .75, 2.31); ajoute(g, bloc(.07, .03, .8), sombre, s * .75, 0); } return g; },
  barre() { const g = new THREE.Group(); ajoute(g, cylX(.0135, 1.32), acier); for (const s of [-1, 1]) { ajoute(g, cylX(.0245, .34), acier, s * .82); ajoute(g, cylX(.036, .02), acier, s * .655); disque(g, s * .70, .225, .056); disque(g, s * .75, .16, .04); ajoute(g, cylX(.036, .024), sombre, s * .785); } return g; },
  haltere() { const g = new THREE.Group(); ajoute(g, cylX(.0145, .13), acier); for (const s of [-1, 1]) { const p = [[0, -.045], [.046, -.045], [.054, -.037], [.054, .037], [.046, .045], [0, .045]].map(a => new THREE.Vector2(...a)); ajoute(g, new THREE.LatheGeometry(p, 48).rotateZ(-Math.PI / 2), gomme, s * .108); } return g; },
  banc() { const g = new THREE.Group(); ajoute(g, bloc(.29, .07, 1.22, .03), cuir, 0, .343, -.16); for (const z of [-.6, .28]) { ajoute(g, bloc(.05, .33, .05), sombre, 0, .02, z); ajoute(g, bloc(.44, .03, .06), sombre, 0, 0, z); } ajoute(g, bloc(.05, .04, .9), sombre, 0, .30, -.16); return g; },
  banc2() { const g = new THREE.Group(); ajoute(g, bloc(1.02, .07, .30, .03), cuir, 0, .345, -.545); for (const x of [-.4, .4]) { ajoute(g, bloc(.05, .33, .05), sombre, x, .02, -.545); ajoute(g, bloc(.06, .03, .40), sombre, x, 0, -.545); } return g; },
  tapis() { const g = new THREE.Group(); ajoute(g, bloc(.78, .012, 2.05, .02), mousse, 0, 0, 0); return g; },
  caisse() { const g = new THREE.Group(); ajoute(g, bloc(.62, .37, .46, .008), bois, 0, 0, .44); ajoute(g, bloc(.60, .012, .44, .008), gomme, 0, .368, .44); return g; },
  marche() { const g = new THREE.Group(); ajoute(g, bloc(.8, .139, .34, .012), bois, 0, 0, .195); return g; },
};
export function sol() {                                          // disque qui s'efface au bord ; les repères défilent pour la marche
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'), m = x.createRadialGradient(256, 256, 40, 256, 256, 256); m.addColorStop(0, '#fff'); m.addColorStop(.55, '#bbb'); m.addColorStop(1, '#000'); x.fillStyle = m; x.fillRect(0, 0, 512, 512);
  const masque = new THREE.CanvasTexture(c), d = document.createElement('canvas'); d.width = 128; d.height = 256; const y = d.getContext('2d'); y.fillStyle = '#c3cbca'; y.fillRect(0, 0, 128, 256); y.fillStyle = '#a9b4b4'; y.fillRect(0, 0, 128, 5); y.fillRect(0, 128, 128, 2);
  const t = new THREE.CanvasTexture(d); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .92, envMapIntensity: .5, transparent: true, depthWrite: false });
  mat.onBeforeCompile = s => { s.uniforms.tM = { value: masque }; s.uniforms.tL = { value: t }; s.uniforms.uDef = mat.userData.def; s.uniforms.uLig = mat.userData.lig; s.uniforms.uFond = mat.userData.fond;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vS;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvS=position.xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vS;uniform sampler2D tM,tL;uniform float uDef,uLig;uniform vec3 uFond;').replace('#include <color_fragment>', 'vec3 cl=texture2D(tL,vec2(.5,(uDef-vS.y)/.61)).rgb;float b=smoothstep(.40,.39,abs(vS.x));diffuseColor.rgb=mix(uFond,cl*uFond*1.75,uLig*b);diffuseColor.a*=texture2D(tM,vS/3.6+.5).r;'); };
  mat.userData.def = { value: 0 }; mat.userData.fond = { value: new THREE.Color(.1, .105, .11) }; mat.userData.lig = { value: 0 };
  const o = new THREE.Mesh(new THREE.CircleGeometry(1.8, 96).rotateX(-Math.PI / 2), mat); o.receiveShadow = true; o.renderOrder = -5; o.position.y = -.0005; return o;
}
