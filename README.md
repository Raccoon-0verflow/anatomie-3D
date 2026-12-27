# anatomie-3D

Le corps humain en 3D dans le navigateur, en français, pour des étudiants en santé.
Nom provisoire du site : « Sous la peau ».

> Outil pédagogique : ni dispositif médical, ni simulateur validé pour la formation chirurgicale.
> Les fiches des muscles n'ont pas encore été relues par un médecin ou un anatomiste.

![Page d'accueil](apercus/accueil.jpg)

| Anatomie | Mouvements | Chirurgie |
|---|---|---|
| ![Grand dorsal sélectionné](apercus/anatomie.jpg) | ![Tractions, muscles colorés selon leur effort](apercus/mouvements.jpg) | ![Canal carpien, première étape](apercus/chirurgie.jpg) |

## Ce qu'on y trouve

| Page | Contenu |
|---|---|
| Accueil | Présentation : à quoi ça sert, ce qu'on apprend, comment ça marche |
| Anatomie | Corps entier et 9 régions, 11 couches à montrer ou à cacher, une fiche par muscle |
| Mouvements | 18 gestes animés, chaque muscle coloré selon son effort |
| Chirurgie | 5 opérations guidées pas à pas et une pratique libre |
| Quiz | Trouver une pièce sur le corps, ou le nerf et l'action d'un muscle |
| Index | 198 muscles et chefs musculaires, avec un lien vers la 3D |

## Lancer le site

```bash
git clone https://github.com/Raccoon-0verflow/anatomie-3D.git
cd anatomie-3D
python3 -m http.server 8000      # puis ouvre http://localhost:8000
```

Il faut un serveur, même minimal : ouvert par double-clic, `index.html` ne peut pas charger ses modules JavaScript ni ses modèles.
Rien à installer, rien à compiler : HTML, CSS, JavaScript, et Three.js fourni avec.

## Où se trouve quoi

| Dossier ou fichier | Rôle |
|---|---|
| `index.html`, `style.css` | la page unique et son style |
| `src/main.js` | adresses, navigation, recherche, clair ou sombre |
| `src/pages.js`, `src/catalogue.js` | pages sans 3D ; liste des régions, gestes et opérations |
| `src/examen.js`, `src/scene.js` | la fenêtre 3D : chargement, caméra, lumière, qualité automatique |
| `src/anatomie.js`, `src/quiz.js`, `src/mouvements.js`, `src/chirurgie.js` | une page 3D chacun |
| `src/fiches.js`, `src/gestes.js`, `src/interventions.js` | le contenu : muscles, gestes, étapes des opérations |
| `src/coupe.js`, `src/chantier.js`, `src/actes.js` | calcul des incisions, de l'écartement, du sang, des sutures |
| `photos/` | les photos de la page d'accueil |
| `models/` | le corps, en JSON |
| `outils/` | essais automatiques et fabrication des modèles |

Chaque vue a son adresse : `#anatomie-thorax`, `#mouvements-tractions`, `#chirurgie-suture`, `#quiz-trouver`, `#piece-femur`.

## Essais

Il faut Node 20.11 ou plus et Playwright, qui pilote un vrai navigateur :

```bash
cd outils
npm install
npx playwright install chromium

node essai.mjs               # tout le site, comme un visiteur sur ordinateur
node essai.mjs tel           # pareil sur téléphone
node demo.mjs carpien        # joue « Montre-moi » à chaque étape (suture, carpien, appendicite, trepan, sternum)
node bloc.mjs suture         # joue l'opération à la souris ; TEL=1 devant la commande pour le doigt
node libre.mjs ../tmp recoud # pratique libre, captures dans tmp/ (cuisse, bras, dos, crane, rx, recoud)
node index3d.mjs             # ouvre chaque fiche en 3D et vérifie que le muscle se voit
node catalogue.mjs           # vérifie que les listes, les images et les noms correspondent
```

Sans carte graphique, compte plusieurs minutes par essai : le navigateur calcule alors l'image avec le processeur.

## Refaire les modèles

Seulement si tu veux changer la géométrie, les noms ou les poids d'animation. Il faut deux fichiers de [Z-Anatomy](https://github.com/Z-Anatomy/Models-of-human-anatomy) : `Startup.blend`, qui se trouve dans `Z-Anatomy.zip`, et la table de noms `TA2.csv`.

```bash
pip install bpy numpy scipy
cd outils && mkdir -p ../tmp
python a_extraire.py Startup.blend ../tmp/brut.pkl      # lit le fichier Blender
./tout.sh TA2.csv                                       # construit le corps, calcule les distances aux os, vérifie, traduit
node noms.mjs                                           # refait la liste de noms de la recherche
node angles.mjs                                         # cherche le meilleur angle de vue de chaque muscle et de chaque os
```

## Limites connues

- Corps masculin seulement. Absents du modèle d'origine : rectum, iléon et cæcum séparés, péritoine, péricarde, utérus et ovaires, branche thénarienne du nerf médian.
- Les niveaux d'effort comparent les muscles entre eux dans un même geste, d'après les études citées dans le site. Ce ne sont pas des mesures sur une personne.
- La fluidité dépend de la carte graphique : le nombre d'images par seconde s'affiche derrière le bouton « Affichage ».

## Sources et licences

Le détail est dans [CREDITS.txt](CREDITS.txt) et sur la page « Sources et crédits » du site.

- **Modèles et images** (`models/`, `img/`, et les vues 3D de `apercus/`) : adaptés de [BodyParts3D](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html) (CC BY 4.0) et de [Z-Anatomy](https://github.com/Z-Anatomy/Models-of-human-anatomy) (CC BY-SA 4.0). Ils sont partagés sous [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.fr), sauf les deux pièces ci-dessous.
- **Pas d'usage commercial en l'état** : le rein (« Kidney », Lissie Cowley, CC BY-NC 4.0) et l'oreille interne (« Anatomy of the Inner Ear », University of Dundee, CC BY-NC-SA 4.0) l'interdisent. Il faudrait d'abord remplacer ces deux modèles.
- **Photos de l'accueil** (`photos/`) : CC BY 2.0, recadrées. Auteurs et liens dans [CREDITS.txt](CREDITS.txt). Elles apparaissent aussi dans `apercus/accueil.jpg`.
- **Three.js** : MIT. **Sofia Sans** : SIL Open Font License 1.1.
- **Code du site** : aucune licence choisie pour l'instant.
