# Licences

> English version: [licenses.md](./licenses.md)

Synthèse des licences d'urban-archimate et de tout ce qu'il utilise,
à jour pour la version 0.10.0. C'est une synthèse informative, pas un
avis juridique : en cas de doute, le texte des licences fait foi
(fichiers `LICENSE`, `NOTICE` et `THIRD-PARTY-LICENSES.txt`).

## En bref

- **urban-archimate est sous licence MIT.**
- Tout ce que le composant embarque est sous licence **permissive**
  (MIT, ISC, BSD-3-Clause, Apache-2.0). Aucune licence copyleft (GPL,
  LGPL, MPL…) dans ce qui est livré.
- On peut l'utiliser, le modifier, le redistribuer et l'intégrer dans
  un logiciel commercial ou propriétaire.
- La seule obligation pratique : **garder les notices de licence avec
  le code**. Le paquet les livre lui-même : `LICENSE`, `NOTICE` et
  `THIRD-PARTY-LICENSES.txt`.
- ArchiMate® est une marque déposée de The Open Group.

## 1. La licence du composant

**MIT**, © 2026 black beard (fichier [`LICENSE`](../LICENSE)).

| Permis | Obligatoire | Exclu |
|---|---|---|
| Utiliser, copier, modifier, fusionner, publier, redistribuer, sous-licencier, vendre | Garder la notice de copyright et le texte de la licence dans toute copie | Toute garantie : le logiciel est fourni « tel quel » |

