# urban-archimate

> English version: [README.md](./README.md)

Éditeur de diagrammes ArchiMate®, livré comme composant web
(`<urban-archimate>`) et construit sur
[diagram-js](https://github.com/bpmn-io/diagram-js), le moteur de
diagrammes du projet [bpmn.io](https://bpmn.io).

Le composant est fait pour des hôtes comme Ossie-studio : **l'hôte
possède les objets**, leurs types, les règles de traduction et les
règles de relation ; le composant affiche et modifie des vues ArchiMate
de ces objets. Il ne touche jamais au disque : c'est l'hôte qui lit et
écrit les fichiers.

## Ce qu'il fait

- Affiche toute la notation **ArchiMate 3.2** : chaque élément de
  chaque couche, les jonctions, chaque relation, les notes, les cadres,
  l'imbrication ([contrôle visuel](./docs/captures/tous-elements.png)).
- Charge un **modèle YAML hydraté** (objets, types, règles, graphique)
  et rend, à l'enregistrement, le modèle sans les données, le fichier
  graphique et les relations tracées par l'utilisateur.
- **Boîte à outils fournie par l'hôte**, remplie avec les vrais objets
  de sa cartographie ; on pose par glisser-déposer ou par clic.
- **Règles de relation venant de l'hôte** : une liaison interdite est
  refusée ; l'hôte peut aussi prendre tout le geste de liaison en
  charge, et rendre des relations ou un lien dessiné seulement
  (maquette, `ConnectResult.generique`). Voir le
  [contrat](./docs/contrat.md#délégués-fonctions-fournies-par-lhôte).
- **Grille de propriétés** pilotée par le schéma du type (ou masquée,
  pour que l'hôte branche la sienne).
- **Plusieurs vues** par modèle, avec des onglets ; **étiquettes des
  relations** configurables (valeurs, couleurs, fond, marges, largeur),
  reconnaissables : cliquer une étiquette sélectionne sa relation, et
  la relation sélectionnée met toutes ses étiquettes en évidence.
- **Exports faits par le composant** (standard d'export urban-*) : SVG
  et PNG d'une vue, Mermaid et PlantUML d'une vue, format d'échange
  Open Group (XSD 3.1) du modèle — même quand le composant est masqué
  ou n'a jamais été mis dans la page.
- **Recherche et sélection pilotées par l'hôte** : `search(texte)`
  rend les objets du diagramme dont le nom contient le texte,
  `select(cle)` en sélectionne un (et ouvre sa vue au besoin). Avec le
  délégué `search`, l'hôte reprend le résultat, par exemple pour
  filtrer sur les propriétés des objets reliés.
- **Tout sélectionner** : Ctrl + A (⌘ A sur Mac) ou le menu du clic
  droit du composant sélectionnent tous les objets de la vue affichée ;
  `selectAll()` fait de même pour l'hôte.
- **Copier et coller d'une vue à l'autre**, et d'un modèle à l'autre
  dans la même page : Ctrl + C / Ctrl + V (⌘ sur Mac), le menu du clic
  droit, ou `copy()` / `paste()`. Coller pose **les mêmes objets**
  (mêmes clés), jamais des doublons, en une seule opération qu'on
  annule d'un coup. Avec le délégué `paste`, l'hôte décide de ce qui
  peut être posé dans la vue cible (point de vue, objets supprimés) et
  en donne les données actuelles. **Sans lui, le collage ne pose que
  les objets déjà chargés dans le modèle, sans contrôle de point de
  vue.**
- **Éléments génériques (maquette)** : une boîte typée rattachée à
  aucun objet, en pointillés et marquée « maquette » (aussi dans les
  exports d'image), pour dessiner une vue avant que les vrais objets
  existent ; des liens dessinés seulement entre eux. Plus tard, la
  grille rattache un élément générique à un objet choisi par l'hôte
  (même place, ses liens restent) et associe un lien dessiné à une
  vraie relation.
- **Cultures d'un modèle** : les éléments et les relations peuvent
  porter un libellé par langue (`cultures`, `culture_affichee`,
  `libelles`), rangé dans le modèle seulement — le nom des objets ne
  change pas. Le dessin, la recherche et les exports suivent la culture
  affichée ; un objet sans libellé dans cette culture garde son nom
  d'origine, en italique avec une petite marque « non traduit »
  (absente des exports, et retirée par l'attribut
  `no-untranslated-mark` pour un diagramme montré à des lecteurs). L'hôte fait la saisie dans sa grille
  (`setCultures`, `setDisplayedCulture`, `setLabel`, `getLabels`,
  `countLabels`, événement `culture-change`). Voir le
  [contrat](./docs/contrat.md#cultures-dun-modèle).

  **Règle des étiquettes configurées (`x-etiquettes`)**, à appliquer
  telle quelle par un hôte qui refait les exports textuels (Mermaid,
  PlantUML) : le libellé traduit remplace **toute étiquette dont la valeur est le nom
  de l'objet** (chemin `$.nom`), et seulement celles-là. Les étiquettes qui
  montrent d'autres propriétés ne changent pas. Sans `x-etiquettes`, le
  libellé traduit remplace l'étiquette par défaut (le nom). Dans les
  exports textuels, le nom d'un élément ou d'une relation est remplacé
  par son libellé dans la culture affichée quand il en a un.
- **Objets en erreur** : l'hôte signale des objets par leur clé
  (`setObjectsInError`) ; leur nom est dessiné en rouge — le texte
  seulement, dans les exports d'image aussi —, jamais enregistré et
  sans événement. Voir le
  [contrat](./docs/contrat.md#objets-en-erreur).
- **Style des relations** : l'hôte impose le trait par type de
  relation (`setRelationStyles`) : motif, couleur, épaisseur ; la
  pointe prend la couleur. Dans les exports d'image aussi, jamais
  enregistré. Voir le
  [contrat](./docs/contrat.md#style-des-relations).
- **Couleur des notes** : une note prend un fond dans une palette de
  huit teintes claires (`getNoteColors`, `setNoteColor`, menu du clic
  droit), enregistré dans le graphique par son id, gardé par le
  copier-coller et les exports. Voir le
  [contrat](./docs/contrat.md#couleur-des-notes).
- **Légende du modèle** : le modèle porte des items ordonnés
  `{ id, libelle, couleur }` (`setLegend`) ; l'hôte en marque des
  éléments (`setElementLegend`, par clé ou `{ viewElementId }` pour un
  élément générique), dans toutes les vues. Les éléments marqués
  portent des pastilles de couleur avec une infobulle ; chaque vue peut
  montrer un cartouche « Légende » déplaçable, qui garde sa place
  caché puis remontré (`setLegendShown`, événement `legend-change`). Les libellés des items sont donnés par
  l'hôte et **ne sont pas traduits**. Voir le
  [contrat](./docs/contrat.md#légende-du-modèle).
- Lecture seule, thème par variables CSS (`--ua-*`).

## Installation et utilisation

Le composant est publié sur **PyPI** (paquet `urban-archimate`). Il
embarque le JS construit, les types TypeScript du contrat, le JSON
Schema du modèle hydraté et les notices de licence.

```bash
pip install urban-archimate==0.18.0
```

```python
import urban_archimate
urban_archimate.mount(app, "/api/archimate")   # FastAPI / Starlette
```

```html
<script type="module" src="/api/archimate/urban-archimate.js"></script>
<urban-archimate toolbox-accordeon></urban-archimate>
<script type="module">
  const editeur = document.querySelector('urban-archimate');
  // connect (facultatif) prend tout le geste de liaison : l'hôte rend
  // les relations à poser, ou un lien dessiné seulement ({ generique }),
  // le composant n'ouvre aucun panneau interne
  editeur.delegates = { toolbox, drop, allowedRelations, connect };
  editeur.addEventListener('changed', (e) => { /* marquer « modifié » */ });
  editeur.addEventListener('selection', (e) => { /* e.detail.elements */ });
  await editeur.loadModel(modeleHydrate);
  const { modele, graphique, nouvellesRelations } = editeur.save();
</script>
```

Attributs : `read-only`, `no-properties` (masque la grille de
propriétés intégrée), `toolbox-accordeon` (un seul groupe d'outils
ouvert à la fois). Les styles sont isolés (shadow DOM) ; par défaut, le
composant porte l'identité « Cartographe » d'Ossie Studio.

## Documentation

| Sujet | Français | English |
|---|---|---|
| Contrat du composant (modèle, délégués, élément, événements, thème) | [docs/contrat.md](./docs/contrat.md) | [docs/contract.md](./docs/contract.md) |
| Licences du composant et de tout ce qu'il utilise | [docs/licences.md](./docs/licences.md) | [docs/licenses.md](./docs/licenses.md) |
| Changements par version | [CHANGELOG.md](./CHANGELOG.md) | [CHANGELOG.md](./CHANGELOG.md) (en français) |

Les types TypeScript font foi :
[`src/contract/types.ts`](./src/contract/types.ts).

## Démonstration

Le dépôt embarque un **site de démonstration** (`site/`) : un hôte
statique dans un domaine neutre (une boutique en ligne) qui possède les
fichiers (un objet par fichier, types, règles, deux modèles et leurs
graphiques), hydrate un modèle, fournit la boîte à outils et répond aux
délégués. Boutons : lecture seule, affichage du modèle enregistré, du
graphique et des nouvelles relations tels que le composant les rend,
export Open Group.

Il est publié sur **GitHub Pages** par la CI à chaque poussée sur
`main` : <https://gaelgael5.github.io/urban-archimate/>.

```bash
npx vite --config site/vite.config.js   # développement
npm run build:site                      # construction (dist-site/)
```

## Développement

```bash
npm install
npm run lint        # eslint
npm run typecheck   # tsc
npm test            # vitest : unitaires (node) + navigateur (vrai Chromium)
npm run build       # bibliothèque dans dist/ + THIRD-PARTY-LICENSES.txt
npm run build:python  # assemble le paquet Python
```

La publication sur PyPI est faite par la CI à chaque étiquette
`vX.Y.Z` (versionnage sémantique). Le dépôt est déclaré « trusted
publisher » du projet PyPI, environnement `pypi`.

## Origine

Ce dépôt reprend et poursuit
[archimate-js](https://github.com/archimodel/archimate-js) de
**Vincent Boulet** (licence MIT, version 0.0.4, dernier commit amont en
novembre 2024). Voir [NOTICE](./NOTICE) pour le commit exact repris.
Les dépendances ont été montées à leurs versions actuelles (diagram-js
12 → 15, moddle 5 → 8…), et on a ajouté le contrat du composant, la
boîte à outils, la grille de propriétés, le composant web et les
tests.

## Licence

**MIT** — voir [LICENSE](./LICENSE).

`urban-archimate.js` embarque le code de 25 projets tiers, tous sous
licence permissive (MIT, ISC, BSD-3-Clause, Apache-2.0) : leurs notices
complètes sont dans [THIRD-PARTY-LICENSES.txt](./THIRD-PARTY-LICENSES.txt),
livré avec le paquet. La synthèse de chaque licence, et de ce qu'elle
demande, est dans [docs/licences.md](./docs/licences.md).

ArchiMate® est une marque déposée de The Open Group.
