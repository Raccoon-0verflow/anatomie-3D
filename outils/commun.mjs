// Ce que tous les essais partagent : petit serveur de fichiers, navigateur, relevé des erreurs.
import { createRequire } from 'module'; import http from 'http'; import fs from 'fs'; import path from 'path';
const { chromium } = createRequire(import.meta.url)('playwright'), T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2', '.webp': 'image/webp', '.txt': 'text/plain; charset=utf-8' };
export const racine = path.resolve(import.meta.dirname, process.env.RACINE || '..');
export async function ouvre({ W = 1280, H = 800, tel = false } = {}) {
  const demandes = [], srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'), p = path.join(racine, u); demandes.push(u); fs.readFile(p, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': T[path.extname(p)] || 'text/plain' }); r.end(d); }); }).listen(0);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), c = await b.newContext({ viewport: { width: W, height: H }, hasTouch: tel, isMobile: tel, deviceScaleFactor: 1 }), p = await c.newPage(), S = { erreurs: 0, rates: 0, n: 0 };
  p.on('console', m => { if (m.type() === 'error') { S.erreurs++; console.log('  !! console', m.text().slice(0, 500)); } }); p.on('pageerror', e => { S.erreurs++; console.log('  !! ERREUR', e.message, e.stack?.split('\n').slice(1, 4).join(' | ')); });
  const base = `http://localhost:${srv.address().port}/`;
  return {
    p, c, S, base, demandes, J: (f, a) => p.evaluate(f, a), dors: t => p.waitForTimeout(t), dit(n, v, plus = '') { S.n++; if (!v) S.rates++; console.log((v ? 'ok    ' : 'RATÉ  ') + n + (plus === '' ? '' : ' · ' + plus)); return v; },
    /** Ouvre une adresse comme un lien reçu : page neuve. */
    async page(a) { await p.goto('about:blank'); await p.goto(`${base}?test#${a}`); await p.waitForFunction(() => document.querySelector('#nom').textContent); },
    pret: () => p.waitForFunction('window.pret', null, { timeout: 120000 }), leger: () => p.evaluate(() => { T.S.q.palier = 6; T.S.reglages.gel = true; }),
    /** La caméra a fini son trajet. */
    async vol() { for (let i = 0; i < 60; i++) { const a = await p.evaluate(() => T.S.cam.position.toArray()); await p.waitForTimeout(200); const b = await p.evaluate(() => T.S.cam.position.toArray()); if (Math.hypot(...a.map((x, i) => x - b[i])) < 1e-5) return; } },
    async fin() { console.log(`${S.n - S.rates} sur ${S.n} réussis, ${S.erreurs} erreur(s) console`); await b.close(); srv.close(); process.exitCode = S.rates || S.erreurs ? 1 : 0; },
  };
}
