// Rendu : lumière, ombres, occlusion ambiante, qualité automatique, sélection au pixel.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import * as mat from './matieres.js';

export const canvas = document.getElementById('vue');
export const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false; renderer.info.autoReset = true;
export const scene = new THREE.Scene(), decor = new THREE.Group(); scene.add(decor);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .42;
export const cam = new THREE.PerspectiveCamera(28, 1, .03, 14), ctl = new OrbitControls(cam, canvas);
ctl.enableDamping = true; ctl.minDistance = .12; ctl.maxDistance = 9; ctl.zoomToCursor = true;
export const cle = new THREE.DirectionalLight(0xfff1e2, 3.0); cle.castShadow = true; cle.shadow.mapSize.set(2048, 2048); cle.shadow.bias = -.0006; cle.shadow.normalBias = .004; cle.shadow.radius = 4;
const contre = new THREE.DirectionalLight(0xbfdcea, .55), ciel = new THREE.HemisphereLight(0xf2f6f6, 0x8f8a86, .55); scene.add(ciel, cle, cle.target, contre, contre.target);
let zone = { c: new THREE.Vector3(), r: 1, h: 1, az: .6, fixe: false };
/** Cadre la lumière et l'ombre sur une zone ; la lampe suit la caméra quand on passe derrière le corps. */
export function eclaire(c, r = 1, h = 1, fixe = null) { zone = { c: c.clone(), r, h, az: fixe ?? zone.az, fixe: fixe !== null }; pose(); }
function suivre(dt) { if (zone.fixe) return; const a = Math.atan2(cam.position.x - ctl.target.x, cam.position.z - ctl.target.z) + .55; let d = a - zone.az; d -= Math.round(d / 6.2831853) * 6.2831853; if (Math.abs(d) > .6 || zone.va) { zone.va = Math.abs(d) > .03; zone.az += d * Math.min(1, dt * 4); pose(); redessine(2); } }
function pose() {
  const { c, r, h, az } = zone, d = new THREE.Vector3(Math.sin(az) * 1.33, h, Math.cos(az) * 1.33).normalize(); cle.target.position.copy(c); cle.position.copy(c).addScaledVector(d, 3); contre.target.position.copy(c); contre.position.copy(c).add(new THREE.Vector3(-Math.sin(az), .5, -Math.cos(az)));
  Object.assign(cle.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: .5, far: 6 }); cle.shadow.camera.updateProjectionMatrix(); cle.shadow.normalBias = .004 * r; ombres();
}
export const appoint = (coul, force) => { contre.color.set(coul); contre.intensity = force; };      // lumière d'appoint : neutre au bloc, froide ailleurs
export const ombres = () => { renderer.shadowMap.needsUpdate = true; };
// ------------------------------------------------------------------ chaîne d'image
const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); rt.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
const rA = new THREE.WebGLRenderTarget(4, 4, { type: THREE.UnsignedByteType, depthBuffer: false }), rB = rA.clone();
const plein = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)).setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2)));
plein.frustumCulled = false; const sP = new THREE.Scene().add(plein), cP = new THREE.Camera();
const VS = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}', LIN = 'uniform float uN,uF;float lin(float d){return uN*uF/(uF-d*(uF-uN));}';
const uni = { tD: { value: rt.depthTexture }, uN: { value: .03 }, uF: { value: 14 }, uP: { value: new THREE.Vector2() }, uT: { value: new THREE.Vector2() }, uR: { value: .035 }, uF2: { value: 1 } };
const aoM = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: uni, vertexShader: VS, fragmentShader: `precision highp float;varying vec2 vUv;uniform sampler2D tD;uniform vec2 uP,uT;uniform float uR;${LIN}
 vec3 pt(vec2 u){float z=lin(textureLod(tD,u,0.).r);return vec3((u*2.-1.)*uP*z,-z);}
 void main(){float d=textureLod(tD,vUv,0.).r;if(d>=.9999){gl_FragColor=vec4(1.);return;}vec3 p=pt(vUv);
 vec3 l=p-pt(vUv-vec2(uT.x,0.)),r=pt(vUv+vec2(uT.x,0.))-p,b=p-pt(vUv-vec2(0.,uT.y)),t=pt(vUv+vec2(0.,uT.y))-p;
 vec3 n=normalize(cross(abs(l.z)<abs(r.z)?l:r,abs(b.z)<abs(t.z)?b:t));
 float an=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2831853,o=0.;vec2 e=uR/(-p.z*uP);e=min(e,vec2(.12));
 for(int i=0;i<12;i++){float k=(float(i)+.5)/12.,a=an+float(i)*2.3999632;vec2 u=vUv+vec2(cos(a),sin(a))*k*e;vec3 v=pt(u)-p;float q=dot(v,v);
  o+=max(0.,dot(v,n)-.0012-.002*-p.z)*inversesqrt(q+1e-9)*max(0.,1.-q/(uR*uR));}
 gl_FragColor=vec4(vec3(clamp(1.-o/12.*2.9,0.,1.)),1.);}` });
