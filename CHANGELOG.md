# Journal des changements

Versionnage sémantique. Le paquet est publié sur PyPI
(`pip install urban-archimate==x.y.z`) à chaque étiquette `vx.y.z`.

## 0.18.0 — 17 décembre 2026

- **Le délégué `connect` peut rendre un lien dessiné seulement**
  (maquette) : `ConnectResult.generique: { type, archimate, nom? }` à
  la place de `relations`. Le composant trace le lien entre les deux
  objets, dans le sens du geste, comme les liens des éléments
  génériques : même dessin, sélectionné, une étape d'annulation,
  enregistré dans la vue (`connexions[].generique`), jamais dans
  `nouvellesRelations`. Le type ArchiMate doit être une relation
  permise de la source vers la cible par la notation ; sinon rien
  n'est posé et la boîte à outils affiche le message. Exactement un
  des deux champs : `relations` et `generique` ensemble, ou un résultat
  sans l'un ni l'autre (`{}`), n'ont aucun effet et écrivent un
  avertissement dans la console ; `null` et `relations: []` annulent
  toujours sans rien dire. « Associer à une relation » ignore un
  `generique` (avertissement). Type : `ConnectResult.relations` devient
  facultatif.
- **Correctif** : le message d'erreur d'un geste délégué à `connect`
  (relation dont une extrémité n'est pas dans la vue, par exemple)
  était aussitôt effacé par la fin de l'attente ; il reste maintenant
  affiché.

## 0.17.1 — 16 décembre 2026

- **Le cartouche de légende caché garde sa place.** Caché par
  `setLegendShown(false)`, il reste dans le graphique avec
  `masquee: true` (`vues.<vue>.legende: { x, y, masquee: true }`) ;
  remontré, il revient à sa place, même après enregistrement et
  rechargement. En 0.17.0, le masquage effaçait la place, et le
  cartouche remontré se reposait à droite du dessin. Le premier
  affichage d'une vue le pose toujours à droite du dessin. Une vue qui
  n'a jamais montré le cartouche n'a toujours pas de clé `legende`.
  Masquer et remontrer restent chacun une étape d'annulation ;
  `isLegendShown()` rend `false` pour un cartouche caché. Schéma :
  `masquee` n'accepte que `true` ; type `LegendPlace` exporté. L'API ne
  change pas.

## 0.17.0 — 16 décembre 2026

- **Couleur de fond des notes** : `getNoteColors()` (palette fixe de
  huit teintes claires : id stable, libellé fr/en, teinte),
  `getNoteColor(noeudId)` et `setNoteColor(noeudId, couleur)` (`null`
  revient au fond par défaut), sur l'élément et la façade ; sous-menu
  « Couleur de la note » au clic droit. Enregistrée dans le graphique
  (`vues.<vue>.noeuds.<noeud>.couleur`, l'id de la teinte) ; une note
  par défaut n'a pas de clé. Texte sombre lisible dans les deux thèmes.
  Une valeur inconnue est dessinée par défaut et gardée à
  l'enregistrement. Annulable, gardée par le copier-coller, donnée par
  l'événement `selection` (`couleur`). Exports SVG et PNG ; l'échange
  Open Group écrit la teinte dans le style de la note (`fillColor`).
  Refus : `NoteColorError` (exportée, avec un `code`).
- **Légende du modèle** : `getLegend()` / `setLegend(items)` (items
  ordonnés `{ id, libelle, couleur }`, couleur `#rrggbb`),
  `getElementLegend(cible)` / `setElementLegend(cible, ids)` (par clé,
  ou `{ viewElementId }` pour un élément générique),
  `countLegendMarks(id)`, `isLegendShown()` / `setLegendShown(affiche)`,
  événement `legend-change` (`{ items, affichee }`). Enregistrée dans le
  modèle (`legende`, après les cultures ; `generique.legende` pour un
  élément générique) ; le marquage vaut dans toutes les vues. Pastilles
  de couleur en haut à gauche des éléments marqués (infobulle,
  liseré, « +n » au-delà de 4) ; cartouche « Légende » par vue, montré
  ou non, déplaçable en édition, place gardée dans le graphique
  (`vues.<vue>.legende`). Retirer un item retire ses marquages ; un
  marquage orphelin est ignoré puis nettoyé à l'enregistrement.
  Annulable ; `changed` de portée `model` (items, marquages) ou
  `graphics` (cartouche). Pastilles et cartouche ne sont pas des
  éléments : ni sélection, ni lasso, ni copie, ni export d'échange ;
  ils sont dans les exports SVG et PNG. En lecture seule, tout est
  montré et `setLegendShown` ne fait qu'afficher. Libellés non
  traduits ; relations non marquées. **Sans légende, rien ne change** :
  mêmes octets à l'enregistrement. Refus : `LegendError` (exportée, avec
  un `code`) ; deux items de même id dans un fichier :
  `ModelValidationError` (`legende-item-en-double`).
- **`changed` porte la portée de chaque commande** : un changement de
  la légende émet `{ scope: 'model' }`, les autres commandes gardent
  `{ scope: 'graphics' }` ; une étape qui touche les deux émet les deux.

## 0.16.0 — 15 décembre 2026

- **Style des relations imposé par l'hôte** : `setRelationStyles(styles)`
  (remplace tout ; `{}` revient à la notation) et `getRelationStyles()`,
  sur l'élément et la façade (option `relationStyles`). La clé est le
  type de l'hôte de la relation (`documents[].data.type`, ou
  `generique.type` d'un lien dessiné seulement) ; le style
  (`RelationStyle`, exporté) porte `motif` (`plein`, `tirets`,
  `pointilles`), `couleur` et `epaisseur` (1 à 6 px). Un champ absent
  garde la notation. La pointe prend la couleur et garde sa forme ; sur
  un trait épais, elle grandit avec lui (deux fois à 4 px) et le trait
  s'arrête à l'intérieur, sans dépasser. Les tirets, de l'hôte comme de
  la notation, suivent l'épaisseur. La sélection et le survol épaississent le trait par rapport à
  l'épaisseur imposée ; une relation en erreur garde son style (le
  rouge reste sur le nom). Exports SVG et PNG compris.
