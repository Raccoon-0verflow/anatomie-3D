// node defile.mjs LxH[@D][tel] ton dossier adresse[|js] … : captures successives dans la même page, le corps n'est chargé qu'une fois. js est joué avant la photo (T est disponible). CADRE=1 : la fenêtre 3D seule.
import fs from 'fs'; import path from 'path'; import { ouvre } from './commun.mjs';
const [t, ton, dossier, ...L] = process.argv.slice(2), [, W, H] = t.match(/(\d+)x(\d+)/), o = await ouvre({ W: +W, H: +H, tel: t.includes('tel') }), { p, J, dors } = o, D = path.resolve(import.meta.dirname, dossier); fs.mkdirSync(D, { recursive: true });
await p.addInitScript(t => { try { localStorage.setItem('ton', t); } catch { } }, ton); let i = 0;
for (const l of L) {
  const [a, js] = l.split('|'); if (!i) { await o.page(a); await o.pret(); await J(() => { T.S.q.palier = 5; }); } else await J(a => { location.hash = '#' + a; }, a); await dors(700); if (js) { const r = await J(`(async()=>{${js}\n})()`).catch(e => 'ERR ' + e.message); if (r !== undefined) console.log(a, JSON.stringify(r)); }
  await o.vol(); await dors(+(process.env.ATTENTE || 1600)); const f = `${D}/${String(i++).padStart(2, '0')}_${a || 'accueil'}.png`; await (process.env.CADRE ? p.locator('#cadre') : p).screenshot({ path: f, timeout: 120000 });
}
console.log(i, 'captures dans', D); await o.fin();
