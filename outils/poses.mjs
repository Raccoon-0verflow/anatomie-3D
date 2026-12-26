// node poses.mjs sortie.json [n] : toutes les poses (quaternion + translation par os) des mouvements, pour les contrôles hors ligne
import { createRequire } from 'module'; import http from 'http'; import fs from 'fs'; import path from 'path';
const { chromium } = createRequire(import.meta.url)('playwright');
const racine = path.resolve(import.meta.dirname, process.env.RACINE || '..'), T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const srv = http.createServer((q, r) => { const p = path.join(racine, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); if (q.url.startsWith('/vide')) { r.writeHead(200, { 'content-type': 'text/html' }); return r.end('<script type="importmap">{"imports":{"three":"/vendor/three/three.module.js"}}</script>'); } fs.readFile(p, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': T[path.extname(p)] || 'text/plain' }); r.end(d); }); }).listen(0);
const b = await chromium.launch(), p = await b.newPage(); p.on('pageerror', e => console.log('ERREUR', e.message)); p.on('console', m => m.type() === 'error' && console.log(m.text()));
await p.goto(`http://localhost:${srv.address().port}/vide`);
const r = await p.evaluate(async n => {
  const { Squelette } = await import('/src/squelette.js'), { GESTES } = await import('/src/gestes.js'), sq = new Squelette(await (await fetch('/models/rig.json')).json()), out = [];
  const t0 = performance.now(); for (const G of GESTES) for (const m of G.liste) for (let i = 0; i < n; i++) { const u = i / n, P = m.f(u, sq); sq.pose(P); out.push({ id: m.id, u, d: sq.dq.flatMap(v => [v.x, v.y, v.z, v.w]).map(x => +x.toFixed(6)), bras: structuredClone(sq.bilan), jambes: structuredClone(sq.bilanJ) }); }
  return { ms: performance.now() - t0, os: sq.noms, out };
}, +(process.argv[3] || 16));
fs.writeFileSync(process.argv[2], JSON.stringify(r)); console.log(r.out.length, 'poses', (r.ms / r.out.length).toFixed(1), 'ms par pose');
const pire = {}; for (const o of r.out) for (const [k, L] of [['bras', o.bras], ['jambes', o.jambes]]) for (const c of 'lr') { const e = L?.[c]?.ecart_mm || 0; if (e > 1) { const q = pire[o.id + ' ' + k] ||= [0, 0]; if (e > q[0]) pire[o.id + ' ' + k] = [e, o.u]; } } console.log('cibles non atteintes (mm, instant) :', JSON.stringify(pire));
await b.close(); srv.close();
