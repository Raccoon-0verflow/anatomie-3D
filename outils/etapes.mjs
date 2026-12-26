// Passe les étapes d'une intervention et photographie celles demandées : node etapes.mjs <id> <dossier> "3,5,6-9" ["js avant la photo"]
import { createRequire } from 'module'; import http from 'http'; import fs from 'fs'; import path from 'path';
const { chromium } = createRequire(import.meta.url)('playwright');
const racine = path.resolve(import.meta.dirname, process.env.RACINE || '..'), T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2', '.webp': 'image/webp' };
const srv = http.createServer((q, r) => { const p = path.join(racine, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); fs.readFile(p, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': T[path.extname(p)] || 'text/plain' }); r.end(d); }); }).listen(0);
const [id, dossier, liste = '', js = ''] = process.argv.slice(2), W = +(process.env.W || 1440), H = +(process.env.H || 860), veut = new Set(liste.split(',').flatMap(x => { const [a, b] = x.split('-').map(Number); return b ? Array.from({ length: b - a + 1 }, (_, i) => a + i) : [a]; })); fs.mkdirSync(dossier, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: +(process.env.D || 1) });
p.on('console', m => { if (m.type() === 'error') console.log('  !!', m.text().slice(0, 500)); }); p.on('pageerror', e => console.log('  !! ERREUR', e.message, e.stack?.split('\n').slice(1, 4).join(' | ')));
await p.goto(`http://localhost:${srv.address().port}/?test#chirurgie-${id}`); await p.waitForFunction('window.pret', null, { timeout: 120000 }); const J = (f, x) => p.evaluate(f, x), dors = t => p.waitForTimeout(t), t0 = Date.now();
await J(async () => { T.S.reglages.gel = true; T.S.q.palier = 5; Object.assign(window, { Sa: await import('./src/salle.js'), Ch: await import('./src/chantier.js'), Co: await import('./src/coupe.js'), A: await import('./src/actes.js'), C: T.PAGES.chirurgie }); });
const etat = () => J(() => { const c = C.courant(); return { n: c.etape, fini: c.fini, avis: document.querySelector('#avis').textContent, t: c.type, total: c.ctx.etapes?.length }; });
const vol = async () => { for (let i = 0; i < 30; i++) { const a = await J(() => T.S.cam.position.toArray()); await dors(250); const c = await J(() => T.S.cam.position.toArray()); if (Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]) < 1e-5) return; } };
const photo = async n => { await vol(); if (js) { const r = await J(`(async()=>{${js}\n})()`).catch(e => 'ERR ' + e.message); if (r !== undefined) console.log('   ', JSON.stringify(r)); await vol(); } await J(() => { T.S.reglages.gel = false; T.S.ombres(); T.S.redessine(2); }); await dors(1600); await p.screenshot({ path: `${dossier}/${String(n).padStart(2, '0')}.png`, timeout: 120000 }); await J(() => { T.S.reglages.gel = true; }); };
let e = await etat(); console.log(id, e.total, 'étapes'); if (veut.has(0)) await photo(0);
while (!e.fini && e.n < e.total) {
  const n = e.n; if (n >= Math.max(...veut)) break; await J(() => { const c = C.courant(), x = c.ctx.etapes[c.etape]; if (x.t === 'question') document.querySelectorAll('.choix button')[x.bon].click(); else document.querySelector('#e-passer').click(); });
  for (let i = 0; i < 80; i++) { await dors(80); const q = await etat(); if (q.n !== n || q.fini) break; } await dors(800); const q = await etat(); if (q.n === n && !q.fini) { console.log(`étape ${n + 1} (${e.t}) bloquée : ${q.avis}`); break; } console.log(`${((Date.now() - t0) / 1000).toFixed(0)} s · ${n + 1} ${e.t} : ${q.avis}`); e = q; if (veut.has(n + 1)) await photo(n + 1);
}
await b.close(); srv.close();
