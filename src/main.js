// Adresses, navigation, recherche, clair ou sombre. La 3D (examen.js) n'est chargée qu'à la première vue 3D.
import { REGIONS, MOUVEMENTS, OPERATIONS, QUIZ, COUCHES_NOM, adresse, norme } from './catalogue.js';
import * as pages from './pages.js';

const $ = id => document.getElementById(id), B = document.body, NOM = document.title;   // le nom du site n'est écrit que dans <title>
const VUES = { anatomie: REGIONS, mouvements: MOUVEMENTS, chirurgie: OPERATIONS, quiz: QUIZ };

// ------------------------------------------------------------------ adresses
/** #mouvements-squat, #piece-gluteus-maximus, #index… Une adresse inconnue mène à l'accueil. */
function lisAdresse() {
  let h = ''; try { h = decodeURIComponent(location.hash.slice(1)); } catch { }
  const i = h.indexOf('-'), page = i < 0 ? h : h.slice(0, i), id = i < 0 ? '' : h.slice(i + 1);
  if (page === 'piece' && id) return { page: 'anatomie', id: 'corps', piece: id, titre: 'Anatomie' };
  const v = id && Object.hasOwn(VUES, page) && VUES[page].find(x => x[0] === id); if (v) return { page, id, titre: v[1] };
  return Object.hasOwn(pages.TITRES, h) ? { page: h, titre: pages.TITRES[h] } : { page: 'accueil', titre: '' };
}
let parLien = true, passage = 0, affichee = '', vue3d = null; const defile = new Map();
async function va() {
  const r = lisAdresse(), n = ++passage, retour = !parLien, premier = !affichee; parLien = false; ouvreMenu(''); $('bulle').hidden = true;
  if (affichee) defile.set(affichee, scrollY); affichee = location.hash || '#';
  B.dataset.page = r.page; B.classList.toggle('en3d', !!r.id); document.title = r.titre ? `${r.titre} | ${NOM}` : NOM;
  for (const a of $('pages').querySelectorAll('a')) { const la = a.hash === '#' + r.page; a.classList.toggle('f', la); if (la) a.setAttribute('aria-current', r.id ? 'true' : 'page'); else a.removeAttribute('aria-current'); }
  $('page').hidden = !!r.id; $('examen').hidden = !r.id;
  if (!r.id) {
    vue3d?.dort(); $('page').innerHTML = pages[r.page](NOM); await pages.APRES[r.page]?.($('page')); if (n !== passage) return; const f = $('page').querySelector('.chercheur'); if (f) recherche(f); majTon();
    scrollTo(0, retour ? defile.get(affichee) || 0 : 0); if (!premier) $('page').focus({ preventScroll: true }); return;
  }
  $('page').textContent = ''; $('examen').dataset.o = r.page; scrollTo(0, 0);
  try { const m = vue3d || await import('./examen.js'); if (n !== passage) return; if (!await m.prepare() || n !== passage) return; vue3d = m; m.ouvre(r.page, r.id, r.piece); if (!premier) $('examen').focus({ preventScroll: true }); }
  catch (e) { console.error(e); $('charge').hidden = false; $('charge').innerHTML = '<p>La vue 3D n’a pas pu se charger.</p><p id="recu">Vérifie ta connexion, puis réessaie.</p><button class="b f" type="button">Réessayer</button>'; $('charge').querySelector('button').onclick = () => location.reload(); }
}
addEventListener('hashchange', va); try { history.scrollRestoration = 'manual'; } catch { }
document.addEventListener('click', e => { const a = e.target.closest('a[href^="#"]'); if (!a) return; parLien = true; if (a.hash === location.hash) { e.preventDefault(); va(); } }, true);
$('nom').textContent = NOM;

// ------------------------------------------------------------------ clair ou sombre
const ton = () => document.documentElement.dataset.ton;
function majTon() { $('ton').textContent = ton() === 'clair' ? 'Sombre' : 'Clair'; for (const b of document.querySelectorAll('[data-met]')) { const la = b.dataset.met === ton(); b.classList.toggle('f', la); b.setAttribute('aria-pressed', la); } }
function metTon(t) { document.documentElement.dataset.ton = t; try { localStorage.setItem('ton', t); } catch { } majTon(); vue3d?.ton(); }
$('ton').onclick = () => metTon(ton() === 'clair' ? 'sombre' : 'clair'); $('page').addEventListener('click', e => { const b = e.target.closest('[data-met]'); if (b) metTon(b.dataset.met); });

