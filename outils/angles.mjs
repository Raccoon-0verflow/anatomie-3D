// node angles.mjs : d'où voit-on le mieux chaque muscle et chaque os, et lesquels se voient sans rien enlever ? Écrit src/angles.js (caméra des fiches, questions du quiz).
import { createRequire } from 'module'; import http from 'http'; import fs from 'fs'; import path from 'path';
const { chromium } = createRequire(import.meta.url)('playwright');
const racine = path.resolve(import.meta.dirname, process.env.RACINE || '..'), T_ = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2', '.webp': 'image/webp' };
const srv = http.createServer((q, r) => { const p = path.join(racine, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); fs.readFile(p, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': T_[path.extname(p)] || 'text/plain' }); r.end(d); }); }).listen(0);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1200, height: 700 } }); p.on('pageerror', e => console.log('ERREUR', e.message));
await p.goto(`http://localhost:${srv.address().port}/?test#anatomie-corps`); await p.waitForFunction('window.pret', null, { timeout: 120000 });
const R = await p.evaluate(async () => {
  T.S.reglages.dort = true; const { THREE, S, mat, corps, structures } = T, W = 560, H = 1120, D = 6, fov = 2 * Math.atan(.98 / D) * 180 / Math.PI, cam = new THREE.PerspectiveCamera(fov, W / H, 1, 12), sc = new THREE.Scene(), m = mat.pointeur(), rt = new THREE.WebGLRenderTarget(W, H, { count: 2, type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), px = new Float32Array(W * H * 4), cm2 = (196 / H) ** 2, M = {};
  for (const c of ['muscles', 'os', 'ligaments']) sc.children.push(Object.assign(new THREE.Mesh(corps.pieces[c].m.geometry, m), { frustumCulled: false, matrixAutoUpdate: false })); const r = S.renderer;
  for (const el of [-25, 0, 25, 55]) for (let az = -180; az < 180; az += 22.5) {
    const a = az * Math.PI / 180, e = el * Math.PI / 180; cam.position.set(Math.sin(a) * Math.cos(e) * D, .87 + Math.sin(e) * D, Math.cos(a) * Math.cos(e) * D); cam.lookAt(0, .87, 0); cam.updateMatrixWorld(); r.setRenderTarget(rt); r.setClearColor(0, 0); r.clear(); r.render(sc, cam); r.readRenderTargetPixels(rt, 0, 0, W, H, px);
    const n = new Map(); for (let i = 3; i < px.length; i += 4) if (px[i] > .5) { const id = Math.round(px[i]) - 1; n.set(id, (n.get(id) || 0) + 1); }
    for (const [id, k] of n) { const s = structures[id]; if (s.cote === 'r') continue; const q = k * cm2; if (!M[s.en] || q > M[s.en][2]) M[s.en] = [az, el, q, s.couche, s.nom]; } await new Promise(r => setTimeout(r));
  }
  r.setRenderTarget(null); return M;
});
// Seconde mesure, avec les os seuls : la surface visible une fois les autres muscles retirés, et le meilleur angle dans ce cas. Le rapport des deux dit si une pièce est profonde.
const R2 = await p.evaluate(async () => {
  const { THREE, S, mat, corps, structures } = T, W = 280, H = 560, D = 6, cam = new THREE.PerspectiveCamera(2 * Math.atan(.98 / D) * 180 / Math.PI, W / H, 1, 12), m = mat.pointeur(), rt = new THREE.WebGLRenderTarget(W, H, { count: 2, type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), px = new Float32Array(W * H * 4), cm2 = (196 / H) ** 2, M = {}, r = S.renderer, d = new THREE.Vector3(), v = new THREE.Vector3();
  const scene = c => { const sc = new THREE.Scene(), g = new THREE.BufferGeometry(), o = corps.pieces[c].m.geometry; for (const k in o.attributes) g.setAttribute(k, o.attributes[k]); g.setIndex(o.index); sc.children.push(Object.assign(new THREE.Mesh(g, m), { frustumCulled: false, matrixAutoUpdate: false })); return [sc, g]; }, [os] = scene('os'), [mu, gm] = scene('muscles'), L = structures.filter(s => s.couche === 'muscles' && s.cote !== 'r'), zb = new Float32Array(W * H);
  const B = new Map(L.map(s => { const P = gm.attributes.position.array, b = new THREE.Box3(); for (let i = s.v0; i < s.v0 + s.nv; i++) b.expandByPoint(v.fromArray(P, i * 3).divideScalar(P instanceof Int16Array ? 32767 : 1)); return [s.id, b]; })), garde = (s, az, el, q) => { if (!M[s.en] || q > M[s.en][2]) M[s.en] = [az, el, q, s.couche, s.nom]; };
  for (const el of [-25, 0, 25, 55]) for (let az = -180; az < 180; az += 22.5) {
    const a = az * Math.PI / 180, e = el * Math.PI / 180; d.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)); cam.position.copy(d).multiplyScalar(D).add(v.set(0, .87, 0)); cam.lookAt(0, .87, 0); cam.updateMatrixWorld(); r.setRenderTarget(rt); r.setClearColor(0, 0); r.clear(); r.render(os, cam); r.readRenderTargetPixels(rt, 0, 0, W, H, px);
    const n = new Map(); for (let i = 0; i < W * H; i++) { const id = Math.round(px[i * 4 + 3]) - 1; zb[i] = id < 0 ? -9 : px[i * 4] * d.x + px[i * 4 + 1] * d.y + px[i * 4 + 2] * d.z; if (id >= 0) n.set(id, (n.get(id) || 0) + 1); } for (const [id, k] of n) if (structures[id].cote !== 'r') garde(structures[id], az, el, k * cm2);
    for (const s of L) {
      const b = B.get(s.id); let x0 = 1, x1 = -1, y0 = 1, y1 = -1; for (let i = 0; i < 8; i++) { v.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).project(cam); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
      const X = Math.max(0, Math.floor((x0 + 1) / 2 * W) - 2), Y = Math.max(0, Math.floor((y0 + 1) / 2 * H) - 2), w = Math.min(W, Math.ceil((x1 + 1) / 2 * W) + 2) - X, h = Math.min(H, Math.ceil((y1 + 1) / 2 * H) + 2) - Y; if (w < 1 || h < 1) continue;
      gm.setDrawRange(s.i0, s.ni); r.clear(); r.render(mu, cam); r.readRenderTargetPixels(rt, X, Y, w, h, px); let k = 0; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const q = (j * w + i) * 4; if (px[q + 3] > .5 && px[q] * d.x + px[q + 1] * d.y + px[q + 2] * d.z > zb[(Y + j) * W + X + i] - .0005) k++; } garde(s, az, el, k * cm2);
    }
    await new Promise(r => setTimeout(r));
  }
  r.setRenderTarget(null); return M;
});
await b.close(); srv.close();
ecrit(R, R2);
/** 0 : cachée par les muscles aux deux tiers ou plus, à isoler. 1 : visible. 2 : assez visible (3 cm² et 15 % de sa surface) pour que le quiz demande de la toucher. */
function ecrit(R, R2) {
  const L = Object.entries(R2).sort((a, b) => a[0].localeCompare(b[0])).map(([k, b]) => { const a = R[k] || [b[0], b[1], 0], part = a[2] / (b[2] || 1), profonde = part < .35, x = profonde ? b : a; return [k, x[0], x[1], a[2] >= 3 && part >= .15 ? 2 : profonde ? 0 : 1, profonde, b[4], b[3]]; });
  fs.writeFileSync(racine + '/src/angles.js', `// Écrit par outils/angles.mjs. Côté gauche et milieu ; le côté droit est en miroir.\n/** nom anglais : [azimut, élévation, repère] : d'où la pièce se voit le mieux, en degrés. Repère : 1 cachée par les muscles (à isoler), 2 bonne question de quiz, 3 les deux. */\nexport const ANGLES = {\n${L.map(([k, a, e, q, d]) => `  ${JSON.stringify(k)}: [${a}, ${e}, ${(d ? 1 : 0) + (q === 2 ? 2 : 0)}],`).join('\n')}\n};\nconst liste = b => Object.keys(ANGLES).filter(k => ANGLES[k][2] & b);\n/** Pièces dont les deux tiers au moins sont cachés par les muscles : la page Anatomie les montre seules, sur les os. */\nexport const PROFONDES = new Set(liste(1));\n/** Pièces assez visibles sans rien enlever (3 cm² et 15 % de leur surface) : le quiz demande de les toucher. */\nexport const VISIBLES = liste(2);\n`);
  for (const [t, f] of [['profondes', x => x[4]], ['quiz', x => x[3] === 2]]) { const M = L.filter(f); console.log(t, M.length, 'dont muscles', M.filter(x => x[6] === 'muscles').length); } console.log(L.length, 'pièces mesurées'); console.log('quiz :', L.filter(x => x[3] === 2).map(x => x[5]).join(' | '));
}
