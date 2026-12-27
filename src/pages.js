// Les pages sans 3D : accueil, choix d'une région, d'un geste ou d'une opération, quiz, index des muscles, crédits.
import { REGIONS, PARTIES, MOUVEMENTS, OPERATIONS, QUIZ, adresse, norme, decoupe } from './catalogue.js';

export const TITRES = { accueil: '', anatomie: 'Anatomie', mouvements: 'Mouvements', chirurgie: 'Chirurgie', quiz: 'Quiz', index: 'Index des muscles', credits: 'Sources et crédits' };
const LOUPE = '<svg viewBox="0 0 22 22" aria-hidden="true"><circle cx="9" cy="9" r="6.5"/><path d="m14 14 6 6"/></svg>';
const image = (f, classe = '', tot = false) => `<img${classe && ` class="${classe}"`} src="img/${f}.webp" alt=""${tot ? '' : ' loading="lazy"'}>`;
const tete = (t, p) => `<div class="tete"><h1>${t}</h1><p>${p}</p></div>`;

/** Photos de l'accueil : [sujet, titre d'origine, auteur, page Flickr]. Toutes sous CC BY 2.0. */
const PHOTOS = [
  ['Escalade', 'Sans titre', 'Adam Kubalica', 'https://www.flickr.com/photos/magnezja/8181461797'],
  ['Amphithéâtre', '_DSC5858.ARW', 'Ben Abdallah Abdel Karim', 'https://www.flickr.com/photos/karim2k/9687067768'],
  ['Traction', 'Sans titre', 'adrian valenzuela', 'https://www.flickr.com/photos/adrianv/8707518319'],
  ['Squat', '@dustinaskins on his way back up. #crossfit', 'Travis Isaacs', 'https://www.flickr.com/photos/tbisaacs/7454055608'],
  ['Bloc opératoire', 'IMG_2938', 'ReSurge International', 'https://www.flickr.com/photos/interplast/9310438316'],
  ['Course', 'Paralympics 2012', 'robertsharp', 'https://www.flickr.com/photos/robertsharp59/7951883954'],
  ['Javelot', 'BXP135630', 'tableatny', 'https://www.flickr.com/photos/53370644@N06/4975878855'],
];
const photo = (f, alt, tot = false) => `<img src="photos/${f}.webp" alt="${alt}"${tot ? '' : ' loading="lazy"'}>`;
const CITES = ['tractions', 'pompes', 'squat', 'terre', 'couche', 'fente', 'gainage', 'marche', 'course', 'saut'];
const gestesCites = () => { const s = CITES.map(id => MOUVEMENTS.find(m => m[0] === id)[1].replace(/ \(.*$/, '').toLowerCase()).join(', '); return `${s[0].toUpperCase()}${s.slice(1)} et ${MOUVEMENTS.length - CITES.length} autres gestes.`; };
export const accueil = () => `<div class="accueil">
  <div class="une">${photo('grimpe', 'Escalade d’une falaise, devant un ciel bleu', true)}<div><h1>Quels muscles faut-il pour tenir là-haut\u00a0?</h1><p>Explore le corps humain en 3D\u00a0: ce qu’il y a sous la peau, ce qui travaille quand tu bouges, et comment on l’opère.</p><span class="act"><a class="b or" href="#anatomie-corps">Ouvrir le corps en 3D</a><button class="l" type="button" id="a-marche">Comment ça marche</button></span></div></div>
  <section class="pq"><div><h2>Un corps, ça ne s’apprend pas à plat</h2><p>Sur une planche d’anatomie, tout est immobile et vu d’un seul côté. Pourtant un muscle passe derrière un os, un nerf se glisse entre deux tendons, et tout change de forme dès qu’on bouge.</p><p>Ici, tu tournes autour, tu enlèves ce qui cache la vue et tu regardes le geste se faire. C’est pensé pour les études de santé et de sport, et pour toute personne curieuse de son propre corps.</p></div><figure>${photo('amphi', 'Étudiante attentive dans un amphithéâtre')}</figure></section>
  <section class="app"><h2>Ce que tu peux apprendre</h2>
    <div class="sujet"><figure>${photo('dos', 'Une personne de dos en pleine traction, dans une salle de sport')}</figure><div><h2>Nommer ce qui se cache sous ce dos</h2><p>Pars de la peau et descends couche par couche\u00a0: muscles, vaisseaux, nerfs, os, organes. Touche une pièce pour lire son nom\u00a0; pour un muscle, tu as aussi son nerf et son action.</p><a class="b" href="#anatomie">Explorer l’anatomie</a></div></div>
    <div class="sujet inv"><div><h2>Savoir ce qui travaille dans un geste</h2><p>Lance un mouvement, ralentis-le, tourne autour. Les muscles se colorent du jaune au rouge selon leur effort.</p><p class="gestes">${gestesCites()}</p><a class="b" href="#mouvements">Voir les ${MOUVEMENTS.length} mouvements</a></div><figure>${photo('squat', 'Squat avec une barre chargée, de profil')}</figure></div>
    <div class="sujet"><figure>${photo('bloc', 'Deux personnes opèrent, instruments au premier plan')}</figure><div><h2>Suivre une opération, étape par étape</h2><p>Recoudre une plaie, libérer un nerf au poignet, retirer un appendice. On te dit quoi faire et pourquoi, tu prends l’instrument et tu essaies. Tu peux aussi t’entraîner librement.</p><a class="b" href="#chirurgie">Entrer au bloc</a></div></div></section>
  <section class="cm">${photo('piste', 'Course sur piste, vue d’en haut')}<div id="marche"><h2>Comment ça marche</h2><ol><li><h3>Choisis où tu vas</h3><p>Une région du corps, un mouvement ou une opération. Tout s’ouvre dans ton navigateur.</p></li><li><h3>Manipule</h3><p>Tourne avec la souris ou le doigt, zoome, enlève une couche, touche une pièce pour savoir ce que c’est.</p></li><li><h3>Teste-toi</h3><p>Le quiz te demande de retrouver une pièce sur le corps, ou de donner le nerf et l’action d’un muscle.</p></li></ol></div></section>
  <section class="fin"><div><h2>Par quoi tu commences\u00a0?</h2><p>Un muscle en tête\u00a0? <a class="l" href="#index">Cherche-le dans l’index</a>.</p><nav aria-label="Commencer"><a class="b" href="#anatomie">Anatomie</a><a class="b" href="#mouvements">Mouvements</a><a class="b" href="#chirurgie">Chirurgie</a><a class="b" href="#quiz">Quiz</a></nav></div><figure>${photo('javelot', 'Lancer de javelot, en plein saut')}</figure></section>
  <footer><p>Outil pédagogique, pas un simulateur validé\u00a0: il ne remplace ni un cours, ni un avis médical. <a href="#credits">Sources et crédits</a></p><p>Photos (<a href="https://creativecommons.org/licenses/by/2.0/" target="_blank" rel="noopener">CC BY 2.0</a>, recadrées)\u00a0: ${PHOTOS.map(x => x[2]).sort((a, b) => a.localeCompare(b, 'fr')).join(', ')}.</p></footer>
</div>`;

export const anatomie = () => `<div class="galerie">${tete('Anatomie', 'Choisis une région, puis touche une pièce pour lire sa fiche.')}<div class="grille regions">${REGIONS.map(([id, n]) => `<a class="film case" href="#anatomie-${id}">${image(id === 'corps' ? 'corps' : 'r_' + id, id === 'corps' ? 'entier' : '')}<b>${n}</b></a>`).join('')}</div></div>`;
export const mouvements = () => `<div class="galerie">${tete('Mouvements', 'Choisis un geste. Plus un muscle force, plus il est rouge.')}<div class="grille gestes">${MOUVEMENTS.map(([id, n]) => `<a class="film case" href="#mouvements-${id}">${image('v_' + id)}<b>${n}</b></a>`).join('')}</div></div>`;
export const chirurgie = () => `<div class="galerie">${tete('Chirurgie', 'Choisis une opération. « Montre-moi » fait le geste à ta place si tu bloques.')}<div class="grille operations">${OPERATIONS.map(([id, n, s]) => `<a class="film case" href="#chirurgie-${id}">${image('o_' + id)}<b>${n}<small>${s}</small></b></a>`).join('')}</div><p class="source">Outil pédagogique, pas un simulateur validé. Les sources médicales sont citées à la fin de chaque opération.</p></div>`;
export const quiz = () => `<div class="galerie">${tete('Quiz', 'Révise sur le modèle, sans limite de temps.')}<div class="grille quizz">${QUIZ.map(([id, n, r], i) => `<a class="film case" href="#quiz-${id}">${image(['corps', 'quiz'][i], i ? '' : 'entier')}<b>${n}<small>${r}</small></b></a>`).join('')}</div></div>`;

const lien = ([n, u]) => u ? `<a href="${u}" target="_blank" rel="noopener">${n}</a>` : n;
export const credits = () => `<div class="texte"><h1>Sources et crédits</h1>
  <p><b>Outil pédagogique : ni dispositif médical, ni simulateur validé pour la formation chirurgicale.</b> Les fiches des muscles résument l’anatomie descriptive classique. Elles n’ont pas encore été relues par un médecin ou un anatomiste.</p>
  <h2>Modèles 3D</h2>
  <ul><li><a href="https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html" target="_blank" rel="noopener">BodyParts3D</a>, © The Database Center for Life Science licensed under CC Attribution 4.0 International.</li>
  <li><a href="https://github.com/Z-Anatomy/Models-of-human-anatomy" target="_blank" rel="noopener">Z-Anatomy</a>, The libre 3D atlas of anatomy, par Gauthier Kervyn et Marcin Zielinski, CC BY-SA 4.0.</li>
  <li>Repris par Z-Anatomy : « Brainder » et « White matter », University of Washington ; « Cranial Nerves and Foramina », University of Dundee, CAHID, CC BY 4.0 ; « Anatomy of the Inner Ear », University of Dundee School of Medicine, CC BY-NC-SA 4.0 ; « Kidney », Lissie Cowley, CC BY-NC 4.0.</li></ul>
  <p>Les modèles ont été modifiés pour ce site : corps assemblé, peau reconstruite, tissus repoussés hors des os, squelette articulé, fibres musculaires calculées. Les fichiers modifiés restent partagés sous <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.fr" target="_blank" rel="noopener">CC BY-SA 4.0</a>, sauf le rein et l’oreille interne : leurs auteurs interdisent l’usage commercial. Le détail est dans <a href="CREDITS.txt">CREDITS.txt</a>.</p>
  <h2>Photos de l’accueil</h2><p>Photos publiées sur Flickr sous licence <a href="https://creativecommons.org/licenses/by/2.0/" target="_blank" rel="noopener">CC BY 2.0</a>, retrouvées par Open Images. Elles ont été recadrées et converties. Leurs auteurs ne sont pas liés à ce site.</p>
  <dl class="refs">${PHOTOS.map(([s, t, a, u]) => `<div><dt>${s}</dt><dd><a href="${u}" target="_blank" rel="noopener">${t}</a>, ${a}</dd></div>`).join('')}</dl>
  <h2>Mouvements</h2><p>Les couleurs comparent les muscles entre eux, dans un même geste. Ce ne sont pas des mesures. Elles s’appuient sur ces travaux :</p>
  <dl class="refs">${MOUVEMENTS.map(([id, n, , s]) => `<div><dt><a href="#mouvements-${id}">${n}</a></dt><dd>${s.map(lien).join(', ')}</dd></div>`).join('')}</dl>
  <h2>Opérations</h2><dl class="refs">${OPERATIONS.filter(o => o[3].length).map(([id, n, , s]) => `<div><dt><a href="#chirurgie-${id}">${n}</a></dt><dd>${s.map(lien).join(', ')}</dd></div>`).join('')}</dl>
  <h2>Logiciel et police</h2><p>Three.js, licence MIT. Sofia Sans, © 2019 The Sofia Sans Project Authors, licence SIL Open Font.</p><p class="source">Version 4.1, 27 décembre 2026.</p></div>`;

// ------------------------------------------------------------------ index des muscles
export const index = () => `<div class="index"><div class="tete"><h1>Index des muscles</h1><p id="i-compte" role="status"></p></div>
  <label class="cherche">${LOUPE}<span class="vh">Filtrer la liste</span><input type="search" id="i-filtre" placeholder="Filtrer : un nom, un nerf, une action" autocomplete="off"></label>
  <nav class="parties" aria-label="Régions">${PARTIES.map(([id, n]) => `<button class="b" type="button" data-partie="${id}">${n}</button>`).join('')}</nav>
  <div id="i-liste"><p>Chargement de la liste.</p></div></div>`;
let muscles = null;
export const APRES = {
  accueil(P) { P.querySelector('#a-marche').onclick = () => P.querySelector('#marche').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); },
  async index(P) {
    const L = P.querySelector('#i-liste');
    try { muscles ||= await Promise.all([import('./fiches.js'), fetch('models/noms.json').then(r => r.json())]).then(([{ fiche }, N]) => N.filter(x => x[4]).map(([nom, en, , , partie]) => { const [t, chef] = decoupe(nom), f = fiche(en); return { t, chef, en: en.replace(/ \(\/\/.*$/, ''), partie, f, lien: '#piece-' + adresse(en), n: norme([nom, en, ...f.slice(1)].join(' ')) }; }).sort((a, b) => a.t.localeCompare(b.t, 'fr') || a.chef.localeCompare(b.chef, 'fr'))); }
    catch (e) { muscles = null; console.error(e); L.innerHTML = '<p>La liste n’a pas pu se charger. Recharge la page.</p>'; return; }
    const ligne = m => `<details class="muscle" data-n="${m.n.replace(/"/g, '')}"><summary><b>${m.t}${m.chef ? `<small>${m.chef}</small>` : ''}</b><span>${m.f[2]}</span></summary><div><dl><div><dt>Innervation</dt><dd>${m.f[1]}</dd></div><div><dt>Origine</dt><dd>${m.f[3]}</dd></div><div><dt>Terminaison</dt><dd>${m.f[4]}</dd></div><div><dt>En anglais</dt><dd>${m.en}</dd></div></dl><a class="b f" href="${m.lien}">Voir en 3D</a></div></details>`;
    L.innerHTML = PARTIES.map(([id, n]) => `<section id="i-${id}"><h2>${n}</h2><div>${muscles.filter(m => m.partie === id).map(ligne).join('')}</div></section>`).join('') + '<p id="i-rien" hidden>Aucun muscle ne correspond.</p>';
    const F = P.querySelector('#i-filtre'), D = [...L.querySelectorAll('details')], C = P.querySelector('#i-compte');
    F.oninput = () => { const t = norme(F.value.trim()).split(/\s+/).filter(Boolean); let k = 0; for (const d of D) { const ok = t.every(x => d.dataset.n.includes(x)); d.hidden = !ok; k += ok; } for (const s of L.querySelectorAll('section')) s.hidden = !s.querySelector('details:not([hidden])'); P.querySelector('#i-rien').hidden = !!k; C.textContent = t.length ? `${k} sur ${D.length}` : `${D.length} muscles et chefs musculaires, avec leur fiche`; }; F.oninput();
    P.querySelector('.parties').onclick = e => { const b = e.target.closest('[data-partie]'); if (!b) return; if (F.value) { F.value = ''; F.oninput(); } P.querySelector('#i-' + b.dataset.partie).scrollIntoView({ block: 'start' }); };
  },
};
