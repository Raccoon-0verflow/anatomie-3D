// node vues.mjs LxH[@D] ton page1 page2… : captures du site (page = adresse sans #, « accueil » pour l'accueil). RACINE=.. par défaut.
import { createRequire } from 'module'; import http from 'http'; import fs from 'fs'; import path from 'path';
const { chromium } = createRequire(import.meta.url)('playwright');
const ici = import.meta.dirname, racine = path.resolve(ici, process.env.RACINE || '..'), T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2', '.webp': 'image/webp', '.txt': 'text/plain; charset=utf-8' };
const srv = http.createServer((q, r) => { const p = path.join(racine, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); fs.readFile(p, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': T[path.extname(p)] || 'text/plain' }); r.end(d); }); }).listen(0);
const [t, ton, ...L] = process.argv.slice(2), [, W, H, D] = t.match(/(\d+)x(\d+)(?:@([\d.]+))?/);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), c = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: +(D || 1), hasTouch: +W < 700, isMobile: +W < 700 }), p = await c.newPage();
p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log(' ', m.text().slice(0, 400)); }); p.on('pageerror', e => console.log('  !! ERREUR', e.message, e.stack?.split('\n').slice(1, 4).join(' | '))); p.on('requestfailed', r => console.log('  requête ratée', r.url()));
await p.addInitScript(t => { try { localStorage.setItem('ton', t); } catch { } }, ton);
for (const n of L) {
  const [page, ...plus] = n.split('+'), entier = plus.includes('entier'); await p.goto(`http://localhost:${srv.address().port}/?test#${page === 'accueil' ? '' : page}`); if (L.indexOf(n)) await p.reload(); await p.waitForTimeout(plus.includes('3d') ? 200 : 700);
  if (plus.includes('3d')) { await p.waitForFunction('window.pret', null, { timeout: 120000 }); await p.waitForTimeout(+(process.env.ATTENTE || 3500)); }
  const d = await p.evaluate(() => ({ deborde: document.documentElement.scrollWidth - innerWidth, images: [...document.images].filter(i => i.complete && !i.naturalWidth).map(i => i.src) })); if (d.deborde > 0 || d.images.length) console.log('  ', n, d);
  const f = path.resolve(ici, `../tmp/${page}-${W}${ton === 'clair' ? '-clair' : ''}.png`); await p.screenshot({ path: f, fullPage: entier }); console.log(f);
}
await b.close(); srv.close();
