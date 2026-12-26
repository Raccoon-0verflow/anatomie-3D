// node noms.mjs : liste légère des noms (recherche, index) tirée des modèles, écrite dans models/noms.json. À relancer si les modèles ou les fiches changent.
import fs from 'fs'; import path from 'path';
const racine = path.resolve(import.meta.dirname, process.env.RACINE || '..'), { fiche } = await import(racine + '/src/fiches.js'), { CORRIGE, adresse } = await import(racine + '/src/catalogue.js'), vus = new Map();
for (const f of ['os', 'muscles', 'liens', 'reseaux', 'organes', 'peau']) {
  const [d] = JSON.parse(fs.readFileSync(`${racine}/models/${f}.json`, 'utf8')), P = new Uint16Array(new Uint8Array(Buffer.from(d.pos, 'base64')).buffer), k = d.lo.map((l, i) => (d.hi[i] - l) / 65535); let a = 0;
  for (const s of d.st) { const c = [0, 0, 0]; for (let i = a; i < a + s.v; i++) for (let j = 0; j < 3; j++) c[j] += (d.lo[j] + P[i * 3 + j] * k[j]) / s.v; a += s.v; if (s.c === 'insertions' || s.s === 'r' || vus.has(s.c + s.en)) continue; vus.set(s.c + s.en, { n: s.n, en: s.en, c: s.c, s: s.s, p: c }); }
}
/** Région d'un muscle, d'après son centre (mètres : x vers la gauche du corps, y vers le haut). Les cas limites sont écrits à la main. */
const COU = /hyoid|mylo|digastric|scalen|^Longus (colli|capitis)|splenius|semispinalis (capitis|cervicis)|(longissimus|spinalis|iliocostalis) (capitis|cervicis)|colli|sternocleido|platysma|pharynx|crico|aryten|thyro|epiglott|capitis|of neck|cervic/i;
const FORCE = [[/^Extensor indicis/, 'avantbras'], [/^Pectineus/, 'cuisse'], [/^Fibularis tertius/, 'jambe'], [/trapezius|^Levator scapulae/, 'thorax']], SANS = /^Tendons? of extensor digitorum longus/i;
const region = ([x, y], en) => { x = Math.abs(x); for (const [r, z] of FORCE) if (r.test(en)) return z;
  if (COU.test(en) && y > 1.32) return 'tete'; if (y > 1.44 && x < .12) return 'tete'; if (x > .2 && y < .87) return 'main'; if (x > .17 && y < 1.09) return 'avantbras'; if (x > .13 && y > 1.09) return 'epaule'; if (/deltoid|spinatus|teres m|subscapularis|coracobrachialis/i.test(en) && y > 1) return 'epaule';
  if (y > 1.13) return 'thorax'; if (y > .97) return 'abdomen'; if (y > .80) return 'bassin'; if (y > .47) return 'cuisse'; if (y > .10) return 'jambe'; return 'pied'; };
const L = [...vus.values()].sort((a, b) => a.n.localeCompare(b.n, 'fr')).map(s => [CORRIGE[s.en] || s.n, s.en, s.c, s.s ? 1 : 0, ...(s.c === 'muscles' && fiche(s.en) && !SANS.test(s.en) ? [region(s.p, s.en)] : [])]);
fs.writeFileSync(`${racine}/models/noms.json`, '[\n' + L.map(x => JSON.stringify(x)).join(',\n') + '\n]\n');
const M = L.filter(x => x[4]), par = {}; for (const m of M) (par[m[4]] ||= []).push(m[0]); console.log(L.length, 'noms,', M.length, 'muscles avec fiche'); if (process.argv[2]) for (const k in par) console.log('\n' + k, par[k].length, ':', par[k].join(' ; '));
const sl = new Map(); for (const x of L) { const s = adresse(x[1]); if (sl.has(s)) console.log('même adresse :', s, x.slice(0, 3), sl.get(s)); sl.set(s, x.slice(0, 3)); }