const flouM = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { ...uni, tA: { value: null }, uDir: { value: new THREE.Vector2() } }, vertexShader: VS, fragmentShader: `varying vec2 vUv;uniform sampler2D tD,tA;uniform vec2 uDir;${LIN}
 void main(){float z=lin(texture2D(tD,vUv).r),s=0.,w=0.;for(int i=-4;i<=4;i++){vec2 u=vUv+uDir*float(i);float q=lin(texture2D(tD,u).r),k=exp(-float(i*i)*.12)*max(0.,1.-abs(q-z)*90./z);s+=texture2D(tA,u).r*k;w+=k;}gl_FragColor=vec4(vec3(s/max(w,1e-4)),1.);}` });
const finM = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tC: { value: rt.texture }, tA: { value: rA.texture }, uAO: { value: 1 }, uExpo: { value: .9 } }, vertexShader: VS, fragmentShader: `varying vec2 vUv;uniform sampler2D tC,tA;uniform float uAO,uExpo;
 vec3 aces(vec3 c){const mat3 a=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),b=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);c=a*c;c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.432951)+.238081);return clamp(b*c,0.,1.);}
 void main(){vec4 c=texture2D(tC,vUv);float al=clamp(c.a,0.,1.);if(al<.003){gl_FragColor=vec4(0.);return;}c.rgb/=al;float o=mix(1.,texture2D(tA,vUv).r,uAO);c.rgb*=mix(vec3(o),vec3(1.),vec3(.16,.04,.03)*(1.-o));c.rgb=aces(c.rgb*uExpo/.6);
 c.rgb=mix(c.rgb*12.92,1.055*pow(c.rgb,vec3(1./2.4))-.055,step(.0031308,c.rgb));float g=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);gl_FragColor=vec4((c.rgb+(g-.5)/255.)*al,al);}` });
