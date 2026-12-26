// Ce que le site propose, en noms seulement : pages de choix, recherche, adresses et crédits s'en servent sans charger la 3D.
// Les gestes et les opérations eux-mêmes sont dans gestes.js et interventions.js ; tools/catalogue.mjs vérifie que tout correspond.

/** [adresse, nom, centre et taille de la vue en mètres] */
export const REGIONS = [
  ['corps', 'Corps entier'], ['tete', 'Tête et cou', [0, 1.52, 0, .16]], ['thorax', 'Thorax', [0, 1.27, 0, .22]], ['abdomen', 'Abdomen', [0, 1.03, 0, .2]], ['epaule', 'Épaule', [.16, 1.36, 0, .14]],
  ['bras', 'Bras et coude', [.21, 1.15, 0, .16]], ['main', 'Main', [.27, .79, .03, .12]], ['hanche', 'Hanche', [.09, .87, 0, .18]], ['genou', 'Genou', [.08, .46, 0, .14]], ['pied', 'Pied', [.09, .05, .02, .13]],
];
/** Parties de l'index des muscles, de la tête aux pieds. */
export const PARTIES = [['tete', 'Tête et cou'], ['thorax', 'Thorax et haut du dos'], ['epaule', 'Épaule et bras'], ['avantbras', 'Avant-bras'], ['main', 'Main'], ['abdomen', 'Abdomen et lombes'], ['bassin', 'Bassin et hanche'], ['cuisse', 'Cuisse'], ['jambe', 'Jambe'], ['pied', 'Pied']];
export const COUCHES_NOM = { peau: 'Peau', muscles: 'Muscles', fascias: 'Fascias', os: 'Os et dents', ligaments: 'Ligaments et disques', arteres: 'Artères', veines: 'Veines', nerfs: 'Nerfs', cerveau: 'Cerveau et œil', organes: 'Organes' };
/** [adresse, nom, muscles en jeu, sources] */
export const MOUVEMENTS = [
  ["tractions", "Tractions", "Dos, biceps, avant-bras", [["Youdas 2010", "https://doi.org/10.1519/JSC.0b013e3181f1598c"], ["Dickie 2017", "https://doi.org/10.1016/j.jelekin.2016.11.004"]]],
  ["pompes", "Pompes", "Pectoraux, triceps, gainage", [["Marcolin 2015", "https://doi.org/10.4085/1062-6050-50.9.09"], ["Calatayud 2014", "https://doi.org/10.3810/psm.2014.11.2097"]]],
  ["couche", "Développé couché", "Pectoraux, triceps, deltoïde antérieur", [["Stastny 2017", "https://doi.org/10.1371/journal.pone.0171632"]]],
  ["militaire", "Développé militaire", "Épaules, triceps, trapèze", [["Kohler 2010", "https://doi.org/10.1519/JSC.0b013e3181c8655a"], ["Błażkiewicz 2022", "https://doi.org/10.3390/s22249762"]]],
  ["rowing", "Rowing buste penché", "Dos, arrière d’épaule, lombaires", [["Fenwick 2009", "https://doi.org/10.1519/JSC.0b013e3181942019"]]],
  ["curl", "Curl biceps", "Fléchisseurs du coude", [["Neumann, Kinesiology of the Musculoskeletal System", ""]]],
  ["laterales", "Élévations latérales", "Deltoïde moyen, supra-épineux", [["Coratella 2020", "https://doi.org/10.3390/ijerph17176015"]]],
  ["squat", "Squat", "Quadriceps, fessiers, adducteurs", [["Contreras 2016", "https://doi.org/10.1123/jab.2015-0113"], ["Mehls 2022", "https://doi.org/10.1519/JSC.0000000000003469"], ["Wang 2021", "https://doi.org/10.3389/fnbot.2021.625479"]]],
  ["fente", "Fentes avant", "Fessiers, quadriceps, équilibre", [["Krause Neto 2020", "https://pubmed.ncbi.nlm.nih.gov/32132843/"]]],
  ["caisse", "Montée sur caisse", "Grand fessier, quadriceps (step-up)", [["Krause Neto 2020", "https://pubmed.ncbi.nlm.nih.gov/32132843/"]]],
  ["terre", "Soulevé de terre", "Dos, fessiers, cuisses, poigne", [["Martín-Fuentes 2020", "https://doi.org/10.1371/journal.pone.0229507"]]],
  ["pont", "Relevé de bassin", "Grand fessier (hip thrust)", [["Krause Neto 2020", "https://pubmed.ncbi.nlm.nih.gov/32132843/"]]],
  ["mollets", "Montée sur pointes", "Gastrocnémiens, soléaire", [["Hébert-Losier 2012", "https://doi.org/10.1519/JSC.0b013e31824435cf"]]],
  ["crunch", "Crunch", "Droit de l’abdomen, obliques", [["Escamilla 2016", "https://doi.org/10.1177/1941738116653931"]]],
  ["gainage", "Gainage (planche)", "Sangle abdominale, sans bouger", [["Escamilla 2016", "https://doi.org/10.1177/1941738116653931"]]],
  ["marche", "Marche", "Chaque muscle agit au bon moment", [["Thompson, Univ. d’Oklahoma", "https://ouhsc.edu/bserdac/dthompso/web/gait/kinetics/mmactsum.htm"]]],
  ["course", "Course", "Rebond, propulsion, phase de vol", [["Chumanov 2012", "https://doi.org/10.1016/j.gaitpost.2012.02.023"]]],
  ["saut", "Saut vertical", "Des hanches vers les chevilles", [["Čoh 2015", "https://pubmed.ncbi.nlm.nih.gov/26434025/"]]],
];
/** [adresse, nom, précision, sources] */
export const OPERATIONS = [
  ["suture", "Suturer une plaie", "Avant-bras, points séparés", [["Manuel MSD, réparer une lacération", "https://www.msdmanuals.com/fr/professional/blessures-empoisonnement/comment-prendre-soin-des-plaies-et-des-lacérations/comment-réparer-une-lacération-avec-des-points-séparés-simples"]]],
  ["carpien", "Libérer le nerf médian", "Canal carpien, main droite", [["Université de Virginie, libération à ciel ouvert", "https://med.virginia.edu/orthopaedic-surgery/wp-content/uploads/sites/242/2020/04/20_Open-Carpal-Tunnel-Release_transcript.txt"], ["PMC9748840", "https://pmc.ncbi.nlm.nih.gov/articles/PMC9748840/"], ["PMC7932731", "https://pmc.ncbi.nlm.nih.gov/articles/PMC7932731/"]]],
  ["appendicite", "Retirer l’appendice", "Voie de McBurney, à droite du ventre", [["PMC3820597", "https://pmc.ncbi.nlm.nih.gov/articles/PMC3820597/"], ["Wikipédia (en), Appendectomy", "https://en.wikipedia.org/wiki/Appendectomy"]]],
  ["trepan", "Percer un trou de trépan", "Hématome sous-dural, côté droit du crâne", [["Vanderbilt, Global Surgical Atlas, Burr hole craniotomy", "https://www.vumc.org/global-surgical-atlas/sites/default/files/public_files/PDF/Burrhole%20craniotomy%20(Complete).pdf"]]],
  ["sternum", "Ouvrir le thorax", "Sternotomie médiane, accès au cœur", [["Vanderbilt, Global Surgical Atlas, Sternotomy", "https://www.vumc.org/global-surgical-atlas/sites/default/files/public_files/PDF/Sternotomy.pdf"]]],
  ["libre", "Pratique libre", "Où tu veux, avec tous les instruments", []],
];