// ------------------------------------------------------------------ menu du téléphone, champ de recherche replié
function ouvreMenu(m) { B.dataset.ouvert = m; $('menu').setAttribute('aria-expanded', m === 'menu'); $('loupe').setAttribute('aria-expanded', m === 'cherche'); $('menu').textContent = m === 'menu' ? 'Fermer' : 'Menu'; if (m === 'cherche') $('cherche').focus(); }
$('menu').onclick = () => ouvreMenu(B.dataset.ouvert === 'menu' ? '' : 'menu'); $('loupe').onclick = () => ouvreMenu(B.dataset.ouvert === 'cherche' ? '' : 'cherche');
addEventListener('keydown', e => { if (e.key === 'Escape' && B.dataset.ouvert) ouvreMenu(''); });

// ------------------------------------------------------------------ recherche : muscles, os, nerfs, mais aussi régions, gestes et opérations
let noms = null; const lisNoms = () => noms ||= fetch('models/noms.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(L => [
  ...[[REGIONS, 'anatomie', 'Région'], [MOUVEMENTS, 'mouvements', 'Geste'], [OPERATIONS, 'chirurgie', 'Opération']].flatMap(([T, p, c]) => T.map(x => ({ nom: x[1], quoi: c, lien: `#${p}-${x[0]}`, n: norme(x[1]), e: '', plus: -30 }))),
  ...L.map(([n, en, c]) => ({ nom: n, quoi: COUCHES_NOM[c], lien: '#piece-' + adresse(en), n: norme(n), e: norme(en), plus: 0 }))]).catch(e => { noms = null; throw e; });
export async function trouve(texte, max = 8) {
  const t = norme(texte.trim()).split(/\s+/).filter(Boolean); if (!t.length) return [];
  return (await lisNoms()).map(x => ({ x, k: t.every(m => x.n.includes(m)) ? x.plus + x.n.length + (x.n.startsWith(t[0]) ? 0 : 20) : t.every(m => x.e.includes(m)) ? 90 + x.e.length : 1e4 })).filter(r => r.k < 1e4).sort((a, b) => a.k - b.k).slice(0, max).map(r => r.x);
}
function recherche(f) {
  const C = f.querySelector('input'), U = f.querySelector('ul'); let choisi = -1, tour = 0;
  const marque = i => { const L = [...U.querySelectorAll('a')]; choisi = L.length ? (i + L.length) % L.length : -1; L.forEach((a, j) => a.setAttribute('aria-selected', j === choisi)); C.setAttribute('aria-activedescendant', choisi < 0 ? '' : L[choisi].id); L[choisi]?.scrollIntoView({ block: 'nearest' }); };
  const ferme = () => { U.hidden = true; C.setAttribute('aria-expanded', 'false'); choisi = -1; };
  C.onfocus = () => { lisNoms().catch(() => { }); if (C.value) C.oninput(); };
  C.oninput = async () => {
    const n = ++tour, v = C.value; if (!v.trim()) return ferme(); let L; try { L = await trouve(v); } catch { L = null; } if (n !== tour) return;
    U.replaceChildren(...(L?.length ? L.map((x, i) => { const li = document.createElement('li'), a = document.createElement('a'), s = document.createElement('small'); li.setAttribute('role', 'presentation'); a.setAttribute('role', 'option'); a.id = U.id + i; a.href = x.lien; a.tabIndex = -1; a.textContent = x.nom; s.textContent = x.quoi; a.append(s); li.append(a); return li; }) : [Object.assign(document.createElement('li'), { className: 'rien', textContent: L ? 'Rien à ce nom.' : 'La liste des noms n’a pas pu se charger.' })])); U.hidden = false; C.setAttribute('aria-expanded', 'true'); choisi = -1; C.removeAttribute('aria-activedescendant');
  };
  C.onkeydown = e => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (U.hidden) C.oninput(); else marque(choisi + (e.key === 'ArrowDown' ? 1 : choisi < 0 ? 0 : -1)); } else if (e.key === 'Escape' && C.value) { e.stopPropagation(); C.value = ''; ferme(); } };
  f.onsubmit = async e => { e.preventDefault(); const L = [...U.querySelectorAll('a')]; if (L.length && !U.hidden) (L[choisi] || L[0]).click(); else { const [x] = await trouve(C.value).catch(() => []); if (x) { parLien = true; location.hash = x.lien; } } };
  U.onclick = e => { if (e.target.closest('a')) { C.value = ''; ferme(); C.blur(); ouvreMenu(''); } };
  f.addEventListener('focusout', e => { if (!f.contains(e.relatedTarget)) setTimeout(() => { if (!f.contains(document.activeElement)) ferme(); }, 150); });
}
recherche($('chercheur'));

majTon(); va();