const passe = (m, c) => { plein.material = m; renderer.setRenderTarget(c); renderer.render(sP, cP); };
/** gel : les gestes sont calculés sans dessiner (essais). dort : une page sans 3D est affichée, rien ne tourne. */
export const reglages = { ao: true, aoForce: 1, gel: false, dort: false };
export function image() {
  renderer.setClearColor(0, 0); renderer.setRenderTarget(rt); renderer.render(scene, cam); const ao = q.ao && reglages.ao;
  if (ao) {
    uni.uP.value.set(Math.tan(cam.fov * Math.PI / 360) * cam.aspect, Math.tan(cam.fov * Math.PI / 360)); uni.uN.value = cam.near; uni.uF.value = cam.far; uni.uR.value = THREE.MathUtils.clamp(cam.position.distanceTo(ctl.target) * .022, .006, .04);
    passe(aoM, rA); flouM.uniforms.tA.value = rA.texture; flouM.uniforms.uDir.value.set(uni.uT.value.x, 0); passe(flouM, rB); flouM.uniforms.tA.value = rB.texture; flouM.uniforms.uDir.value.set(0, uni.uT.value.y); passe(flouM, rA);
  }
  finM.uniforms.uAO.value = ao ? reglages.aoForce : 0; passe(finM, null);
}
// ------------------------------------------------------------------ qualité automatique (baisse en mouvement si besoin, image fine à l'arrêt)
const DPR = () => Math.min(devicePixelRatio, 2), PALIERS = [[2, 1], [1.5, 1], [1.2, 1], [1, 1], [1, 0], [.8, 0], [.65, 0]];
export const q = { palier: 0, moy: 16, n: 0, stable: 0, plancher: 0, dernier: -1e9, fin: true, r: 0, ao: true, essai: false };
let W = 1, H = 1, dessin = 3, precedent = false, avant = performance.now(), affiche = 0;
export const redessine = (n = 2) => { dessin = Math.max(dessin, n); };
function regle(force) {
  const [r, o] = q.fin ? [q.palier > 4 ? 1.5 : 2, 1] : PALIERS[q.palier], v = Math.min(DPR(), r); q.ao = !!o;
  if (v === q.r && !force) return; q.r = v; renderer.setPixelRatio(v); renderer.setSize(W, H, false); const w = Math.max(2, W * v | 0), h = Math.max(2, H * v | 0); rt.setSize(w, h);
  const a = Math.ceil(w * .6), b = Math.ceil(h * .6); rA.setSize(a, b); rB.setSize(a, b); uni.uT.value.set(1 / a, 1 / b);
}
function mesure(ms, t) {
  if (ms > 1500) return; q.moy += (ms - q.moy) * .12; q.n++;
  if (q.moy > 21 && q.n > (q.moy > 45 ? 3 : 14) && q.palier < PALIERS.length - 1) {
    if (q.moy > 33) q.palier = Math.min(q.palier + 1, PALIERS.length - 2);
    do q.palier++; while (q.palier < PALIERS.length - 1 && Math.min(DPR(), PALIERS[q.palier][0]) === q.r && !!PALIERS[q.palier][1] === q.ao);
    q.plancher = q.essai ? q.palier : q.plancher; q.essai = false; q.n = 0; q.moy = 16; q.stable = t; regle();
  } else if (q.moy > 17.6) q.stable = t;
  else if (t - q.stable > 5000 && q.palier > q.plancher) { q.palier--; q.essai = true; q.n = 0; q.stable = t; regle(); }
}
// ------------------------------------------------------------------ fenêtre : le canevas en prend toute la place
export function taille() { const r = canvas.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return; W = Math.round(r.width); H = Math.round(r.height); cam.aspect = W / H; cam.setViewOffset(W, H, 0, 0, W, H); cam.updateProjectionMatrix(); regle(true); redessine(3); }
export const fenetre = () => [W, H];
/** Position dans la page (souris, doigt) vers position dans la fenêtre, de -1 à 1. */
export function ndc(x, y) { const r = canvas.getBoundingClientRect(); return [(x - r.left) / r.width * 2 - 1, 1 - (y - r.top) / r.height * 2]; }
/** Point du monde vers position dans la page. */
export function ecran(m) { const q = m.clone().project(cam), r = canvas.getBoundingClientRect(); return [r.left + (q.x + 1) / 2 * r.width, r.top + (1 - q.y) / 2 * r.height]; }
/** Recul à ajouter quand la fenêtre est plus étroite que le sujet. l : largeur du sujet divisée par sa hauteur. */
export const recul = (l = .6) => Math.max(1, l / cam.aspect);
/** Place la caméra (azimut, élévation en degrés) pour que tous les points tiennent dans la fenêtre. haut : pixels laissés libres en haut pour le texte. */
export function cadreSur(points, az, el, marge = .9, haut = 0) {
  const w = W / 2 * marge, h = (H - haut) / 2 * marge;
  const a = az * Math.PI / 180, e = el * Math.PI / 180, D = new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)), R = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a)), U = new THREE.Vector3().crossVectors(D, R), px = H / 2 / Math.tan(cam.fov * Math.PI / 360);
  const P = points.map(p => [p.dot(R), p.dot(U), p.dot(D)]), zm = P.reduce((s, p) => s + p[2], 0) / P.length; let tx = 0, ty = 0, k = 4;
  for (let i = 0; i < 24; i++) { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of P) { const q = px / Math.max(.2, k - (p[2] - zm)), X = (p[0] - tx) * q, Y = (p[1] - ty) * q; x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); } const s = k / px; tx += (x0 + x1) / 2 * s; ty += (y0 + y1 + haut) / 2 * s; k *= Math.max((x1 - x0) / 2 / w, (y1 - y0) / 2 / h); k = Math.min(9, Math.max(.3, k)); }
  const but = R.multiplyScalar(tx).addScaledVector(U, ty).addScaledVector(D, zm); return { but, pos: but.clone().addScaledVector(D, k) };
}
new ResizeObserver(taille).observe(canvas.parentElement); ctl.addEventListener('change', () => redessine());
let appui = false; canvas.addEventListener('pointerdown', () => { appui = true; }); addEventListener('pointerup', () => { appui = false; });
export function demarre(pas) {
  const boucle = t => {
    requestAnimationFrame(boucle); if (reglages.dort) { avant = t; precedent = false; return; } const ms = t - avant, dt = Math.min(.05, ms / 1000); avant = t; ctl.dampingFactor = 1 - Math.exp(-Math.min(.25, ms / 1000) * 7); vol(Math.min(.3, ms / 1000)); ctl.update(); suivre(dt);
    if (pas(dt)) redessine();
    if (reglages.gel) return;                                    // essais automatiques : les gestes sont calculés sans dessiner
    if (dessin > 0) {
      dessin--; if (q.fin) { q.fin = false; q.n = 0; q.moy = 16; q.stable = t; regle(); }
      if (precedent) { mesure(ms, t); if (t - affiche > 500 && q.n > 5) { affiche = t; document.getElementById('ips').textContent = Math.round(1000 / q.moy) + ' images par seconde'; document.getElementById('lent').hidden = !(q.palier === PALIERS.length - 1 && q.moy > 60); } }
      q.dernier = t; precedent = true; image();
    } else { precedent = false; if (!q.fin && !appui && t - q.dernier > 180) { q.fin = true; regle(); image(); } }
  };
  requestAnimationFrame(boucle);
}
// ------------------------------------------------------------------ déplacement doux de la caméra
let trajet = null;
export function vole(pos, but, duree = .8) { trajet = { p0: cam.position.clone(), c0: ctl.target.clone(), p1: pos.clone(), c1: but.clone(), t: 0, d: matchMedia('(prefers-reduced-motion:reduce)').matches ? .001 : duree }; redessine(); }
function vol(dt) { if (!trajet) return; const k = trajet; k.t = Math.min(1, k.t + dt / k.d); const s = k.t * k.t * (3 - 2 * k.t); cam.position.lerpVectors(k.p0, k.p1, s); ctl.target.lerpVectors(k.c0, k.c1, s); if (k.t === 1) trajet = null; redessine(); }
canvas.addEventListener('pointerdown', () => { trajet = null; }); canvas.addEventListener('wheel', () => { trajet = null; }, { passive: true });
// ------------------------------------------------------------------ sélection : un seul pixel redessiné avec les numéros de structure
const sV = new THREE.Scene(); sV.matrixWorldAutoUpdate = false; const rV = new THREE.WebGLRenderTarget(1, 1, { count: 2, type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), lu = new Float32Array(4); let mV = null;
/** monde : renvoie aussi la position affichée (m), après écartement des tissus. */
export function vise(x, y, meshes, monde = false) {
  { const r = canvas.getBoundingClientRect(); x -= r.left; y -= r.top; } mV ||= mat.pointeur(); sV.children.length = 0; for (const m of meshes) { m.userData.vise ||= Object.assign(new THREE.Mesh(m.geometry, mV), { frustumCulled: false, matrixAutoUpdate: false }); m.userData.vise.geometry = m.geometry; sV.children.push(m.userData.vise); }
  const v = cam.view, c = [v.offsetX, v.offsetY]; cam.setViewOffset(W, H, c[0] + x, c[1] + y, 1, 1); const f = scene.background, cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha();
  renderer.setRenderTarget(rV); renderer.setClearColor(0, 0); renderer.clear(); const u = renderer.shadowMap.needsUpdate; renderer.shadowMap.needsUpdate = false; renderer.render(sV, cam); renderer.shadowMap.needsUpdate = u; renderer.readRenderTargetPixels(rV, 0, 0, 1, 1, lu); const r = lu[3] > .5 ? { id: Math.round(lu[3]) - 1, p: new THREE.Vector3(lu[0], lu[1], lu[2]) } : null;
  if (r && monde) { renderer.readRenderTargetPixels(rV, 0, 0, 1, 1, lu, undefined, 1); r.m = new THREE.Vector3(lu[0], lu[1], lu[2]); }
  renderer.setRenderTarget(null); renderer.setClearColor(cc, ca); cam.setViewOffset(W, H, c[0], c[1], W, H); return r;
}