/** [adresse, nom, règle] */
export const QUIZ = [['trouver', 'Trouver sur le corps', 'Un nom s’affiche. Touche la bonne pièce.'], ['muscles', 'Nerf et action', 'Un muscle s’allume. Choisis son nerf ou son action.']];

/** Noms français faux dans le modèle d'origine, corrigés à l'affichage. */
export const CORRIGE = { 'Flexor digiti minimi of foot': 'Fléchisseur du petit orteil', 'Posterior talofibular ligament': 'Ligament talofibulaire postérieur' };
/** « Chef claviculaire du grand pectoral » donne ['Grand pectoral', 'Chef claviculaire'] ; « Muscle deltoïde » donne ['Deltoïde', '']. */
export function decoupe(nom) {
  const maj = s => s[0].toUpperCase() + s.slice(1), a = nom.match(/^((?:Chef|Partie|Ventre) \S+) (?:du |de l’|de la |des )(?:muscle )?(.+)$/), b = nom.match(/^(.+), (partie .+)$/);
  if (a) return [maj(a[2]), a[1]]; if (b) return [b[1], maj(b[2])]; return [maj(nom.replace(/^Muscles? /, '')), ''];
}
/** Nom anglais du modèle vers adresse : « Long head of biceps brachii » donne « long-head-of-biceps-brachii ». */
export const adresse = en => en.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase();
export const norme = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/œ/g, 'oe').replace(/’/g, "'");
