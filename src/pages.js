// Les pages sans 3D : accueil, choix d'une région, d'un geste ou d'une opération, quiz, index des muscles, crédits.
import { REGIONS, PARTIES, MOUVEMENTS, OPERATIONS, QUIZ, adresse, norme, decoupe } from './catalogue.js';

export const TITRES = { accueil: '', anatomie: 'Anatomie', mouvements: 'Mouvements', chirurgie: 'Chirurgie', quiz: 'Quiz', index: 'Index des muscles', credits: 'Sources et crédits' };
const LOUPE = '<svg viewBox="0 0 22 22" aria-hidden="true"><circle cx="9" cy="9" r="6.5"/><path d="m14 14 6 6"/></svg>';
const image = (f, classe = '', tot = false) => `<img${classe && ` class="${classe}"`} src="img/${f}.webp" alt=""${tot ? '' : ' loading="lazy"'}>`;
const cote = (g, d) => `<span class="rep g" aria-hidden="true">${g}</span><span class="rep d" aria-hidden="true">${d}</span>`;
/** Le nom sur deux lignes : les deux derniers mots restent ensemble. */
const nomEn2 = n => n.split(' ').length > 2 ? n.replace(/ (?=\S+$)/, '\u00a0') : n;
const tete = (t, p) => `<div class="tete"><h1>${t}</h1><p>${p}</p></div>`;

export const accueil = nom => `<div class="accueil">
  <section class="intro">
    <h1>${nomEn2(nom)}</h1>
    <p class="phrase">Le corps humain en 3D. Tourne autour, enlève la peau, regarde les muscles travailler, entraîne-toi à opérer.</p>
    <div class="outils"><form class="chercheur" role="search"><label class="cherche">${LOUPE}<span class="vh">Chercher</span><input type="search" placeholder="Un muscle, un os, un nerf" autocomplete="off" role="combobox" aria-expanded="false" aria-controls="trouves-a"></label><ul class="trouves" id="trouves-a" role="listbox" aria-label="Résultats" hidden></ul></form>
    <div class="deux"><a class="b" href="#quiz">Quiz</a><a class="b" href="#index">Index des muscles</a></div></div>
  </section>
  <a class="film un" href="#anatomie">${image('corps', 'corps', true)}${image('buste', 'buste')}<p class="hg"><b>Corps entier</b>De la peau aux os</p>${cote('D', 'G')}<span class="b f">Anatomie</span><span class="ech" aria-hidden="true">20 cm</span></a>
  <a class="film deux2" href="#mouvements">${image('tractions', 'tractions', true)}<p class="hg"><b>${MOUVEMENTS.length} gestes</b>Des tractions à la course</p><span class="b f">Mouvements</span></a>
  <a class="film trois" href="#chirurgie">${image('thorax', 'thorax', true)}<p class="hg"><b>${OPERATIONS.length - 1} opérations</b>Pas à pas, instruments en main</p><span class="b f">Chirurgie</span></a>
  <div class="bas"><div class="ton" role="group" aria-label="Fond"><button class="b" type="button" data-met="sombre">Sombre</button><button class="b" type="button" data-met="clair">Clair</button></div>
  <p class="source">Outil pédagogique, pas un simulateur validé.<br><a href="#credits">Sources et crédits</a> : BodyParts3D, Z-Anatomy.</p></div>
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
  <h2>Mouvements</h2><p>Les couleurs comparent les muscles entre eux, dans un même geste. Ce ne sont pas des mesures. Elles s’appuient sur ces travaux :</p>
  <dl class="refs">${MOUVEMENTS.map(([id, n, , s]) => `<div><dt><a href="#mouvements-${id}">${n}</a></dt><dd>${s.map(lien).join(', ')}</dd></div>`).join('')}</dl>
  <h2>Opérations</h2><dl class="refs">${OPERATIONS.filter(o => o[3].length).map(([id, n, , s]) => `<div><dt><a href="#chirurgie-${id}">${n}</a></dt><dd>${s.map(lien).join(', ')}</dd></div>`).join('')}</dl>
  <h2>Logiciel et police</h2><p>Three.js, licence MIT. Sofia Sans, © 2019 The Sofia Sans Project Authors, licence SIL Open Font.</p><p class="source">Version 4.0.1, 26 décembre 2026.</p></div>`;

// ------------------------------------------------------------------ index des muscles
export const index = () => `<div class="index"><div class="tete"><h1>Index des muscles</h1><p id="i-compte" role="status"></p></div>
  <label class="cherche">${LOUPE}<span class="vh">Filtrer la liste</span><input type="search" id="i-filtre" placeholder="Filtrer : un nom, un nerf, une action" autocomplete="off"></label>
  <nav class="parties" aria-label="Régions">${PARTIES.map(([id, n]) => `<button class="b" type="button" data-partie="${id}">${n}</button>`).join('')}</nav>
  <div id="i-liste"><p>Chargement de la liste.</p></div></div>`;
let muscles = null;
export const APRES = {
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