- **Valeurs invalides ignorées champ par champ**, avec un avertissement
  dans la console, sans exception. **État d'affichage seulement** :
  jamais écrit par `save()` ni dans le fichier graphique, aucun
  événement, pas d'historique ; redessiné sur place, gardé d'un
  chargement à l'autre. **Sans style, rien ne change**, dessin et
  exports.

## 0.15.1 — 15 décembre 2026

- **Correctif : renommer une vue par double-clic sur son onglet.** Un
  vrai double-clic à la souris n'ouvrait jamais le champ : le premier
  clic redessinait toute la barre d'onglets, et le second tombait sur
  un nouvel élément. La barre n'est plus reconstruite quand seule la
  vue affichée change. Un double-clic sur l'onglet actif ouvre le
  champ (Entrée renomme, Échap annule) ; sur un autre onglet, il
  affiche la vue et ouvre le champ sur elle. Un simple clic sur
  l'onglet actif ne fait plus rien (le zoom et la position restent).
  En lecture seule, le double-clic n'ouvre pas de champ.

## 0.15.0 — 15 décembre 2026

- **Objets en erreur** : l'hôte signale des éléments ou des relations
  par leur clé, `setObjectsInError(cles)` (remplace la liste) et
  `getObjectsInError()`, sur l'élément et la façade (option
  `objectsInError`). Leur nom est dessiné en rouge : le nom dans le
  bloc d'un élément, l'étiquette du nom d'une relation (avec
  `x-etiquettes`, chaque étiquette `$.nom` ; les autres gardent leur
  couleur). Le bloc et le trait ne changent pas. Nouveau token
  `--ua-notation-erreur`, par défaut `--ua-erreur` (suit le thème
  sombre de l'hôte). Avec une culture, l'italique et le cercle « non
  traduit » restent, en rouge. Exports SVG et PNG compris.
- **État d'affichage seulement** : jamais écrit par `save()`, aucun
  événement, pas d'historique d'annulation ; redessiné sur place. Une
  clé inconnue est ignorée. **Sans objet en erreur, rien ne change**,
  dessin et exports.

## 0.14.0 — 15 décembre 2026

- **Attribut `no-untranslated-mark`** (propriété `noUntranslatedMark`)
  de `<urban-archimate>` : la marque « non traduit » sert à la personne
  qui traduit ; pour un diagramme montré à des lecteurs, l'attribut la
  retire (le nom d'origine, sans italique ni cercle). On le pose avant
  ou après `loadModel` ; le poser ou le retirer redessine sur place,
  sans rechargement ni événement. Indépendant de `read-only`. Côté
  façade : `setUntranslatedMark` / `getUntranslatedMark`. **Sans
  l'attribut, rien ne change** ; les exports restent sans marque.

## 0.13.0 — 15 décembre 2026

- **Cultures d'un modèle** : les éléments et les relations peuvent
  porter un libellé par langue. Trois clés facultatives du modèle,
  déclarées dans le schéma publié : `cultures` (codes BCP 47, dans
  l'ordre de l'hôte), `culture_affichee` et `libelles` (par culture,
  puis par clé d'objet). Les libellés vivent dans le modèle seulement :
  le `nom` des objets ne change jamais. `save()` les rend de façon
  déterministe et retire ceux d'un objet ou d'une culture retirés ;
  **sans ces clés, rien ne change**, à l'octet près.
- **Dessin dans la culture affichée** : la boîte d'un élément et
  l'étiquette d'une relation montrent le libellé traduit. Avec
  `x-etiquettes`, seules les étiquettes dont la valeur est le nom
  (`$.nom`) sont traduites. Sans libellé dans la culture : le nom
  d'origine en italique avec une petite marque « non traduit », de la
  couleur du texte (thèmes clair et sombre). Changer de culture
  redessine sur place, sans rechargement ni déplacement. Une
  `culture_affichee` hors de `cultures` retombe sur les noms d'origine
  avec l'avertissement `culture-affichee-inconnue`.
- **API pour l'hôte** : `getCultures` / `setCultures`,
  `getDisplayedCulture` / `setDisplayedCulture`, `setLabel`,
  `getLabels`, `countLabels`, l'événement `culture-change` (aussi au
  chargement) et l'erreur typée `CultureError`. En lecture seule,
  `setDisplayedCulture` reste permis et n'émet pas `changed`.
- **Recherche** : `search` trouve un objet par son nom d'origine comme
  par son libellé dans la culture affichée, et rend le texte affiché.
- **Exports dans la culture affichée, sans la marque** : SVG, PNG,
  Mermaid, PlantUML. L'export d'échange Open Group écrit un `name` par
  langue (la culture affichée d'abord, puis l'original, puis les
  autres cultures) ; sans cultures, il est identique.

## 0.12.0 — 12 décembre 2026

- **Nouveau délégué facultatif `addView`** : le « + » de la barre
  d'onglets laisse l'hôte demander la nouvelle vue dans **sa propre
  fenêtre** — un nom, et un point de vue choisi dans **sa** liste — au
  lieu du petit formulaire où le point de vue se tape en texte libre
  (un point de vue mal tapé n'était reconnu par aucun hôte). L'hôte
  rend `{ nom, pointDeVue? }` ou `null` ; le composant crée et ouvre la
  vue comme `addVue`. Réponse mal formée ou délégué en erreur : rien
  n'est créé, l'erreur est affichée. **Sans ce délégué, rien ne
  change** : le formulaire de la barre reste là. La démonstration
  montre la fenêtre de l'hôte avec sa liste de points de vue.

## 0.11.0 — 12 décembre 2026

- **Lasso : Maj + glisser**, sur le fond du dessin ou en partant
  d'un objet (qui ne bouge pas). Un cadre suit le pointeur ; au
  lâcher, les objets qu'il entoure **en entier** s'ajoutent à la
  sélection — un objet que le cadre coupe n'est pas pris. Entourer une
  étiquette de flèche sélectionne sa relation : on attrape d'un geste
  une tour de blocs avec ses flèches et leurs étiquettes. Glisser le
  fond sans Maj fait toujours défiler le dessin. Marche aussi en
  lecture seule.
- **Sous-menu « Aligner » dans le menu du clic droit** : « Aligner à
  gauche », « Centrer », « Aligner à droite », puis « Aligner en
  haut », « Aligner au milieu », « Aligner en bas », puis « Distribuer
  horizontalement », « Distribuer verticalement ». Il agit sur les
  blocs sélectionnés (éléments, notes, cadres), en une seule
  opération à annuler ; les flèches suivent, un bloc dessiné dans un
  autre y reste. Aligner demande 2 blocs, distribuer 3 : en dessous,
  l'entrée est grisée. L'hôte a les mêmes gestes par les nouvelles
  méthodes `align(type)` et `distribute(orientation)`.
- Le menu du clic droit sait maintenant afficher des sous-menus et des
  traits de séparation (souris et clavier : flèche droite pour ouvrir,
  flèche gauche pour revenir).

## 0.10.1 — 12 décembre 2026

- **Correctif : une vue collée perdait le côté et la place des bouts
  de ses flèches** (ticket a92c2cf0). Après Copier puis Coller, les
  flèches partaient et arrivaient vers le centre des blocs, et
  `save()` n'écrivait plus `ancre_*` ni `place_*`. Le presse-papiers
  garde maintenant le côté et la place de chaque bout : la vue collée
  est dessinée comme la vue copiée, décalée du déplacement du groupe,
  et reste la même après `save()` puis `loadModel()`. Un bout posé sur
  un élément déjà dans la vue garde aussi son côté et sa place. Ce
  qui a été copié avec une version plus ancienne se colle comme avant.
- **Correctif : glisser un groupe faussait la place enregistrée des
  étiquettes des flèches.** Après avoir glissé ensemble des blocs et
  leurs flèches (par exemple tout sélectionner, ou le groupe juste
  collé, qui reste sélectionné), les étiquettes étaient bien
  dessinées, mais `save()` les écrivait décalées de tout le
  déplacement : au rechargement, elles sautaient d'autant. La place
  d'une étiquette est maintenant lue une fois le changement fini ; une
  étiquette qu'on n'a ni déplacée ni élargie garde exactement ce qui a
  été chargé.

## 0.10.0 — 12 décembre 2026

- **Correctif : la place du bout d'une flèche le long d'un côté était
  perdue à l'enregistrement** (ticket b59e8c9e). On pouvait faire
  glisser le bout d'une flèche le long du côté d'un bloc, mais
  `save()` ne gardait que le côté reçu au chargement, et le
  chargement ne le relisait pas : après relecture, le bout revenait
  sur la ligne vers le centre du bloc.
- **Nouveaux champs du graphique : `place_source` et `place_cible`**
  (de 0 à 1 le long du côté `ancre_source` / `ancre_cible`). Ils sont
  écrits pour un bout placé à la main seulement, avec son côté tel que
  dessiné, dans chaque vue du modèle, et relus au chargement (en
  lecture seule aussi). Un graphique sans ces champs s'affiche comme
  avant, et le fichier ne change que pour les flèches dont on a
  déplacé un bout. Le schéma `hydrated-model.schema.json` les déclare
  (une place exige son côté).
- **`loadModel(modele, { vue })` ouvre directement la vue demandée**,
  sans passer par la première : un hôte qui recharge le modèle après
  l'avoir enregistré reste sur la vue en cours. Une vue inconnue ouvre
  la première, avec l'avertissement `vue-a-ouvrir-inconnue`.

## 0.9.1 — 11 décembre 2026

- **Correctif : une relation survolée ou sélectionnée ne suivait plus
  ses éléments.** Depuis la 0.9.0, après le survol ou la sélection
  d'une relation, déplacer un de ses éléments laissait le trait à son
  ancienne place (seul le halo suivait). Le halo est retiré : rien ne
  s'ajoute plus au dessin d'une connexion.
- **La relation sélectionnée passe en gras**, à la place du halo ;
  survolée, en demi-gras. Les pointes de flèche gardent leur taille
  (elles sont désormais dimensionnées en unités du dessin, rendu
  identique au repos). Ni le gras ni l'ordre de dessin ne passent dans
  les exports SVG et PNG.
- **Correctif : la zone de survol et de clic des flèches débordait
  dans les blocs.** Au chargement, elle allait du centre d'un bloc au
  centre de l'autre, alors que le trait s'arrête au bord : la souris
  dans un bloc, près de l'arrivée d'une flèche, survolait ou attrapait
  la flèche au lieu du bloc. Elle suit maintenant le trait recoupé.
  Défaut antérieur à la 0.9.0.
- **Correctif : glisser sur le dessin sélectionnait ses textes** comme
  du texte de page (surlignage bleu des libellés). Défaut antérieur à
  la 0.9.0.

## 0.9.0 — 10 décembre 2026

- **Éléments génériques (maquette).** Une boîte typée rattachée à
  **aucun objet** de l'hôte, pour dessiner une vue avant que les vrais
  objets existent, et des **liens dessinés seulement** (un type de
  relation et un libellé facultatif, sans relation derrière).
  - **Changement de contrat, rétrocompatible** (ajouts aux `oneOf` du
    JSON Schema) : un nœud peut porter
    `generique: { type, archimate, nom? }` à la place de `element`,
    `note` ou `cadre` ; une connexion peut porter `generique` à la
    place de `relationship`. Un modèle sans générique se lit et
    s'enregistre à l'identique. Les génériques n'existent que dans la
    vue : jamais dans `elements`, `relationships`, `documents` ni
    `nouvellesRelations`. Deux nouveaux refus à la lecture :
    `connexion-relation-generique` (une relation posée sur un élément
    générique) et `connexion-generique-extremite` (un lien dessiné qui
    touche une note ou un cadre).
  - **Boîte à outils** : un outil qui porte
    `generique: { type, archimate }` pose un élément générique de ce
    type, nommé d'après l'outil, sans appeler `drop`. Le nom se change
    par double-clic.
  - **Reconnaissable** : contour en pointillés et marque « maquette »,
    dans le dessin, les exports SVG et PNG et sous les thèmes
    `--ua-*`. Mermaid et PlantUML le marquent « maquette », l'échange
    Open Group lui donne la propriété `maquette` ; un lien dessiné
    s'exporte comme une relation de son type.
  - **Relier** un élément générique : nouveau délégué facultatif
    **`allowedGenericRelations(source, cible)`** (chaque extrémité :
    `{ type, archimate, cle? }`), puis le type et le libellé se
    choisissent dans la grille. Sans ce délégué, un générique ne se
    relie pas.
  - **Rattacher à un objet** depuis la grille : nouveau délégué
    facultatif **`attach(generique, contexte)`** — l'hôte fait choisir
    l'objet dans sa fenêtre et le rend comme une pose. L'objet prend
    la place du générique (même nœud, place et taille ; liens et
    enfants restent).
  - **Associer à une relation** un lien dessiné entre deux objets :
    la fenêtre de liaison habituelle (`connect` ou `allowedRelations`)
    s'ouvre, la relation remplace le lien avec son tracé.
  - Annuler / refaire couvre chaque geste (un seul pas chacun) ;
    copier-coller emporte les génériques et leurs liens.
  - API : `attachGeneric(nodeId)` et `associateLink(connectionId)` sur
    l'élément et la façade ; `generique: true` dans l'événement
    `selection` ; `generics` dans le compte rendu de collage. Types
    publics : `Generic`, `LinkEnd`.
- **Étiquettes des relations reconnaissables.** Cliquer une étiquette
  sélectionne sa relation, comme un clic sur la ligne (aussi avec
  Ctrl / Cmd, Maj, le lasso et à la fin d'un glisser) : la grille et
  l'événement `selection` donnent la relation. Toutes les étiquettes
  des relations sélectionnées prennent le contour de sélection
  (`--ua-accent`) et passent au premier plan, la ligne prend un halo ;
  le survol d'une relation en montre un aperçu plus discret. Glisser
  une étiquette la déplace toujours ; les étiquettes de la relation
  sélectionnée gardent leurs poignées de largeur. À la fin d'un
  glisser, sur une étiquette comme sur le trait (segment, point de
  cassure), la relation devient la sélection, comme un élément glissé
  (si elle était déjà sélectionnée, toute la sélection reste). Affichage seulement :
  rien d'enregistré, aucun `changed`, rien à annuler, jamais dans les
  exports SVG et PNG. Marche en lecture seule, où un élément
  sélectionné prend désormais le même contour qu'en édition.
- Une relation tracée (formulaire ou délégué `connect`) et ses
  étiquettes s'annulent désormais en un seul pas.
- Page de démonstration : groupe « Maquette — éléments génériques »
  (un outil par type), délégué `allowedGenericRelations` et fenêtre de
  choix d'objet pour « Rattacher à un objet ».

## 0.8.0 — 10 décembre 2026

- **Copier et coller d'une vue à l'autre : Ctrl + C / Ctrl + V (Cmd
  sur macOS) et les entrées « Copier » et « Coller » du menu du clic
  droit.** Coller pose **les mêmes objets** (mêmes clés), jamais des
  doublons : le composant ne crée toujours aucun objet de l'hôte.
  - Copier retient les éléments, notes et cadres sélectionnés avec ce
    qui est dessiné dedans, les relations sélectionnées et celles dont
    les deux extrémités sont copiées : la clé de chacun (les données
    sont relues au collage), sa taille, sa place et son imbrication.
    Ce qui est copié est gardé au niveau de la page : il survit à un
    changement de vue, à l'élément recréé par l'hôte et au chargement
    d'un autre modèle. Le presse-papiers du système n'est pas utilisé.
    Copier marche en lecture seule.
  - Coller pose dans la vue affichée, en une seule opération : une
    annulation retire tout, `changed` part une fois. Au clavier, sous
    le pointeur (sinon au centre de la partie visible) ; par le menu,
    au point du clic droit. Positions relatives, tailles, imbrications,
    coudes des relations et place de leurs étiquettes sont gardés. Un
    élément déjà dans la vue n'y est pas posé une seconde fois (les
    relations se branchent sur lui) ; une relation sans ses deux
    extrémités dans la vue est laissée de côté ; notes et cadres sont
    collés comme de nouveaux. Les relations collées ne vont jamais
    dans `nouvellesRelations`.
  - Le composant dit ce qu'il a fait dans un message en bas à gauche
    du dessin (objets collés, déjà dans la vue, refusés, laissés de
    côté, chacun nommé avec sa raison).
  - Les raccourcis (Ctrl + A, Ctrl + C, Ctrl + V) répondent dès que le
    focus est dans le composant, plus seulement sur le dessin : sur un
    onglet, un bouton de la boîte à outils ou du zoom. Un clic sur le
    nom d'un onglet de vue donne le focus au dessin (il le laissait
    nulle part) : Ctrl + V juste après un changement de vue colle, et
    Ctrl + Z annule ce collage. Avec du texte sélectionné, Ctrl + C
    copie ce texte.
- **Nouveau délégué facultatif `paste(keys, context)`** : appelé une
  fois par collage, avec les clés à poser et la vue cible (comme
  `toolbox`), il rend `{ objects, schemas?, rules?, refused? }` — les
  objets acceptés avec leurs données actuelles et les refus avec leur
  raison (point de vue, objet supprimé…). **Sans ce délégué, le
  collage ne pose que les objets déjà chargés dans le modèle, sans
  contrôle de point de vue** : un hôte existant continue de marcher.
- **`copy()`, `paste(position?)` et `canPaste()`**, sur l'élément et
  la façade, et les événements **`copy`** (`{ count }`) et **`paste`**
  (le compte rendu `PasteReport`).
- Types publics : `PasteResult`, `PasteRefusal`, `PasteReport`,
  `PasteIssue`, `CopyEvent`. Les nouveaux champs sont en anglais,
  comme `count`.
- Page de démonstration : boutons « Copier » et « Coller », une vue
  « Brouillon » vide où coller, et un délégué `paste` qui refuse le
  serveur dans la vue métier.
- **Correction : déplacer une sélection qui contient une relation.**
  Glisser plusieurs éléments reliés (après Ctrl + A, un lasso ou un
  collage) ne déplaçait rien : l'identifiant de la flèche des
  relations contenait leur couleur (`#4f626e`), et diagram-js, qui la
  recherche par un sélecteur CSS pour dessiner l'aperçu, échouait.
  L'identifiant ne garde plus que des lettres, des chiffres, `-` et
  `_`.

## 0.7.0 — 10 décembre 2026

- **Tout sélectionner : Ctrl + A (Cmd + A sur macOS).** Quand le
  dessin a le focus, sélectionne tous les objets de la vue affichée —
  éléments, relations, notes et cadres ; rien des autres vues. Les
  étiquettes des relations ne sont plus sélectionnées à part. Dans un
  champ de texte, Ctrl + A garde son effet sur le texte. Marche
  désormais aussi en lecture seule.
- **Menu du clic droit.** Un clic droit sur le dessin ouvre le menu du
  composant à la place de celui du navigateur, à l'endroit du clic et
  toujours entièrement visible. Il propose « Tout sélectionner », avec
  son raccourci. Clic droit sur un objet hors de la sélection : il
  devient la sélection ; sur un objet sélectionné, la sélection reste.
  Sur macOS, Ctrl + clic ouvre le menu et Cmd + clic ajoute toujours à
  la sélection. Le menu se ferme par Échap, un clic ailleurs, le choix
  d'une entrée ou un changement de vue. Il est prêt à recevoir d'autres
  entrées (copier, coller).
- **`selectAll()`**, sur l'élément et la façade : le même geste pour
  un hôte qui le propose ailleurs. Rend le nombre d'objets
  sélectionnés (`0`, sans événement, sur une vue vide).
- **Rupture : le champ `nombre` de l'événement `selection` devient
  `count`** (même valeur, `elements.length`). Remplacer
  `event.detail.nombre` par `event.detail.count`.
- Page de démonstration : bouton « Tout sélectionner » et nombre
  d'objets sélectionnés.

## 0.6.0 — 6 décembre 2026

- **Délégué `search` : l'hôte reprend la recherche.** Le composant ne
  cherche que sur le libellé ; avec ce délégué, l'hôte peut filtrer
  sur ce qu'il est seul à connaître, par exemple les propriétés des
  objets reliés. `search(texte)` l'appelle une fois, avec le texte et
  tous les objets placés, chacun sous la forme
  `{ cle, libelle, trouve, objet }` : `trouve` est le verdict de la
  recherche par libellé, `objet` une copie des données vivantes (une
  relation porte `source` et `cible`). Les trouvés viennent d'abord,
  dans l'ordre par défaut, puis les autres. Le délégué rend la liste
  des clés à garder, dans l'ordre voulu ; les clés non placées et les
  doublons sont ignorés, une réponse qui n'est pas un tableau de clés
  fait rejeter la recherche. Sans délégué, rien ne change. Type
  `SearchCandidate` exporté par le paquet. Même contrat que les autres
  composants urban-*.
- **Rupture : `search(texte)` rend désormais une promesse**
  (`Promise<ObjectMatch[]>`), avec ou sans délégué, car un délégué
  peut avoir à chercher des données. Remplacer `editeur.search(t)` par
  `await editeur.search(t)`. Un texte qui n'est pas une chaîne fait
  rejeter la promesse au lieu de lever l'erreur.

## 0.5.0 — 6 décembre 2026

- **`search(texte)` et `select(cle)`**, sur l'élément et la façade :
  de quoi brancher une boîte de recherche de l'hôte, sans rien changer
  au diagramme. `search` cherche parmi les objets placés dans les vues
  (éléments et relations) ceux dont le libellé — le nom dessiné, ou la
  clé d'un objet sans nom — contient le texte, sans tenir compte de la
  casse ni des accents ; il rend `[{ cle, libelle }]`, d'abord les
  libellés qui commencent par le texte, puis l'ordre alphabétique.
  `select` sélectionne toutes les places de l'objet dans la vue
  affichée, ouvre au besoin la première vue qui le place, amène la
  sélection dans l'écran sans changer le zoom et émet `selection`
  comme un clic ; il rend `false` quand aucune vue ne place l'objet.
  Type `ObjectMatch` exporté par le paquet.
- **`fit()` : centrer le diagramme à un zoom lisible**, sur l'élément
  et la façade. Le dessin de la vue affichée est centré sur l'écran,
  au plus grand zoom auquel il tient en entier avec une marge, borné
  entre 60 % (en dessous, les libellés ne se lisent plus : un grand
  diagramme déborde alors autour de son centre) et 100 % (un petit
  diagramme garde sa taille naturelle). Options `padding`, `minZoom`,
  `maxZoom`. Le cadrage vient de la géométrie du modèle ; sur un
  composant masqué, il s'applique dès qu'il est montré. Le bouton ⤢
  de la barre de zoom fait désormais ce cadrage (il calait un petit
  diagramme en haut à gauche et rendait un grand illisible).

La version 0.4.0 n'a pas été publiée : `fit()`, prévu pour elle, est
livré avec la 0.5.0.

## 0.3.0 — 5 décembre 2026

- **Exports faits par le composant (standard urban-*).** Deux
  méthodes sur l'élément et sur la façade : `getExportCapabilities()`
  dit ce que le composant sait exporter, `exportDiagram(requete)`
  produit le fichier. Cinq formats : `svg` et `png` d'une vue,
  `mermaid` (flowchart, versions 11 et 10) et `plantuml` (bibliothèque
  ArchiMate) d'une vue, `archimate-exchange` du modèle. L'export marche
  sur un composant visible, masqué, hors écran ou jamais mis dans la
  page, pour n'importe quelle vue, depuis l'état vivant du dessin, sans
  changer la vue affichée et sans aucun événement ; deux appels
  identiques rendent les mêmes octets. Erreurs `ExportError` avec un
  code ; types `Export*` exportés par le paquet ; le paquet Python
  publie `static/export-capabilities.json`. La page de démonstration a
  un bouton par format.
- **Correctif : `saveSVG()` rendait un SVG vide** (0 × 0) : il lisait
  le calque `base` de diagram-js, vide depuis que chaque vue a son
  propre calque. Il rend désormais le format `svg` de la vue affichée :
  SVG autonome, cadré sur le dessin, sans artefact d'interaction,
  identifiants XML valides.
- **Élément jamais attaché** : `loadModel` marche hors de la page (le
  modèle est vérifié et gardé, dessiné à l'attachement). Correctif au
  passage : un élément retiré puis remis dans la page recrée son
  éditeur avec le dernier modèle chargé.
- **Notices de licence livrées avec le code.** Les versions 0.1.0 à
  0.2.4 ont été publiées sans aucune notice : la wheel ne contenait ni
  `LICENSE`, ni `NOTICE`, et `urban-archimate.js`, qui embarque le
  code de 25 projets tiers (MIT, ISC, BSD-3-Clause, Apache-2.0), n'en
  gardait aucune trace. Désormais :
  - `THIRD-PARTY-LICENSES.txt` (texte complet de chaque licence et de
    chaque NOTICE) est généré à chaque construction à partir de ce qui
    est réellement embarqué, et la CI vérifie qu'il est à jour ;
  - `urban-archimate.js` commence par une bannière de licence qui
    renvoie à ce fichier ;
  - la wheel déclare `LICENSE`, `NOTICE` et `THIRD-PARTY-LICENSES.txt`
    (métadonnées `License-File`) et `mount()` les sert à côté du JS ;
  - le site de démonstration publie ces notices et la licence des
    polices IBM Plex, avec un lien en pied de page.
- **Documentation en anglais et en français** : `README.md` (anglais)
  et `README.fr.md`, contrat du composant en anglais
  (`docs/contract.md`) à côté de la version française
  (`docs/contrat.md`), et synthèse des licences du composant et de
  tout ce qu'il utilise (`docs/licenses.md`, `docs/licences.md`). Le
  contrat décrit maintenant l'élément `<urban-archimate>` (attributs,
  méthodes, événements) et le délégué `connect`.

## 0.2.4 — 1er décembre 2026

- **Étiquettes des liens : empilement par la hauteur réelle.** Les
  étiquettes se posent par leurs bords, à partir de leur hauteur
  mesurée (lignes et fond compris) : la première au-dessus du trait
  par son bord bas, les suivantes bord à bord dessous — une
  étiquette sur plusieurs lignes ne chevauche plus ni le trait ni
  ses voisines. `marge_haute` et `marge_basse` deviennent l'écart en
  pixels **entre bords** (entre le trait et la première, entre deux
  voisines), en plus d'un petit écart de base de 3 px. Une étiquette
  vide ne compte que ses marges ; une étiquette déplacée à la main
  garde sa position enregistrée.
- **Étiquettes des liens : largeur réglable.** Nouvelle clé
  facultative `largeur` (pixels, ramenée dans 40..600) dans chaque
  entrée de `x-etiquettes` : le texte s'habille à cette largeur au
  lieu de 90 px, et l'étiquette fait cette largeur. Une étiquette
  sélectionnée se redimensionne aussi **à la souris** ; cette
  largeur l'emporte sur celle du type, s'enregistre avec la position
  (nouveau champ `largeur` dans `libelle` / `libelles.<rang>` du
  graphique) et disparaît au retour à la largeur par défaut.
- **Sélection multiple : Ctrl + clic** (Cmd + clic sur macOS)
  ajoute un élément à la sélection ou l'en retire, comme Maj +
  clic. Maj + clic, le lasso et Ctrl + glisser sont inchangés.

## 0.2.3 — 1er décembre 2026

- **Correctif important** : glisser un objet à la souris le déplace à
  nouveau (régression de la 0.2.2 : la règle de déplacement refusait
  la vue comme cible, le geste ne faisait plus rien). Glisser une
  sélection de plusieurs objets (Maj+clic) les déplace tous — ce
  geste n'avait jamais marché. Le correctif des nœuds en double de la
  0.2.2 reste acquis.
- Annuler un déplacement de nœud rend un graphique exact : la
  géométrie des étiquettes de connexion n'est plus réécrite par
  rapport à un milieu de ligne pas encore rétabli.
- **Étiquettes des relations : fond et marges, par étiquette.**
  Chaque entrée de `x-etiquettes` accepte trois clés facultatives de
  plus : `fond` (couleur CSS) dessine un rectangle derrière le texte,
  ajusté au texte avec un petit retrait fixe — le rectangle fait
  partie de l'étiquette, cliquer ou glisser dessus revient à cliquer
  ou glisser l'étiquette ; `marge_haute` et `marge_basse` (pixels,
  entiers ≥ 0) espacent les étiquettes dans l'empilement par défaut
  (la première est au-dessus du trait : sa `marge_basse` l'éloigne
  vers le haut ; les suivantes descendent de leur `marge_haute` plus
  la `marge_basse` de la voisine du dessus, marges des entrées non
  dessinées comprises). Sans ces clés, les positions restent celles
  de la 0.2.1 ; une étiquette déplacée à la souris garde sa position
  enregistrée ; une valeur illisible compte comme absente sans
  refuser le modèle.

## 0.2.2 — 1er décembre 2026

- **Correctif important** : déplacer un objet seul à la souris ne met
  plus son nœud deux fois dans la vue (`save()` rendait deux nœuds de
  même identifiant, que l'hôte refusait). La règle de déplacement ne
  traite plus le dépôt sur le fond de la vue comme une attache, les
  ajouts à l'arbre sémantique sont gardés contre les doublons, et le
  filet hérité qui re-supprimait pendant un annuler les connexions
  entre un nœud et son hôte — bloquant la pile d'annulation — est
  retiré.
- Le JSON Schema publié (`hydrated-model.schema.json`) déclare
  `libelles` (positions des étiquettes de rang ≥ 1) et
  `x-etiquettes` : un hôte qui valide le graphique n'en refuse plus
  un que le composant a produit.
- **Boîte à outils en accordéon** (attribut `toolbox-accordeon`,
  option `toolboxAccordeon`) : tous les groupes repliés au chargement
  et au plus un ouvert à la fois ; le groupe ouvert survit aux
  rafraîchissements tant qu'il existe. Sans le réglage, comportement
  inchangé.

## 0.2.1 — 1er décembre 2026

- **Étiquettes sur les relations** : une connexion dont la relation a
  un nom l'affiche au milieu de la ligne. Le schéma d'un type de
  relation peut porter `x-etiquettes` : une liste d'étiquettes
  (valeur = chemin dans l'objet ou littéral, couleur CSS facultative)
  qui remplace l'étiquette par défaut. Les étiquettes se déplacent à
  la souris, suivent la ligne, s'enregistrent dans le graphique
  (`libelle`, `libelles`) — rien n'est écrit tant qu'elles ne sont
  pas déplacées —, se recalculent par `updateObject` et s'affichent
  en lecture seule. Le site de démonstration configure l'accès
  (nom + sorte d'accès en couleur).

## 0.2.0 — 30 novembre 2026

Le contrat s'enrichit, sans rupture : un hôte écrit pour la 0.1.x
fonctionne tel quel.

- **Délégué `connect`** (optionnel) : le geste de liaison part
  entièrement chez l'hôte, qui rend les relations à poser —
  existantes ou nouvelles, même dans le sens inverse du geste — sans
  aucun panneau interne ; `null` annule ; pas de doublon entre deux
  nœuds ; une relation sans `chemin` ressort dans
  `nouvellesRelations`.
- **`updateObject(objet)`** (façade et élément) : l'hôte transmet un
  objet modifié, le dessin suit aussitôt dans toutes les vues, tel
  que les règles le calculent, sans rechargement, sans événement
  `changed`, `save()` inchangé ; refus nommant la clé (clé inconnue,
  type figé, extrémités figées, objet invalide).
- **Événement `selection` étendu** : la liste complète des éléments
  sélectionnés (`elements`) et leur nombre (`nombre`) ; les champs
  `cle`, `viewElementId`, `kind` gardent leur sens (premier élément).
- **Boîte à outils tenue à jour** : le contexte du délégué `toolbox`
  porte les clés retenues (`elements`) et posées dans la vue
  (`elementsVue`) ; la boîte est redemandée quand cet ensemble change
  (anti-rebond 300 ms) ; `refreshToolbox()` force l'appel.
- **Groupes d'outils repliables** : chevron, nombre d'outils,
  `aria-expanded`, état conservé par groupe ; le filtre texte montre
  les correspondances même dans un groupe replié.
- Le nom des éléments est désormais **en haut du bloc, centré**
  (réglage d'Archi) : le libellé d'un conteneur reste lisible
  au-dessus de ses enfants ; notes, cadres et jonctions inchangés.
- Plus d'anneau de focus autour de la surface après un clic ; au
  clavier, l'anneau aux couleurs du thème (`--ua-focus`) reste.

## 0.1.3 — 26 novembre 2026

- Les panneaux latéraux se masquent entièrement : boîte à outils à
  gauche, panneau des propriétés à droite ; une icône flottante de
  chaque côté du dessin les ramène.
- L'hôte peut brancher sa propre grille de propriétés : l'attribut
  `no-properties` du composant (option `propertyPanel: false` de
  l'éditeur) coupe le panneau intégré, la sélection restant publiée
  par l'événement `selection` ; le panneau ne revient que le temps de
  saisir une nouvelle relation.
- Barre de zoom en bas à droite du dessin : moins, pourcentage
  cliquable (retour à 100 %), plus, ajustement à la fenêtre ;
  disponible aussi en lecture seule.
- Les deux panneaux latéraux se redimensionnent par une poignée sur
  leur bord intérieur ; la largeur choisie survit au masquage.

## 0.1.2 — 26 novembre 2026

- Jonction : le composant accepte le type `Junction` de l'hôte avec
  son attribut `proprietes.jonction` (`And` / `Or`, absente = `And`),
  résolu en jonction « et » / « ou » au rendu, à la pose et à
  l'export Open Group (`AndJunction` / `OrJunction`, valide XSD 3.1) ;
  clé de règle `junctionType` ; contrat documenté et exemple
  `tous-elements` sous cette forme.
- Un objet dont le type est déjà un type ArchiMate ne déclenche plus
  l'avertissement « schéma non fourni ».
- Site de démonstration : la vue « Parcours de commande » passe par une
  jonction « ou » (livraison ou retrait en boutique), et la boîte à
  outils gagne un groupe « Jonctions » (une « et », une « ou ») à poser
  et relier soi-même.
- Les connexions importées s'ancrent au bord des formes, plus à leur
  centre : les flèches ne traversent plus les blocs ni leurs libellés.
- Boîte à outils : glisser-déposer un outil sur le dessin le pose à
  l'endroit du dépôt ; le clic puis clic reste disponible, avec un
  message d'aide à l'armement et Échap pour annuler.

## 0.1.1 — 26 novembre 2026

- Notation dans le ton « Cartographe » : blocs blancs, bande de
  couleur de couche (qui épouse les arrondis des éléments de
  comportement), palette par tokens ; icônes de la boîte à outils du
  site alignées sur ces tokens.
- Outillage de test en conteneur (Dockerfile, docker-compose,
  dev-deploy.sh, E2E browserless).

## 0.1.0 — 26 novembre 2026

Première version.

- Reprise d'archimate-js (MIT, Vincent Boulet) sur diagram-js 15,
  avec construction Vite, ESLint, tests navigateur et CI.
- Contrat « modèle YAML hydraté » : types TypeScript, JSON Schema,
  validation nommant l'élément en cause, enregistrement (modèle sans
  data, graphique, nouvelles relations), lecture seule, événements.
- Moteur de règles (bloc du type de l'hôte → x-archimate → defaut) et
  export au format d'échange Open Group, valide contre le XSD 3.1.
- Notation ArchiMate 3.2 complète : tous les éléments de toutes les
  couches, jonctions And/Or, toutes les relations, notes, cadres,
  imbrication, positions relatives.
- Boîte à outils fournie par l'hôte (délégué de pose), grille de
  propriétés pilotée par le schéma du type, liaison via le délégué
  des relations permises, annuler/refaire exacts, gestion des vues.
- Élément personnalisé `<urban-archimate>` (shadow DOM, thème par
  variables CSS) et paquet Python `urban-archimate` avec
  `mount(app, chemin)` pour FastAPI / Starlette.