**Origine du code.** urban-archimate reprend et poursuit
[`archimate-js`](https://github.com/archimodel/archimate-js) de
Vincent Boulet (MIT, © 2022), version 0.0.4, commit `9c73897`. Ce code
vit dans `lib/`. L'attribution est conservée dans
[`NOTICE`](../NOTICE).

**Marque ArchiMate.** ArchiMate® est une marque déposée de The Open
Group. Les tables de relations
(`data/archimate-relationship-tables.json`) viennent d'archimate-js,
qui les a établies d'après la spécification ArchiMate 3.2.

## 2. Ce que contient le paquet livré

Le paquet Python `urban-archimate` (PyPI) contient :

- `urban-archimate.js`, le composant construit, et sa sourcemap ;
- les types TypeScript du contrat et le JSON Schema du modèle hydraté ;
- `LICENSE`, `NOTICE` et `THIRD-PARTY-LICENSES.txt` ;
- le module Python `urban_archimate` (fonction `mount`).

`urban-archimate.js` embarque le code de **25 projets tiers**. La
liste vient de la sourcemap du bundle : c'est ce qui est réellement
livré, pas seulement ce qui est déclaré.

| Projet | Version | Licence | Titulaire du copyright | Rôle |
|---|---|---|---|---|
| `archimate-js` | 0.0.4 | MIT | Vincent Boulet | code d'origine du composant (`lib/`) |
| `diagram-js` | 15.30.1 | MIT | Camunda Services GmbH | moteur de diagramme |
| `diagram-js-direct-editing` | 3.6.0 | MIT | camunda Services GmbH | édition des libellés sur place |
| `didi` | 12.0.0 | MIT | Vojta Jína | injection de dépendances (via diagram-js) |
| `min-dash` | 5.1.0 | MIT | camunda Services GmbH | utilitaires |
| `min-dom` | 5.3.0 | MIT | Nico Rehwaldt | utilitaires DOM |
| `domify` | 3.0.0 | MIT | TJ Holowaychuk | création de DOM (via min-dom) |
| `tiny-svg` | 4.1.4 | MIT | Nico Rehwaldt | manipulation SVG |
| `path-intersection` | 4.2.1 | MIT | camunda Services GmbH | intersections de tracés (via diagram-js) |
| `preact` | 10.29.8 | MIT | Jason Miller | interface des menus (via diagram-js) |
| `htm` | 3.1.1 | **Apache-2.0** | Google Inc. | gabarits de l'interface (via diagram-js) |
| `clsx` | 2.1.1 | MIT | Luke Edwards | classes CSS (via diagram-js) |
| `inherits-browser` | 0.1.0 | **ISC** | Nico Rehwaldt, Isaac Z. Schlueter | héritage de classes |
| `ids` | 3.0.2 | MIT | camunda Services GmbH | génération d'identifiants |
| `moddle` | 8.2.1 | MIT | Camunda Services GmbH | métamodèle ArchiMate |
| `moddle-xml` | 12.3.2 | MIT | Camunda Services GmbH | XML (export Open Group) |
| `saxen` | 11.2.0 | MIT | Vopilovskii Konstantin | analyse XML (via moddle-xml) |
| `object-refs` | 0.4.0 | MIT | camunda Services GmbH | références bidirectionnelles |
| `ajv` | 8.20.0 | MIT | Evgeny Poberezkin | validation JSON Schema du modèle |
| `fast-deep-equal` | 3.1.3 | MIT | Evgeny Poberezkin | comparaison (via ajv) |
| `fast-uri` | 3.1.9 | **BSD-3-Clause** | Gary Court, The Fastify team | analyse d'URI (via ajv) |
| `json-schema-traverse` | 1.0.0 | MIT | Evgeny Poberezkin | parcours de schéma (via ajv) |
| `js-yaml` | 5.5.0 | MIT | Vitaly Puzrin | lecture du YAML |
| `hex-and-rgba` | 2.0.0 | MIT | BananaAcid | conversion de couleurs |
| `css.escape` | 1.5.1 | MIT | Mathias Bynens | échappement CSS |

Répartition : 22 MIT, 1 ISC, 1 BSD-3-Clause, 1 Apache-2.0.

## 3. Ce que chaque licence demande

| Licence | Projets | À faire quand on redistribue |
|---|---|---|
| MIT | 22 | Garder la notice de copyright et le texte de la licence. |
| ISC | `inherits-browser` | Comme MIT. |
| BSD-3-Clause | `fast-uri` | Comme MIT, et ne pas utiliser le nom des auteurs pour promouvoir un produit dérivé sans leur accord. |
| Apache-2.0 | `htm` | Fournir une copie de la licence, garder les mentions d'auteur, signaler les fichiers modifiés (nous ne modifions pas htm), reproduire son fichier NOTICE s'il en a un (htm n'en a pas). Apache-2.0 accorde aussi une licence de brevet. |

Cas particulier : le fichier NOTICE de `path-intersection` indique que
son code dérive de Snap.svg (Apache-2.0, © 2013 Adobe Systems). Ce
NOTICE est reproduit.

Ces obligations sont remplies par :

- `THIRD-PARTY-LICENSES.txt`, qui contient le texte complet de chaque
  licence et chaque NOTICE ;
- une bannière en tête de `urban-archimate.js`, qui renvoie à ce
  fichier quand le JS circule seul.

## 4. Dépendances Python

| Paquet | Licence | Rôle |
|---|---|---|
| `starlette` | BSD-3-Clause | seule dépendance déclarée, pour `mount()` |
| `anyio` | MIT | dépendance de starlette |
| `idna` | BSD-3-Clause | dépendance d'anyio |
| `typing_extensions` | PSF-2.0 | dépendance d'anyio, selon la version de Python |

Ces paquets sont installés par pip chez l'hôte. Ils ne sont pas
embarqués dans notre paquet, donc leurs notices voyagent avec eux.
Versions constatées en décembre 2026 : starlette 1.10.0, anyio 4.16.0,
idna 3.20, typing_extensions 4.16.0.

## 5. Ce qui n'est pas livré

### La police archimate-font

`vendor/archimate-font` (OFL-1.1, Vincent Boulet) sert seulement à
l'ancienne page `demo/`, via `assets/archimate-js.css`. Le composant
dessine ses pictogrammes en SVG et n'embarque pas cette police. Elle
n'est pas dans le paquet PyPI.

### Les outils de développement

| Outil | Licence | Usage |
|---|---|---|
| `vite`, `vite-node` | MIT | construction |
| `vitest`, `@vitest/browser-playwright` | MIT | tests |
| `playwright` | Apache-2.0 | navigateur des tests |
| `typescript` | Apache-2.0 | typage |
| `eslint`, `@eslint/js`, `typescript-eslint`, `globals` | MIT | lint |
| `@types/js-yaml` | MIT | types |
| `react`, `react-dom` | MIT | test d'intégration dans un hôte React |
| `mermaid`, `mermaid10` (Mermaid 11 et 10) | MIT | tests : rendre les exports Mermaid avec le vrai Mermaid |
| `@fontsource/ibm-plex-sans`, `@fontsource/ibm-plex-mono` | OFL-1.1 | polices du site de démonstration |

L'arbre complet installé compte 339 paquets : 250 MIT, 40 ISC,
20 Apache-2.0, 10 BSD-3-Clause, 6 BSD-2-Clause, 3 OFL-1.1, 3 MPL-2.0,
2 BlueOak-1.0.0, 1 PSF-2.0, 1 Unlicense, 1 « MPL-2.0 ou Apache-2.0 »
(`dompurify`), 1 EPL-2.0 (`elkjs`), et `khroma`, sans champ de licence
mais sous MIT d'après son fichier de licence. Les licences à
réciprocité faible sont toutes dans des outils : `lightningcss`
(MPL-2.0, outil interne de Vite pendant la construction), `elkjs`
(EPL-2.0) et `dompurify` (au choix MPL-2.0 ou Apache-2.0), tirés par
Mermaid pour les tests. Aucun de ces codes n'est embarqué : ils
n'imposent rien au paquet livré.

### La CI

Les actions GitHub de la CI (récupération du code, Node, Python,
Pages, publication PyPI) s'exécutent chez GitHub. Elles ne sont pas
redistribuées.

## 6. Le site de démonstration

Le site publié sur GitHub Pages redistribue le composant et les
polices **IBM Plex Sans** et **IBM Plex Mono** (OFL-1.1, © IBM Corp.).
L'OFL permet d'utiliser, d'intégrer et de redistribuer ces polices
avec un logiciel, à condition de ne pas les vendre seules et de garder
leur licence. Le site publie `THIRD-PARTY-LICENSES.txt` (notices du
composant et licence des polices), avec un lien en pied de page.

## 7. Compatibilité

Toutes ces licences sont permissives et compatibles avec la MIT du
composant. Un hôte, libre ou propriétaire (Ossie-studio ou un autre),
peut intégrer urban-archimate sans contrainte sur son propre code.

Une seule condition : s'il redistribue `urban-archimate.js`, il garde
`LICENSE`, `NOTICE` et `THIRD-PARTY-LICENSES.txt` à côté. Le module
Python les sert déjà au même endroit que le JS
(`<chemin>/THIRD-PARTY-LICENSES.txt`).

## 8. Comment cette synthèse reste à jour

- `THIRD-PARTY-LICENSES.txt` est généré par
  `scripts/third-party-licenses.mjs` à chaque `npm run build`, à
  partir de la sourcemap du bundle.
- La CI échoue si le fichier versionné ne correspond plus au bundle.
- Le build échoue si un projet embarqué n'est pas cité dans cette
  synthèse (en français et en anglais).
- Pour ajouter une dépendance : lancer `npm run build`, compléter le
  tableau de la section 2 dans les deux langues, committer le fichier
  régénéré.

## 9. Historique

Les versions **0.1.0 à 0.2.4** ont été publiées sur PyPI sans ces
notices : la wheel ne contenait ni `LICENSE`, ni `NOTICE`, ni les
textes tiers, et le bundle n'en gardait aucune trace. C'est corrigé à
partir de la **0.3.0** : il est recommandé d'utiliser au moins cette
version.
