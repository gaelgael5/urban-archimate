# Contrat du composant urban-archimate

> English version: [contract.md](./contract.md)

Le composant fournit le diagramme et la transformation du document
YAML. **Il ne touche jamais au disque** : l'hôte (Ossie-studio ou la
page de démonstration) lit et écrit les fichiers et reste **la seule
source** des objets, des types, des règles de traduction et des règles
de relation. Le composant ne connaît pas Ossie-studio : il ne connaît
qu'un document et des délégués, et n'embarque aucun catalogue.

Les structures YAML et leurs clés françaises sont définies à
l'identique côté Ossie-studio (ticket « Format du modèle, du fichier de
règles et du fichier graphique » de l'epic « Cartographie — modèles et
vues »). Les noms d'API (méthodes, événements, délégués) sont communs
avec `urban-bpmn`.

Les types TypeScript font foi : [`src/contract/types.ts`](../src/contract/types.ts),
publiés avec le paquet. Le JSON Schema du modèle hydraté :
[`schema/hydrated-model.schema.json`](../schema/hydrated-model.schema.json).

## Entrée — le modèle hydraté

L'hôte passe le document du modèle dont chaque référence est complétée
par son contenu (`data`) :

```yaml
id: MOD-BOUTIQUE-APPLICATIF
nom: Boutique — vue applicative
regles:    { chemin: cartographie/regles/standard.rules.yaml, data: { … } }
graphique: { chemin: …/boutique-applicatif.graphique.yaml,   data: { … } }
types:                        # schémas des types d'objets présents
  - { chemin: cartographie/types/application.schema.yaml, data: { title: Application, x-archimate: ApplicationComponent, … } }
documents:                    # un document = un objet
  - { chemin: cartographie/objets/application/app-boutique.yaml, data: { cle: APP-BOUTIQUE, type: application, nom: …, … } }
elements: [ APP-BOUTIQUE, OBJ-COMMANDE ]        # clés retenues
relationships: [ REL-BOUTIQUE-ECRIT-COMMANDE ]
vues:
  - id: VUE-COOPERATION
    noeuds: [ … ]             # nœuds (id propre, clé de l'objet), imbrication, notes, cadres, génériques
    connexions: [ … ]         # relations posées, liens dessinés seulement
```

- Le **type** d'un objet est un type de l'hôte ; son schéma (`types`)
  donne le type ArchiMate (`x-archimate`) et les propriétés ajoutées.
- Le fichier de **règles** dit comment un objet devient un élément
  ArchiMate (voir « Appliquer les règles ») ; la règle `defaut` est
  fournie par l'hôte comme les autres blocs.
- Le **graphique** ne contient que le dessin : positions absolues ou
  relatives à un autre nœud (`relatif`/`dx`/`dy`), tailles (`l`/`h`),
  ancres, coudes (`points`), position des textes (`libelle`), fond
  d'une note (`couleur`, voir « Couleur des notes »), place du
  cartouche de la légende (`legende`, voir « Légende du modèle »).
- **Bouts de flèche placés à la main.** Quand on fait glisser le bout
  d'une flèche le long du côté d'un bloc (ou qu'on déplace son premier
  ou son dernier segment), le graphique de la connexion garde le côté
  touché (`ancre_source` / `ancre_cible` : `gauche`, `droite`, `haut`,
  `bas`) et la place le long de ce côté (`place_source` /
  `place_cible`, de 0 à 1 : de gauche à droite en haut et en bas, de
  haut en bas à gauche et à droite). Au chargement, le bout est dessiné
  à cette place. Une place exige son côté. Un bout jamais placé
  n'enregistre pas de place : il suit la ligne vers le centre du bloc,
  et un côté seul (`ancre_*` sans `place_*`) ne le déplace pas ;
  `save()` le rend tel qu'il a été reçu. Le fichier ne change donc que
  pour les flèches dont on a déplacé un bout.
- Les **relations sont des objets** : mêmes documents, avec `source`
  et `cible` en plus.
- L'exemple complet du dépôt :
  [`examples/boutique/modele-hydrate.yaml`](../examples/boutique/modele-hydrate.yaml).

Un modèle invalide est **refusé** avec une `ModelValidationError` dont
chaque entrée nomme l'élément en cause. Contrôles à la lecture :

1. une clé de `elements` ou `relationships` absente des `documents` ;
2. une relation retenue dont la source ou la cible n'est pas retenue ;
3. un nœud ou une connexion qui désigne une clé non retenue, ou un
   nœud inconnu ;
4. un document dont aucun objet n'est retenu ;
5. une entrée du graphique sans nœud ou connexion correspondant
   (**ignorée et signalée** en avertissement, sans refus) ;
6. une relation posée sur un élément générique
   (`connexion-relation-generique`), ou un lien dessiné seulement qui
   touche une note ou un cadre (`connexion-generique-extremite`) — voir
   « Éléments génériques (maquette) » ;
7. deux items de la légende avec le même id
   (`legende-item-en-double`) — voir « Légende du modèle ».

## Délégués (fonctions fournies par l'hôte)

```ts
interface Delegates {
  toolbox?(context: { pointDeVue?, vueId?, elements?, elementsVue? }): ToolGroup[] | Promise<ToolGroup[]>;
  drop?(cle: string): DropResult | Promise<DropResult>;
  allowedRelations?(cleSource, cleCible): AllowedRelationType[] | Promise<AllowedRelationType[]>;
  connect?(cleSource, cleCible): ConnectResult | null | Promise<ConnectResult | null>;
  search?(texte: string, candidats: SearchCandidate[]): ObjectKey[] | Promise<ObjectKey[]>;
  paste?(keys: ObjectKey[], context: { pointDeVue?, vueId?, elements?, elementsVue? }): PasteResult | Promise<PasteResult>;
  allowedGenericRelations?(source: LinkEnd, cible: LinkEnd): AllowedRelationType[] | Promise<AllowedRelationType[]>;
  attach?(generique: Generic, context: { pointDeVue?, vueId?, elements?, elementsVue? }): DropResult | null | Promise<DropResult | null>;
  addView?(context: { vues: { id, nom?, point_de_vue? }[] }): NewView | null | Promise<NewView | null>;
}
```

- **`toolbox`** : le contenu de la boîte à outils pour la vue courante
  (groupes ; pour chaque outil : `libelle`, `icone` — URL ou SVG en
  ligne —, `cle`). Appelé à chaque changement de vue, avec le point de
  vue : c'est l'hôte qui filtre.
- **`drop`** : appelé **une fois**, avec la clé, quand un outil est
  posé. L'hôte rend l'objet (`chemin` + `data`), le schéma de son type
  s'il n'est pas déjà connu, et le bloc de règles de ce type.
- **`allowedRelations`** : appelé **une fois**, avec les deux clés,
  avant de relier deux nœuds. L'hôte rend les types de relation
  autorisés (chacun avec son type ArchiMate et le schéma qui pilote la
  grille de propriétés). S'il n'en rend aucun, la liaison est refusée
  avec un message nommant les deux objets.
- **`connect`** (facultatif) : prend tout le geste de liaison en
  charge à la place d'`allowedRelations` — des relations, ou un lien
  dessiné seulement (`generique`) ; voir « Création de relation
  déléguée à l'hôte » plus bas.
- **`search`** (facultatif) : reprend le résultat de `search(texte)`,
  pour filtrer sur ce que le composant ne connaît pas (les propriétés
  des objets, celles des objets reliés) ; voir « Recherche déléguée à
  l'hôte » plus bas.
- **`paste`** (facultatif) : décide de ce qu'un collage pose dans la
  vue cible (point de vue, objets supprimés) et en rend les données
  actuelles ; voir « Collage contrôlé par l'hôte » plus bas.
- **`allowedGenericRelations`** et **`attach`** (facultatifs) : les
  relations permises d'un lien tracé avec un élément générique, et le
  choix de l'objet qui remplace un élément générique ; voir « Éléments
  génériques (maquette) » plus bas.
- **`addView`** (facultatif) : le « + » de la barre d'onglets. L'hôte
  demande la nouvelle vue dans **sa propre fenêtre** (un nom, et un
  point de vue choisi dans **sa** liste) et rend `{ nom, pointDeVue? }`,
  ou `null` pour abandonner. Le composant crée et ouvre la vue comme
  `addVue(nom, pointDeVue)`. Une réponse mal formée (nom vide, point de
  vue qui n'est pas un texte) ou un délégué en erreur : rien n'est
  créé, l'erreur est affichée dans la boîte à outils. Un second clic
  pendant que la fenêtre de l'hôte est ouverte ne la redemande pas. En
  lecture seule, le délégué n'est jamais appelé.

Le composant n'invente jamais ce qu'un délégué aurait dû répondre : un
délégué absent désactive l'interaction correspondante. Les délégués
facultatifs `connect`, `search`, `paste` et `addView` font exception :
sans eux, le composant garde son comportement propre (voir chacun ;
sans `addView`, « + » ouvre le petit formulaire de la barre, nom et
point de vue en texte libre).

## L'élément `<urban-archimate>`

L'élément personnalisé porte le même contrat que la façade
`UrbanArchimateEditor`. Ses styles sont isolés (shadow DOM).

| Attribut | Propriété | Effet |
|---|---|---|
| `read-only` | `readOnly` | lecture seule : aucune modification, aucun événement de modification |
| `no-properties` | `noProperties` | masque la grille de propriétés intégrée (l'hôte branche la sienne) |
| `toolbox-accordeon` | `toolboxAccordeon` | boîte à outils en accordéon (voir plus bas) |
| `no-untranslated-mark` | `noUntranslatedMark` | dessine sans la marque « non traduit » (voir « Cultures d'un modèle ») |

| Méthode | Rôle |
|---|---|
| `delegates` (propriété) | les fonctions fournies par l'hôte |
| `loadModel(modele, options?)` | charge un modèle hydraté (objet ou texte YAML) et ouvre la vue `options.vue` (absente ou inconnue : la première, une vue inconnue est signalée par l'avertissement `vue-a-ouvrir-inconnue`) ; rend les avertissements |
| `save()` | rend `{ modele, graphique, nouvellesRelations }` |
| `updateObject(objet)` | met à jour un objet déjà chargé, sans rechargement |
| `refreshToolbox()` | redemande la boîte à outils immédiatement |
| `exportExchange()` | rend l'export Open Group (XSD 3.1) en XML |
| `getExportCapabilities()` | les formats d'export du composant (voir « Exports ») |
| `exportDiagram(requete)` | produit un export (voir « Exports ») |
| `setCurrentVue(vueId)` | affiche une autre vue du modèle |
| `fit(options?)` | centre le diagramme à un zoom lisible (voir ci-dessous) |
| `search(texte)` | cherche les objets du diagramme par leur nom, ou comme le décide le délégué `search` ; rend une promesse de `[{ cle, libelle }]` (voir ci-dessous) |
| `select(cle)` | sélectionne un objet sur le diagramme ; rend une promesse de booléen (voir ci-dessous) |
| `selectAll()` | sélectionne tous les objets de la vue affichée, comme Ctrl + A ; rend leur nombre (voir ci-dessous) |
| `align(type)` | aligne les blocs sélectionnés : `'left'`, `'center'`, `'right'`, `'top'`, `'middle'` ou `'bottom'`, comme le sous-menu « Aligner » ; rend le nombre de blocs déplacés (voir ci-dessous) |
| `distribute(orientation)` | répartit les blocs sélectionnés à écarts égaux, `'horizontal'` ou `'vertical'` ; rend le nombre de blocs déplacés (voir ci-dessous) |
| `copy()` | retient la sélection pour un collage, comme Ctrl + C ; rend le nombre d'objets copiés (voir ci-dessous) |
| `paste(position?)` | colle ce qui est copié dans la vue affichée, comme Ctrl + V ; rend une promesse du compte rendu (voir ci-dessous) |
| `canPaste()` | dit si `paste()` collerait (pour griser un bouton de l'hôte) |
| `attachGeneric(nodeId)` | « Rattacher à un objet » sur un élément générique ; rend une promesse de booléen (voir « Éléments génériques ») |
| `associateLink(connectionId)` | « Associer à une relation » sur un lien dessiné seulement (voir « Éléments génériques ») |
| `getCultures()`, `setCultures(cultures)`, `getDisplayedCulture()`, `setDisplayedCulture(culture)`, `setLabel(culture, cle, texte)`, `getLabels(cle)`, `countLabels(culture)` | les cultures du modèle et les libellés par culture (voir « Cultures d'un modèle ») |
| `setObjectsInError(cles)`, `getObjectsInError()` | les objets que l'hôte signale en erreur, dont le nom est dessiné en rouge (voir « Objets en erreur ») |
| `setRelationStyles(styles)`, `getRelationStyles()` | le trait des relations imposé par l'hôte, par type de relation : motif, couleur, épaisseur (voir « Style des relations ») |
| `getNoteColors()`, `getNoteColor(noeudId)`, `setNoteColor(noeudId, couleur)` | la couleur de fond d'une note, dans une palette fixe (voir « Couleur des notes ») |
| `getLegend()`, `setLegend(items)`, `countLegendMarks(id)`, `getElementLegend(cible)`, `setElementLegend(cible, ids)`, `isLegendShown()`, `setLegendShown(affiche)` | la légende du modèle : ses items, les éléments qu'ils marquent, son cartouche par vue (voir « Légende du modèle ») |
| `editor` (propriété) | la façade `UrbanArchimateEditor` sous-jacente |

**Cadrer : `fit(options?)`.** Centre le dessin de la vue affichée sur
l'écran et règle le zoom pour qu'on puisse le lire : le plus grand
zoom auquel tout le dessin tient avec une marge, borné entre
`minZoom` et `maxZoom`. Un petit diagramme garde sa taille naturelle
(il n'est pas agrandi) ; un grand reste lisible et déborde autour de
son centre. Le cadrage se calcule depuis la géométrie du modèle, pas
depuis le dessin affiché. Options : `padding` (marge en pixels
d'écran, défaut 40), `minZoom` (défaut 0,6 : en dessous, les
libellés ne se lisent plus), `maxZoom` (défaut 1). La méthode rend le
zoom appliqué, ou `null` quand rien n'est cadré : aucun modèle, élément
hors de la page, ou composant sans taille (masqué) — le cadrage
s'applique alors dès qu'il est montré. Aucun événement de
modification. Le bouton ⤢ de la barre de zoom fait le même cadrage.
Des valeurs incohérentes (`padding` < 0, `minZoom` > `maxZoom`) lèvent
une erreur.

**Chercher : `search(texte)`.** Cherche parmi les objets placés dans
les vues du modèle — éléments et relations ; ni les notes, ni les
cadres, ni les objets retenus mais placés nulle part. Un objet est
trouvé quand son **libellé** contient le texte, sans tenir compte de
la casse, des accents ni des espaces répétés. Le libellé est le nom
que le diagramme dessine (après les règles de traduction), ou la clé
d'un objet sans nom. La méthode rend une promesse d'un tableau
`{ cle, libelle }`, un par objet même s'il est placé plusieurs fois :
d'abord les libellés
qui **commencent** par le texte, puis les autres, chaque groupe dans
l'ordre alphabétique. Un texte vide liste tous les objets placés ;
sans modèle, ou sur un élément jamais mis dans la page, le tableau est
vide. La recherche suit l'état vivant (objets posés, renommés par
`updateObject`, relations tracées). Elle ne change rien : ni vue, ni
sélection, ni événement.

**Recherche déléguée à l'hôte : le délégué `search`.** Le composant ne
cherche que sur le libellé. Avec le délégué `search`, c'est l'hôte qui
décide, par exemple pour filtrer sur les propriétés des objets reliés
(« les applications reliées à un processus dont le responsable est
X »). `search(texte)` l'appelle **une fois**, avec le texte et
**tous** les objets placés, trouvés ou non :

```ts
interface SearchCandidate {
  cle: ObjectKey;           // clé de l'objet
  libelle: string;          // libellé dessiné, comme search le rend
  trouve: boolean;          // la recherche du composant le trouve
  objet: CartographyObject; // ses données vivantes, en copie
}
```

- `trouve` est le verdict de la recherche par libellé ; il vaut `true`
  pour tous quand le texte est vide.
- `objet` porte les données vivantes : telles que chargées, mises à
  jour par `updateObject`, ou relation tracée dans la session. Une
  relation porte `source` et `cible`. Ce sont des copies : l'hôte ne
  peut pas modifier le modèle par là.
- Ordre des candidats : d'abord les trouvés, dans l'ordre que `search`
  rendrait sans délégué ; puis les autres, par ordre alphabétique du
  libellé, puis de la clé. Garder les clés des trouvés, dans l'ordre,
  redonne exactement le résultat sans délégué.

Le délégué rend (directement ou par une promesse) la **liste des clés**
à garder, dans l'ordre voulu ; `search` rend les `{ cle, libelle }`
dans cet ordre. Une clé qui ne désigne aucun objet placé est ignorée ;
une clé répétée ne compte qu'une fois. Si le délégué rejette, `search`
rejette avec la même erreur ; s'il rend autre chose qu'un tableau de
chaînes, `search` rejette avec une `TypeError`. Sans modèle, ou sur un
élément jamais mis dans la page, le délégué n'est pas appelé et le
tableau est vide. La recherche reste en lecture seule.

```js
editeur.delegates = {
  ...delegues,
  // les objets trouvés reliés à un objet dont le responsable est X
  search(texte, candidats) {
    const parCle = new Map(candidats.map((c) => [ c.cle, c.objet ]));
    const responsableX = (cle) => parCle.get(cle)?.proprietes?.responsable === 'X';
    const relieAX = (cle) => candidats.some(({ objet: r }) =>
      r.source && r.cible &&
      ((r.source === cle && responsableX(r.cible)) ||
       (r.cible === cle && responsableX(r.source))));

    return candidats.filter((c) => c.trouve && relieAX(c.cle)).map((c) => c.cle);
  }
};
```

**Sélectionner : `select(cle)`.** Sélectionne l'objet de cette clé,
telle que `search` la rend : toutes ses places dans la vue affichée
(un objet placé deux fois est sélectionné deux fois ; une relation
l'est par sa connexion). Quand la vue affichée ne le place pas, la
première vue du modèle qui le place est d'abord ouverte (événement
`vue-changed`). Une sélection hors de l'écran y est amenée, sans
changer le zoom. La méthode émet `selection`, comme un clic, et ne
modifie ni le modèle ni le dessin (aucun `changed`, marche en lecture
seule). Elle rend une promesse : `true` quand l'objet est sélectionné,
`false` sans rien changer quand aucune vue ne le place, qu'aucun
modèle n'est chargé ou que l'élément n'est pas dans la page. Un texte
ou une clé qui n'est pas une chaîne fait rejeter la promesse avec une
`TypeError`.

**Tout sélectionner : `selectAll()`.** Fait la même chose que Ctrl + A
et que l'entrée « Tout sélectionner » du menu du clic droit, pour un
hôte qui propose le geste ailleurs (bouton, menu à lui) : sélectionne
tous les objets de la vue affichée — éléments, relations, notes et
cadres ; rien des autres vues — et émet `selection` une fois, comme
un clic. Les étiquettes des relations ne comptent pas à part. La
méthode rend le nombre d'objets sélectionnés : `0`, sans événement,
sur une vue vide, sans modèle ou sur un élément jamais mis dans la
page. Elle ne modifie ni le modèle ni le dessin et marche en lecture
seule.

**Aligner et distribuer : `align(type)`, `distribute(orientation)`.**
Font la même chose que les entrées du sous-menu « Aligner » du clic
droit. Elles déplacent les **blocs** sélectionnés de la vue affichée
— éléments, notes et cadres ; les relations et leurs étiquettes
sélectionnées sont laissées de côté, et les flèches suivent leurs
blocs. Un bloc dessiné dans un autre bloc sélectionné bouge avec lui,
sans être aligné à part ; un bloc dessiné dans un autre reste dedans
après l'alignement.

- `align(type)` demande au moins 2 blocs. `'left'` cale les bords
  gauches sur le plus à gauche, `'right'` les bords droits sur le
  plus à droite, `'top'` et `'bottom'` font de même en hauteur.
  `'center'` met les centres sur une même verticale, `'middle'` sur
  une même horizontale : celle du milieu du cadre qui entoure les
  blocs.
- `distribute(orientation)` demande au moins 3 blocs. Les deux blocs
  des extrémités restent en place ; les autres sont répartis entre
  eux, dans leur ordre, pour que les écarts entre blocs voisins soient
  égaux — de gauche à droite (`'horizontal'`) ou de haut en bas
  (`'vertical'`).
- Chaque appel est **une seule opération** : une annulation remet
  tout, `changed` part une fois, la sélection reste. La méthode rend
  le nombre de blocs déplacés : `0`, sans rien changer, avec trop peu
  de blocs, des blocs déjà alignés, en lecture seule ou sans modèle.
  Un nom inconnu lève une `TypeError`.

**Copier et coller : `copy()`, `paste(position?)`, `canPaste()`.**
Copier retient la sélection de la vue affichée ; coller la pose dans
la vue affichée — une autre vue du même modèle, ou une vue d'un autre
modèle ouvert dans la même page. Coller pose **les mêmes objets**
(mêmes clés), jamais des doublons : le composant ne crée aucun objet
de l'hôte.

- `copy()` fait comme Ctrl + C et l'entrée « Copier » du menu. Il
  retient les éléments, notes et cadres sélectionnés, avec ce qui est
  dessiné dedans ; les relations sélectionnées ; les relations dont
  les deux extrémités sont copiées, même non sélectionnées. Pour
  chacun : la clé (les données sont relues au collage), la taille, la
  place dans le groupe et l'imbrication. Il rend le nombre d'objets
  copiés et émet `copy` (`{ count }`) ; `0`, sans événement, quand
  rien n'est sélectionné : la copie précédente reste. Marche en
  lecture seule. Le presse-papiers du système n'est pas utilisé : ce
  qui est copié est gardé **au niveau de la page**, et survit à un
  changement de vue, à l'élément recréé par l'hôte et au chargement
  d'un autre modèle.
- `paste(position?)` fait comme Ctrl + V et l'entrée « Coller » du
  menu : il pose ce qui est copié dans la vue affichée, **en une
  seule opération** — une annulation retire tout le collage,
  `changed` part une fois, et ce qui est collé devient la sélection.
  `position` : le coin haut gauche du groupe, en coordonnées du
  dessin (celles du fichier graphique) ; sans elle, sous le pointeur
  s'il est sur le dessin, sinon au centre de la partie visible (le
  menu colle au point du clic droit). Le groupe garde ses positions
  relatives, ses tailles et ses imbrications — une imbrication est
  gardée si le parent est collé aussi ou déjà dans la vue. Chaque
  bout d'une flèche collée garde son côté et sa place le long de ce
  côté (`ancre_*`, `place_*`), même sur un élément déjà dans la vue ;
  une flèche collée avec ses deux extrémités garde aussi ses coudes
  et la place de ses étiquettes : elle est dessinée comme la copiée,
  décalée du déplacement du groupe.
  - Un élément déjà dans la vue n'y est pas posé une seconde fois :
    les relations collées se branchent sur lui. Une relation n'est
    posée que si ses deux extrémités sont dans la vue après le
    collage ; sinon elle est laissée de côté. Les notes, les cadres et
    les éléments génériques sont collés comme de nouveaux, avec leur
    texte ; un lien dessiné seulement l'est quand ses deux extrémités
    sont copiées.
  - Les relations collées sont des relations existantes : jamais
    dans `nouvellesRelations`. `save()` rend les nouveaux nœuds dans
    le graphique de la vue, sans identifiant en double.
  - La promesse rend le compte rendu, émis aussi en `paste` et
    affiché dans un message en bas à gauche du dessin (il reste tant
    qu'il nomme un refus ou un objet laissé de côté) :

    ```ts
    interface PasteReport {
      vueId: string;
      placed: ObjectKey[];         // éléments et relations posés
      notes: number;               // notes collées
      frames: number;              // cadres collés
      generics: number;            // éléments génériques et liens dessinés collés
      alreadyInView: ObjectKey[];  // déjà dans la vue : pas reposés
      refused: PasteIssue[];       // refusés par l'hôte
      skipped: PasteIssue[];       // laissés de côté par le composant
    }
    interface PasteIssue { key: ObjectKey; label: string; reason: string; }
    ```

  - Elle rend `null`, sans rien faire, quand rien n'est copié, en
    lecture seule, sans modèle, ou pendant une autre pose. Si le
    délégué `paste` rejette ou répond mal (`TypeError`), elle rejette,
    le message affiche l'erreur et rien n'est posé ; de même si la
    vue affichée change pendant que l'hôte répond.
- `canPaste()` rend vrai quand quelque chose est copié dans la page,
  qu'un modèle est chargé et que l'élément n'est pas en lecture seule
  : de quoi griser un bouton « Coller » de l'hôte (à relire sur
  l'événement `copy`).

**Collage contrôlé par l'hôte : le délégué `paste`.** Appelé **une
fois** par collage, avec les clés des objets copiés à poser (éléments
et relations que la vue ne place pas encore ; jamais les notes ni les
cadres) et la vue cible, sous la forme que reçoit `toolbox` (`vueId`,
`pointDeVue`, `elements`, `elementsVue`). Il rend :

```ts
interface PasteResult {
  objects: { chemin: string, data: CartographyObject }[]; // acceptés, données actuelles
  schemas?: { chemin: string, data: TypeSchema }[];       // types encore inconnus
  rules?: { elements?: RuleBlock[], relationships?: RuleBlock[] };
  refused?: { key: ObjectKey, reason: string }[];
}
```

Le composant pose les objets acceptés avec les données rendues, pas
celles du moment de la copie (un objet déjà chargé est mis à jour
partout, comme par `updateObject`), et dit chaque refus en nommant
l'objet et sa raison. Une clé ni acceptée ni refusée est laissée de
côté ; une clé non demandée est ignorée. Un objet que les règles ne
savent pas traduire est laissé de côté avec le message du moteur.

```js
editeur.delegates = {
  ...editeur.delegates,
  async paste(keys, { pointDeVue }) {
    const objects = [];
    const refused = [];

    for (const key of keys) {
      const ref = await espace.lire(key);           // { chemin, data } ou null

      if (!ref) {
        refused.push({ key, reason: 'objet supprimé depuis la copie' });
      } else if (!pointDeVueAccepte(pointDeVue, ref.data.type)) {
        refused.push({ key, reason: 'type interdit par le point de vue de la vue' });
      } else {
        objects.push(ref);
      }
    }

    return { objects, refused };
  }
};
```

**Sans ce délégué**, le collage ne pose que les objets déjà chargés
dans le modèle, sans contrôle de point de vue ; dans un autre modèle,
les objets absents sont laissés de côté (« absent du modèle
chargé »). Un hôte qui monte de version sans fournir le délégué
continue de marcher.

Un élément **jamais mis dans la page** peut charger un modèle :
`loadModel` le vérifie (mêmes refus) et le garde ; il est dessiné dès
que l'élément est attaché, et il s'exporte entre-temps. Un élément
retiré puis remis dans la page recrée son éditeur avec le dernier
modèle chargé.

Pour **recharger un modèle après l'avoir enregistré** sans repasser
par la première vue, l'hôte passe la vue affichée (celle du dernier
événement `vue-changed`, ou celle qu'il a ouverte) :
`loadModel(modele, { vue: vueId })`.

| Événement | Quand | `detail` |
|---|---|---|
| `changed` | à chaque modification | — |
| `selection` | à chaque changement de sélection | voir « Autres » |
| `vue-changed` | quand la vue affichée change | `{ vueId }` |
| `import-done` | à la fin d'un chargement | `{ warnings }` |
| `culture-change` | au chargement, et quand les cultures ou la culture affichée changent | `{ cultures, culture_affichee }` |
| `legend-change` | au chargement, au changement de vue, et quand la légende, un marquage ou l'affichage du cartouche changent (annulation comprise) | `{ items, affichee }` |
| `copy` | quand une copie retient la sélection | `{ count }` |
| `paste` | à la fin d'un collage | le compte rendu (`PasteReport`) |

Le module Python sert l'élément et ses fichiers au chemin choisi :
`urban-archimate.js`, les types TypeScript (`types/`), le JSON Schema,
et les licences (`LICENSE`, `NOTICE`, `THIRD-PARTY-LICENSES.txt` ;
voir [licences.md](./licences.md)).

## Cultures d'un modèle

Un modèle peut porter les libellés de ses éléments et de ses relations
dans d'autres langues. Ces libellés vivent **dans le modèle
seulement** : le `nom` des objets (`CartographyObject.nom`) ne change
jamais.

```yaml
cultures: [ en-GB, de ]       # codes BCP 47, dans l'ordre de l'hôte
culture_affichee: en-GB       # absente : les libellés d'origine
libelles:                     # par culture, puis par clé d'objet
  en-GB: { APP-01: Order desk, FLX-07: sends orders }
  de: { APP-01: Bestellannahme }
```

- Les trois clés sont facultatives. Un code de culture suit le motif
  `^[A-Za-z]{2,3}(-[A-Za-z0-9]{1,8})*$` ; les codes se comparent tels
  qu'écrits (`en-GB` et `en-gb` sont deux cultures).
- Un libellé vaut pour le modèle : un objet placé deux fois montre le
  même. Les notes, les cadres, les éléments et les liens génériques ne
  sont pas concernés (leur texte est déjà libre).
- **`save()`** rend ces clés dans `modele`, après `vues`, de façon
  déterministe : `cultures` dans leur ordre, `libelles` dans l'ordre
  des cultures, clés d'objet triées. Il retire les libellés d'un objet
  qui n'est plus dans le modèle, ceux d'une culture qui n'est plus dans
  `cultures`, et une culture sans libellé. Sans ces clés, le modèle
  rendu est le même qu'avant, à l'octet près.
- **`culture_affichee` absente de `cultures`** (fichier écrit à la
  main) : le dessin montre les libellés d'origine, avec l'avertissement
  `culture-affichee-inconnue` ; ce n'est pas une erreur de chargement.
  `save()` ne la rend pas.

**Dessin.** Avec une culture affichée, la boîte d'un élément et
l'étiquette d'une relation montrent le libellé de cette culture.
Règle des étiquettes configurées (`x-etiquettes`) : le libellé traduit
remplace **toute étiquette dont la valeur est le nom de l'objet**
(chemin `$.nom`), et seulement celles-là. Les étiquettes qui montrent
d'autres propriétés ne changent pas. Sans `x-etiquettes`, le libellé
traduit remplace l'étiquette par défaut (le nom).

Sans libellé dans la culture affichée, le libellé d'origine est
dessiné en italique avec une petite marque ronde (« Non traduit » au
survol), de la couleur du texte de la notation
(`--ua-notation-texte`) : elle suit le thème. Changer de culture
affichée redessine sur place : pas de rechargement, la géométrie ne
bouge pas, l'historique d'annulation est gardé.

La marque sert à la personne qui traduit, pas au lecteur. L'attribut
**`no-untranslated-mark`** (propriété `noUntranslatedMark`) la retire :
le nom d'origine est dessiné sans italique ni cercle. On peut le poser
avant ou après `loadModel` ; le poser ou le retirer redessine sur
place, sans rechargement et sans événement (les changements faits
depuis le chargement restent). Il est indépendant de `read-only`. La
façade fait de même avec `setUntranslatedMark(false)` (lu par
`getUntranslatedMark()`) ou l'option `untranslatedMark: false`. Les
exports ne montrent jamais la marque.

**Recherche.** `search` trouve un objet par son libellé d'origine
comme par son libellé dans la culture affichée ; le `libelle` rendu
(et celui des candidats passés au délégué `search`) est le texte
affiché, sans la marque.

**Méthodes** (de l'élément et de la façade) :

| Méthode | Rôle |
|---|---|
| `getCultures()` | les cultures du modèle, dans leur ordre (`[]` sans modèle) |
| `setCultures(cultures)` | fixe les cultures ; une culture retirée perd ses libellés et, si c'était la culture affichée, le dessin revient aux libellés d'origine |
| `getDisplayedCulture()` | la culture affichée, ou `null` (libellés d'origine) |
| `setDisplayedCulture(culture)` | montre le dessin dans une culture du modèle, ou dans les libellés d'origine (`null`) |
| `setLabel(culture, cle, texte)` | pose le libellé d'un élément ou d'une relation dans une culture (espaces autour retirés) ; `null` ou vide le retire |
| `getLabels(cle)` | les libellés d'un objet, par culture, dans leur ordre (pour remplir la grille de l'hôte à la sélection) |
| `countLabels(culture)` | combien de libellés de cette culture `save()` écrirait : ce que son retrait supprimerait |

- **Événements** : `culture-change` (`{ cultures, culture_affichee }`)
  à chaque changement des cultures ou de la culture affichée, et à
  chaque chargement, juste après `import-done` (même sans cultures :
  `{ cultures: [], culture_affichee: null }`). `setCultures` et
  `setLabel` émettent `changed` (`{ scope: 'model' }`) ;
  `setDisplayedCulture` aussi en édition, puisque le choix est
  enregistré. Un appel qui ne change rien n'émet rien. Ces appels
  viennent de l'hôte : ils ne passent pas par l'historique
  d'annulation (Ctrl + Z).
- **Lecture seule** : `setDisplayedCulture` reste permis, pour lire un
  diagramme dans une autre langue sans droit de modification ; il
  redessine et émet `culture-change`, pas `changed`. `setCultures` et
  `setLabel` sont refusés.
- **Erreurs** : un refus lève une `CultureError` (exportée par le
  paquet) dont le `code` vaut `culture-inconnue` (culture absente de
  `cultures`), `cultures-invalides` (pas un tableau, code mal formé,
  doublon), `objet-inconnu` (`setLabel` sur une clé qui n'est ni un
  élément ni une relation du modèle), `libelle-invalide` (texte qui
  n'est pas une chaîne), `lecture-seule` ou `aucun-modele`. Sans
  modèle, `getCultures`, `getDisplayedCulture` et `getLabels` rendent
  du vide.

**Exports.** `exportDiagram` utilise la culture affichée, sans la
marque : SVG et PNG comme à l'écran ; Mermaid et PlantUML avec le nom
traduit des éléments (et des relations en PlantUML, Mermaid n'écrivant
que leur type), le nom d'origine quand il n'y a pas de libellé.
`exportExchange()` (et le format `archimate-exchange`) écrit **un
`name` par langue** pour chaque élément et chaque relation, puisque le
format d'échange le permet (`LangString` répétable) : le libellé de la
culture affichée d'abord, avec `xml:lang` = cette culture ; puis le nom
d'origine, dans la langue des règles (`lang`) ; puis les libellés des
autres cultures, dans leur ordre. Une langue déjà écrite n'est pas
répétée (comparaison sans casse). Sans cultures, l'export est le même
qu'avant.

## Objets en erreur

L'hôte peut signaler des objets **en erreur** — un objet disparu ou
incohérent que l'hôte a remplacé par « ⚠ Disparu : CLÉ », par exemple.
Leur nom est dessiné en rouge pour qu'on les repère sur le diagramme.

```js
diagramme.setObjectsInError([ 'APP-01', 'FLX-07' ]);  // remplace la liste
diagramme.getObjectsInError();                         // [ 'APP-01', 'FLX-07' ]
diagramme.setObjectsInError([]);                       // plus rien en erreur
```

- **Ce qui devient rouge : le texte seulement.** Pour un élément, le
  nom dans son bloc ; le bloc, sa bande et son pictogramme ne changent
  pas. Pour une relation, l'étiquette de son nom : avec `x-etiquettes`,
  **chaque étiquette dont la valeur est le nom** (`$.nom`), les autres
  gardent leur couleur ; sans, l'étiquette par défaut. Le trait ne
  change pas : il garde celui de la notation, ou le style imposé par
  l'hôte (voir « Style des relations »).
- **La couleur** est le token `--ua-notation-erreur`, dont la valeur
  par défaut est `--ua-erreur` (`#B42318`, lisible AA sur les blocs et
  la surface) : un hôte qui règle `--ua-erreur` pour son thème sombre
  règle aussi ce rouge. Comme les autres tokens de la notation, il est
  lu à la création de l'éditeur.
- **Avec une culture affichée**, un objet en erreur non traduit garde
  l'italique et le cercle « non traduit », dessinés en rouge eux aussi.
- **C'est un état d'affichage de l'hôte**, jamais enregistré : `save()`
  n'en garde aucune trace, aucun événement n'est émis (ni `changed`, ni
  autre), l'historique d'annulation n'est pas touché. Changer la liste
  redessine sur place, sans rechargement. La liste se pose avant ou
  après `loadModel`, et reste d'un chargement à l'autre ; elle est
  permise en lecture seule. L'élément la garde quand l'éditeur est
  reconstruit (changement de `read-only`, par exemple) et même avant
  d'être attaché au document.
- **Une clé inconnue du modèle est ignorée**, sans erreur (un objet qui
  n'est pas dans la vue affichée n'a simplement rien à dessiner). Une
  liste qui n'est pas un tableau de textes lève une `TypeError`.
- **Exports** : SVG et PNG montrent le rouge, comme à l'écran. Les
  exports textuels (Mermaid, PlantUML) et l'échange Open Group ne le
  portent pas : ce sont des données, sans couleur.
- **Façade** : les mêmes méthodes sur `UrbanArchimateEditor`, plus
  l'option `objectsInError` à la création.

## Style des relations

L'hôte peut imposer le **trait des relations par type de relation** :
le motif, la couleur et l'épaisseur. Par exemple, dessiner ses flux
en trait plein, ou distinguer deux types qui ont le même type
ArchiMate.

```js
diagramme.setRelationStyles({
  flux: { motif: 'plein' },
  service: { couleur: '#2060c0', epaisseur: 3 }
});                                   // remplace tous les styles
diagramme.getRelationStyles();        // une copie de ce qui est gardé
diagramme.setRelationStyles({});      // retour à la notation
```

```ts
interface RelationStyle {
  motif?: 'plein' | 'tirets' | 'pointilles';
  couleur?: string;     // toute couleur CSS
  epaisseur?: number;   // en px, de 1 à 6
}
```

- **La clé est le type de l'hôte** : le champ `type` de l'objet
  relation (`documents[].data.type`), pas son type ArchiMate. Un lien
  dessiné seulement (`generique.type`) suit la même règle.
- **Un champ absent garde la valeur de la notation.** `{ flux: {
  couleur: 'red' } }` garde les tirets d'un flux et son épaisseur.
- **Les motifs** : `plein` (sans tirets), `tirets` (6 puis 3),
  `pointilles` (2 puis 2). Les longueurs sont multipliées par
  l'épaisseur, pour qu'un trait épais garde des tirets lisibles ; sans
  motif imposé, les tirets de la notation suivent aussi l'épaisseur.
- **La pointe prend la couleur, jamais une autre forme.** Sur un trait
  épais, elle grandit avec lui : (épaisseur + 2) / 3 fois sa taille,
  soit deux fois à 4 px. Le trait s'arrête à l'intérieur de la pointe,
  pour que son bout carré ne dépasse pas, et la pointe touche toujours
  le bloc. Les extrémités de départ (losange, rond) suivent la même
  règle.
- **Une relation sélectionnée ou survolée** garde son style ; son trait
  est épaissi de 2 px (1 px au survol) par rapport à l'épaisseur
  imposée. **Une relation en erreur** garde aussi son style : le rouge
  de l'erreur s'applique à son nom, pas au trait.
- **Une valeur invalide est ignorée champ par champ**, avec un
  avertissement dans la console et sans exception : un motif inconnu,
  une épaisseur hors de 1 à 6 ou qui n'est pas un nombre, une couleur
  vide ou illisible. Les autres champs du même style s'appliquent. Un
  style sans aucun champ valide est retiré. Seul un argument qui n'est
  pas un objet (`null`, un tableau) lève une `TypeError`.
- **C'est un état d'affichage de l'hôte**, jamais enregistré : ni
  `save()` ni le fichier graphique n'en gardent trace, aucun événement
  n'est émis, l'historique d'annulation n'est pas touché. Changer les
  styles redessine sur place, sans rechargement. Les styles se posent
  avant ou après `loadModel`, et restent d'un chargement à l'autre ;
  ils sont permis en lecture seule. L'élément les garde quand
  l'éditeur est reconstruit et même avant d'être attaché au document.
- **Exports** : SVG et PNG dessinent le style, comme à l'écran. Les
  exports textuels (Mermaid, PlantUML) et l'échange Open Group ne le
  portent pas.
- **Façade** : les mêmes méthodes sur `UrbanArchimateEditor`, plus
  l'option `relationStyles` à la création. Le type `RelationStyle`
  est exporté avec les types publics.

## Couleur des notes

Une note peut prendre une **couleur de fond**, choisie dans une palette
fixe de teintes claires. La couleur est portée par la note, dans sa
vue : deux notes de la même vue peuvent avoir deux couleurs.

```js
diagramme.getNoteColors();
// [ { id: 'yellow', libelle: { fr: 'Jaune', en: 'Yellow' }, couleur: '#FFF4B3' }, … ]
diagramme.setNoteColor('N4', 'blue');   // id du nœud de la note, comme `viewElementId`
diagramme.getNoteColor('N4');           // 'blue'
diagramme.setNoteColor('N4', null);     // retour au fond par défaut
```

| id | fr | en | teinte |
|---|---|---|---|
| `yellow` | Jaune | Yellow | `#FFF4B3` |
| `orange` | Orange | Orange | `#FFE0C2` |
| `red` | Rouge | Red | `#FFD6D6` |
| `pink` | Rose | Pink | `#F9D9EE` |
| `purple` | Violet | Purple | `#E6DCF7` |
| `blue` | Bleu | Blue | `#D6E8FA` |
| `green` | Vert | Green | `#D8F0DA` |
| `grey` | Gris | Grey | `#E7EAED` |

- **Enregistrée dans le graphique** : `vues.<vue>.noeuds.<noeud>.couleur`
  porte l'**id** de la teinte, jamais un code couleur, pour que la
  palette puisse évoluer. Une note jamais colorée, ou remise « par
  défaut », n'a pas de clé `couleur` : elle s'enregistre comme avant.
- **Lisible** : le texte d'une note colorée est sombre (`#0D1C26`),
  quel que soit le thème. Les teintes sont assez claires pour ce texte,
  en thème clair comme en thème sombre. Le fond par défaut reste celui
  du thème (`--ua-notation-note`).
- **Une valeur inconnue** (écrite à la main, ou venue d'une version
  plus récente) est dessinée avec le fond par défaut, et `save()` la
  rend telle quelle. `getNoteColor` la rend aussi telle quelle.
- **Annulation** : changer la couleur est une étape de l'historique
  (Ctrl + Z, Ctrl + Y). Une couleur identique ne crée pas d'étape.
  Événement : `changed` (`{ scope: 'graphics' }`), comme tout
  changement du dessin.
- **Sélection** : l'événement `selection` donne la couleur courante de
  chaque note sélectionnée (`couleur`, `null` pour le fond par défaut).
- **Clic droit** : avec des notes dans la sélection, le menu offre
  « Couleur de la note » ; son sous-menu donne « Par défaut » et les
  huit teintes. Toutes les notes sélectionnées changent en une étape.
- **Copier-coller** garde la couleur de la note.
- **Exports** : SVG et PNG dessinent la teinte. L'échange Open Group
  garde la note avec sa teinte dans son style
  (`<style><fillColor r g b /></style>`, après son `<label>`) ; une
  valeur inconnue n'y écrit pas de style.
- **Lecture seule** : la couleur est montrée, `setNoteColor` est refusé
  et le menu est grisé.
- **Erreurs** : un refus lève une `NoteColorError` (exportée par le
  paquet) dont le `code` vaut `couleur-inconnue` (ni un id de la
  palette, ni `null`), `note-inconnue` (pas une note de la vue
  affichée), `lecture-seule` ou `aucun-modele`.

## Légende du modèle

Un modèle peut porter une **légende** : une liste ordonnée d'items
`{ id, libelle, couleur }`. Chaque élément peut être marqué par un ou
plusieurs items. Le marquage vaut dans **toutes les vues** où
l'élément est dessiné. Chaque vue peut montrer un **cartouche
« Légende »** qui liste les items.

```js
diagramme.setLegend([
  { id: 'a', libelle: 'Groupe applicatif', couleur: '#2e7d32' },
  { id: 'acme', libelle: 'Périmètre Acme', couleur: '#1565c0' }
]);
diagramme.setElementLegend('APP-LIBRAIRIE', [ 'a' ]);         // par clé
diagramme.setElementLegend({ viewElementId: 'N7' }, [ 'acme' ]); // élément générique
diagramme.getElementLegend('APP-LIBRAIRIE');                   // [ 'a' ]
diagramme.countLegendMarks('a');      // éléments que le retrait de 'a' démarquerait
diagramme.setLegendShown(true);       // cartouche dans la vue affichée
diagramme.isLegendShown();            // true
```

**Format enregistré.** Dans le modèle, après les cultures :

```yaml
legende:
  items:
    - { id: a, libelle: Groupe applicatif, couleur: '#2e7d32' }
    - { id: acme, libelle: Périmètre Acme, couleur: '#1565c0' }
  elements:                 # par clé d'élément, les ids de ses items
    APP-LIBRAIRIE: [ a ]
vues:
  - id: VUE-1
    noeuds:
      - { id: N7, generique: { type: application, archimate: ApplicationComponent, nom: Futur outil, legende: [ acme ] } }
```

et dans le graphique, la place du cartouche de chaque vue qui l'a
montré (coin haut gauche) : `vues.<vue>.legende: { x, y }`, plus
`masquee: true` quand il est caché (la place est gardée pour le
prochain affichage ; `masquee` ne vaut que `true`). Une vue qui n'a
jamais montré le cartouche n'a pas de clé `legende`.

- **Le marquage est dans le modèle**, jamais dans les `data` de
  l'objet. Un élément est désigné par sa clé ; un élément générique
  (sans clé) par `{ viewElementId }`, l'id de son nœud dans la vue
  affichée, et porte ses items dans `generique.legende`. Les relations
  ne sont pas marquées.
- **Sans légende, rien ne change** : un modèle sans items s'enregistre
  au caractère près comme avant. `legende` n'est écrit que s'il y a au
  moins un item ; `elements`, que s'il y a au moins un marquage. Les
  clés de `elements` sont triées, et les ids d'un marquage suivent
  l'ordre des items : `load(save())` puis `save()` rend les mêmes
  octets.
- **Pastilles** : un élément marqué porte de petites pastilles rondes
  aux couleurs de ses items, en haut à gauche du bloc (le pictogramme
  est en haut à droite, la marque « non traduit » en bas à gauche).
  Jusqu'à 4 pastilles en carré ; au-delà, 3 pastilles puis « +n ».
  Chaque pastille a un liseré (pour qu'une couleur claire reste
  visible) et une infobulle avec le libellé de son item ; celle de
  « +n » liste les items cachés.
- **Cartouche** : il liste les items (pastille et libellé), sous le
  titre « Légende ». Chaque vue le montre ou non, à sa propre place.
  Montré la première fois, il se pose à droite du dessin, en haut
  (dans une vue vide : en haut à gauche de la zone visible). En
  édition, il se déplace à la souris. **Caché puis remontré, il revient
  à sa place** : le masquage garde la place (`masquee: true`),
  enregistrement et rechargement compris. La vue défile pour qu'il soit
  visible. **Une légende sans items ne dessine pas de cartouche**, même
  dans une vue qui le montre.
- **Pas des éléments ArchiMate** : pastilles et cartouche ne sont ni
  sélectionnables, ni pris par le lasso ou « Tout sélectionner », ni
  copiés, ni comptés dans les exports, et le cartouche n'a pas de
  grille de propriétés. Un clic sur le cartouche ne change pas la
  sélection.
- **Retirer un item retire ses marquages**, partout. `countLegendMarks(id)`
  donne avant le nombre d'éléments qu'il marque (éléments retenus et
  éléments génériques de toutes les vues), pour que l'hôte puisse
  demander confirmation.
- **Un marquage orphelin** — vers une clé qui n'est pas un élément
  retenu (une relation, un élément retiré) ou vers un item absent —
  est ignoré au dessin et retiré à l'enregistrement, sans erreur.
- **Annulation** : changer les items, marquer un élément, montrer,
  cacher ou déplacer le cartouche sont des étapes de l'historique
  (Ctrl + Z). Un appel qui ne change rien n'émet rien.
- **Événements** : `legend-change` (`{ items, affichee }` : les items,
  et si la vue affichée montre le cartouche) à chaque changement, au
  chargement et au changement de vue. Items et marquages émettent
  `changed` (`{ scope: 'model' }`) ; montrer, cacher ou déplacer le
  cartouche, `changed` (`{ scope: 'graphics' }`).
- **Libellés** : les libellés des items ne sont **pas traduits** ;
  l'hôte donne ceux qu'il veut voir. Le titre du cartouche est
  « Légende ».
- **Couleurs** : `#rrggbb` seulement. Un id vide ou en double, un
  libellé vide, une couleur invalide refusent tout l'appel.
- **Exports** : SVG et PNG montrent les pastilles et le cartouche de la
  vue quand elle le montre, dans le cadre de l'image ; le cartouche est
  dans la couche active du canvas, comme le reste du dessin (classe
  `ua-legende`), pour un hôte qui y prend le SVG lui-même. L'échange
  Open Group, Mermaid et PlantUML n'en gardent aucune trace.
- **Lecture seule** : pastilles et cartouche sont montrés, rien n'est
  modifiable. `setLegendShown` reste permis comme simple affichage :
  rien n'est enregistré, pas de `changed`, seulement `legend-change` ;
  les exports montrent ce que l'écran montre.
- **Erreurs** : un refus lève une `LegendError` (exportée par le
  paquet) dont le `code` vaut `legende-invalide` (pas un tableau, item
  sans id ou sans libellé), `couleur-invalide`, `item-en-double`,
  `item-inconnu` (`setElementLegend` avec un id hors de la légende),
  `element-inconnu` (ni un élément du modèle, ni un élément générique
  de la vue affichée), `lecture-seule` ou `aucun-modele`. Sans modèle,
  `getLegend` rend `[]` et `isLegendShown` rend `false`.
- **Façade** : les mêmes méthodes sur `UrbanArchimateEditor`. Les types
  `LegendItem`, `ModelLegend`, `LegendPlace`, `LegendTarget`,
  `LegendChangeEvent` et
  `NoteColor` sont exportés avec les types publics.

## Éléments génériques (maquette)

Un **élément générique** est une boîte typée rattachée à **aucun objet**
de l'hôte : il sert à faire une maquette avant de créer les vrais
objets. Un **lien dessiné seulement** est une connexion sans relation
derrière elle : un type de relation et un libellé facultatif. Comme les
notes et les cadres, ils n'existent que dans la vue : jamais dans
`elements`, `relationships`, `documents` ni `nouvellesRelations`.

```yaml
vues:
  - id: VUE-PARCOURS
    noeuds:
      - { id: NA, element: PRC-PRISE-COMMANDE }
      - id: NG
        generique: { type: processus-de-vente, archimate: BusinessProcess, nom: Évaluer la demande }
    connexions:
      - id: CG
        de: NA
        vers: NG
        generique: { type: declenchement, archimate: Triggering, nom: puis }
```

- `generique.type` est le type de l'hôte (celui qu'aurait l'objet),
  `generique.archimate` le type ArchiMate dessiné, `generique.nom` le
  nom affiché (facultatif). Un nœud porte exactement un de `element`,
  `note`, `cadre`, `generique` ; une connexion exactement un de
  `relationship`, `generique`. Un modèle sans générique se lit et
  s'enregistre comme avant.
- Un élément générique s'imbrique et contient d'autres éléments comme
  un élément réel. Une relation (`relationship`) ne peut pas toucher un
  élément générique ; un lien dessiné ne touche pas une note ni un
  cadre.
- **Boîte à outils** : un outil qui porte
  `generique: { type, archimate }` pose un élément générique de ce
  type, nommé d'après le `libelle` de l'outil, **sans appeler** `drop`
  (sa `cle` ne sert qu'à l'identifier). C'est l'hôte qui décide de
  proposer ces outils (par exemple un groupe « Maquette », un par
  type). Le nom se change par double-clic, comme une note.
- **Reconnaissable** : contour en pointillés et marque « maquette »
  en bas à droite, dans le dessin comme dans les exports SVG et PNG,
  aux couleurs du thème (`--ua-notation-relation` pour la marque).
- **Relier** : quand une extrémité au moins est générique, le
  composant appelle `allowedGenericRelations(source, cible)` — chaque
  extrémité est un `LinkEnd` `{ type, archimate, cle? }` (la `cle`
  seulement pour un objet) — puis fait choisir dans la grille le type
  de relation et un libellé facultatif. Sans ce délégué, un élément
  générique ne se relie pas (message).
- **Rattacher à un objet** : la grille d'un élément générique propose
  « Rattacher à un objet » (aussi `attachGeneric(nodeId)`). Le
  composant appelle `attach(generique, contexte)` ; l'hôte fait choisir
  l'objet dans sa propre fenêtre et le rend comme une pose
  (`DropResult`), ou `null` pour annuler. L'objet prend la place du
  générique — même nœud, même place, même taille ; ses liens et ses
  enfants restent. Refusé, sans rien changer, si l'objet est dessiné
  d'un autre type ArchiMate. Sans ce délégué, le bouton est grisé.
- **Associer un lien à une relation** : sur un lien dessiné dont les
  deux extrémités sont des objets, la grille propose « Associer à une
  relation » (aussi `associateLink(connectionId)`) : la fenêtre de
  liaison habituelle s'ouvre (délégué `connect`, ou formulaire de
  nouvelle relation avec `allowedRelations`) ; la relation choisie
  remplace le lien, avec son tracé. Une nouvelle relation part dans
  `nouvellesRelations` comme un tracé ordinaire.
- **Annuler / refaire** couvre la pose, le renommage, le tracé, le
  rattachement et l'association (chacun un seul pas).
- **Exports** : Mermaid et PlantUML montrent un élément générique comme
  un élément de son type marqué « maquette » ; l'échange Open Group
  lui donne un élément de son type portant la propriété `maquette`
  (`true`). Un lien dessiné s'exporte comme une relation de son type.

## Exports (standard urban-*)

Le composant fait lui-même ses exports, selon le standard « Export des
composants web urban-* » version 1 (docflow `globals`) : une méthode
dit ce qu'il sait faire, une autre produit le fichier. Un hôte s'en
sert sans rien savoir des entrailles du composant.

```ts
getExportCapabilities(): Promise<ExportCapabilities>
exportDiagram(requete: ExportRequest): Promise<ExportResult>
```

Les types `Export*` et la classe `ExportError` sont exportés par le
paquet. Les mêmes méthodes existent sur la façade
`UrbanArchimateEditor`.

| `format` | Genre | Version | Portée | Contenu |
|---|---|---|---|---|
| `svg` | `view` | `1.1` | une vue | le dessin de la vue, SVG autonome |
| `png` | `view` | `1.2` | une vue | le même dessin, rastérisé |
| `archimate-exchange` | `model` | `3.1` | le modèle | ce que rend `exportExchange()` |
| `mermaid` | `flowchart` | `11` (défaut), `10` | une vue | organigramme Mermaid stylé |
| `plantuml` | `archimate` | `1.2023+` | une vue | PlantUML, bibliothèque ArchiMate standard |

Options : `margin` (px, défaut 20, de 0 à 200) et `background`
(couleur CSS ou `transparent`, défaut `#ffffff`) pour `svg` et `png` ;
`scale` (densité, défaut 2, de 1 à 4) pour `png`.

- **Capacités statiques** : la réponse ne dépend ni du modèle ni de
  l'écran ; elle est disponible avant tout chargement, sur un élément
  jamais attaché. Le paquet Python publie la même description dans
  `static/export-capabilities.json` (servi par `mount()`).
- **Indépendant de l'affichage** : composant visible, masqué
  (`visibility: hidden`, `display: none`), hors écran, de taille nulle
  ou jamais mis dans la page — même fichier. Le cadrage se calcule
  depuis la géométrie du modèle, jamais depuis le dessin affiché.
- **Toute vue** : `view` désigne la vue à exporter (absente : la vue
  affichée). La vue affichée ne change pas.
- **Aucun effet de bord** : ni le modèle, ni la sélection, ni la vue,
  ni le zoom ne changent, et aucun événement n'est émis. Deux appels
  identiques rendent le même contenu, au même octet près.
- **État vivant** : l'export montre le dessin tel qu'il est, y compris
  ce qui n'est pas encore enregistré (objets posés, déplacés,
  relations tracées).
- **SVG autonome** : styles en ligne (aucune `var(--…)`), aucun lien
  externe, aucun artefact d'interaction, identifiants XML valides,
  marqueurs des relations dans le fichier. La police du diagramme
  n'est pas embarquée dans le SVG : la pile de polices se termine par
  une famille générique (`sans-serif`), utilisée là où la police
  manque.
- **PNG** : rastérisation du SVG dans un `<canvas>` hors page. Pour
  que le texte garde sa police, le composant embarque, le temps de la
  rastérisation, la première police de la pile que la page fournit
  (feuilles de style lisibles, même origine). Sinon le texte est rendu
  avec la famille de repli et l'avertissement `EXPORT_FONT_FALLBACK`
  le dit.
- **Mermaid et PlantUML** : ce qui est exporté est ce que montre la
  vue (ses nœuds et connexions), pas tout le modèle ; les positions ne
  sont pas reprises (Mermaid et PlantUML placent eux-mêmes). Mermaid :
  `flowchart LR`, un nœud par élément (nom, type ArchiMate en
  sous-titre), une classe (`classDef`) par couche, une flèche par
  connexion nommée par le type de relation, pointillée pour accès,
  influence, association, réalisation et spécialisation ; Mermaid 11
  donne une forme par genre (`@{ shape: … }`), Mermaid 10 les formes
  classiques. PlantUML : `!include <archimate/Archimate>`, une macro
  par type (`Technology_Service`, `Technology_Node`…), `Rel_<Type>`
  nommée par la relation, accès orienté (`Rel_Access_r`, `_w`, `_rw`),
  jonction `Junction_And` / `Junction_Or` (libellé d'une espace),
  type sans macro exporté comme `Grouping` générique (compté
  `generic`). Dans les deux : un cadre — ou un regroupement qui a des
  enfants — contient ses enfants (`subgraph`, `Grouping … { … }`) ;
  les autres éléments imbriqués sont exportés à côté de leur parent ;
  une note n'est pas exportée et est comptée ; un nœud ou une
  connexion qui ne se résout pas est sauté et compté. Dans PlantUML,
  un guillemet d'un libellé devient une apostrophe et un retour à la
  ligne `\n`. Ce comportement suit la description de l'export que
  faisait Ossie-studio côté serveur (tickets Ossie db06b8e6 et
  410c205e) ; ses fichiers de référence n'ont pas pu être relus pour
  cette version, un écart de détail reste donc possible.
- **Compteurs** : `counts.exported` par catégorie — `element`,
  `relation`, `lien` (trait entre une note et un élément), `note`,
  `cadre` (et `generic` en PlantUML) ; pour `archimate-exchange` :
  `element`, `relation`, `vue`.
  Une vue vide rend un fichier valide avec l'avertissement
  `EXPORT_EMPTY`.
- **Nom de fichier** : slug du nom du modèle, suffixé du slug de la vue
  quand le modèle a plusieurs vues (`boutique-cooperation.svg`).
- **Erreurs** : la promesse est rejetée avec une `ExportError` dont
  `code` vaut `EXPORT_FORMAT_UNKNOWN`, `EXPORT_GENRE_UNKNOWN`,
  `EXPORT_VERSION_UNKNOWN`, `EXPORT_OPTION_INVALID`,
  `EXPORT_VIEW_UNKNOWN`, `EXPORT_NO_DOCUMENT` (aucun modèle chargé) ou
  `EXPORT_FAILED`. Une valeur inconnue est refusée, jamais remplacée
  par le défaut.
- **Méthodes existantes** : `exportExchange()` reste ; `saveSVG()` du
  diagramme (`editor.getDiagram().saveSVG()`) rend le format `svg` de
  la vue affichée — le même dessin.

## Sortie — l'enregistrement

```ts
const { modele, graphique, nouvellesRelations } = editor.save();
```

- **`modele`** : le modèle **sans les `data`** (chemins seuls), prêt à
  écrire — la liste `types`, artefact d'hydratation, disparaît.
- **`graphique`** : le contenu du fichier graphique.
- **`nouvellesRelations`** : les relations tracées sur le dessin qui
  n'existent pas encore côté hôte (objets complets, avec `source`,
  `cible`, `proprietes`) ; c'est l'hôte qui crée les fichiers et
  contrôle l'unicité des clés. Elles ne rentrent dans `documents`
  qu'une fois réhydratées par l'hôte.

Le composant garde le modèle **propre** : il ne rend pas un document
dont aucun objet n'est retenu, ni un nœud qui désigne une clé non
retenue.

## Attributs ArchiMate de base

Convention partagée avec Ossie-studio (« les attributs propres à
ArchiMate sont stockés avec les valeurs ArchiMate, l'écran affichant
les libellés français ») :

| Type ArchiMate | Propriété de l'objet | Valeurs | Libellés affichés |
|---|---|---|---|
| `Access` | `proprietes.acces` | `Read`, `Write`, `ReadWrite` (absente = non précisé) | lecture, écriture, lecture-écriture |
| `Influence` | `proprietes.modificateur` | texte libre (`+`, `++`, `-`, …) | — |
| `Association` | `proprietes.dirigee` | `true` (absente = non dirigée) | dirigée |
| `Junction` | `proprietes.jonction` | `And`, `Or` (absente = `And`) | et, ou |

L'hôte n'a qu'un type `Junction` ; le composant résout l'attribut en
jonction « et » (rond plein) ou « ou » (rond creux) au rendu comme à
l'export Open Group (`AndJunction` / `OrJunction`). Dans un bloc de
règles, la clé `junctionType` peut désigner où lire la valeur (chemin
`$.proprietes.jonction` ou littéral) ; sans bloc, la propriété
`jonction` de l'objet est lue directement.

La grille de propriétés d'une nouvelle relation est construite à
partir du schéma du type rendu par le délégué `allowedRelations`
(chaînes, nombres, énumérations, booléens, obligatoires) et de ces
attributs de base. Une valeur facultative vide n'est pas envoyée.

## Autres

- **Lecture seule** : option `readOnly` ; aucune modification possible
  et aucun événement de modification émis.
- **Événements** : `changed` à chaque modification (indicateur
  « modifié » de l'hôte) ; `selection` à chaque changement de
  sélection. Son détail porte le premier élément sélectionné (`cle`,
  `viewElementId`, `kind` — `node`, `connection`, `note`, `cadre`, ou
  `null` quand la sélection est vide), la liste complète `elements`
  (une entrée par élément sélectionné, dans l'ordre de la sélection,
  chacune avec `cle` — absente pour une note, un cadre ou un élément
  générique —, `viewElementId`, `kind`, `generique: true` pour un
  élément générique ou un lien dessiné seulement, et `couleur` pour une
  note : l'id de sa couleur, ou `null` pour le fond par défaut — voir
  « Couleur des notes »), et `count`, le nombre d'éléments
  sélectionnés (`elements.length`). Les champs du premier élément
  comprennent aussi sa `couleur` quand c'est une note.
- **Étiquettes des relations** : une connexion dont la relation a un
  nom l'affiche au milieu de la ligne ; pas de nom, pas d'étiquette.
  Le schéma d'un type de relation peut porter **`x-etiquettes`**, une
  liste ordonnée qui remplace cette étiquette par défaut : chaque
  entrée a une `valeur` (chemin dans l'objet comme `$.nom` ou
  `$.proprietes.acces`, ou littéral — une valeur résolue vide ne
  s'affiche pas) et une `couleur` facultative (couleur CSS du texte ;
  absente, la couleur de texte de la notation). Les étiquettes
  s'empilent au milieu de la ligne, se déplacent à la souris, suivent
  la ligne, et leurs positions s'enregistrent dans le fichier
  graphique : `connexions.<id>.libelle` (`{ position, dx, dy }` —
  `position` entre 0 et 1 le long de la ligne) pour la première,
  `connexions.<id>.libelles` (mêmes formes, par rang `"1"`, `"2"`, …)
  pour les suivantes ; une étiquette jamais déplacée n'enregistre
  rien. `updateObject` recalcule les textes ; une étiquette dont la
  valeur était vide au montage de la vue apparaît à la prochaine
  ouverture de la vue. En lecture seule, les étiquettes s'affichent
  aux positions enregistrées.

  Chaque entrée de `x-etiquettes` accepte quatre clés facultatives
  de plus. **`fond`** (couleur CSS du fond, même convention que
  `couleur`) dessine un rectangle derrière le texte, ajusté au texte
  avec un petit retrait fixe choisi par le composant — le rectangle
  fait partie de l'étiquette : cliquer ou glisser dessus revient à
  cliquer ou glisser l'étiquette. **`marge_haute`** et
  **`marge_basse`** (pixels, entiers ≥ 0) sont des écarts **entre
  bords** dans l'empilement par défaut. Les étiquettes s'empilent
  par leur hauteur réelle (lignes et fond compris) : la première est
  posée par son bord bas au-dessus du trait, les suivantes bord à
  bord dessous. Un petit écart de base (3 px) sépare le trait de la
  première étiquette de chaque côté ; `marge_basse` de la première
  l'éloigne du trait vers le haut (sa `marge_haute` est sans effet) ;
  sous le trait, l'écart entre deux voisines est la `marge_basse` de
  celle du dessus plus la `marge_haute` de celle du dessous. La
  place par défaut d'une étiquette compte les hauteurs et les marges
  de toutes celles qui la précèdent dans la liste — une étiquette
  non dessinée (valeur vide) ne compte que ses marges.
  **`largeur`** (pixels, 40 à 600) remplace la largeur d'habillage
  automatique (90 px) pour toutes les étiquettes de ce rang : le
  texte se recoupe à cette largeur et l'étiquette fait cette largeur.
  Une étiquette peut aussi être élargie ou rétrécie **à la souris**
  (poignées de la sélection) : cette largeur-là l'emporte sur celle
  du type, s'enregistre avec la position
  (`connexions.<id>.libelle.largeur` ou `libelles.<rang>.largeur`)
  et disparaît au retour à la largeur par défaut. Les marges et la
  largeur ne changent que la place et la forme par défaut : une
  étiquette déplacée à la souris garde sa position enregistrée. Une
  valeur illisible (marge négative ou non numérique, `fond` vide,
  `largeur` non numérique) compte comme absente, et une `largeur`
  hors bornes est ramenée dans les bornes, sans refuser le modèle :
  le contrôle des valeurs est à la charge de l'hôte.

  **Reconnaître les étiquettes d'une relation.** Une étiquette de
  relation n'est jamais sélectionnée seule : la sélectionner (clic,
  Ctrl + clic, Maj + clic, lasso, fin d'un glisser) sélectionne sa
  relation, comme un clic sur la ligne, même quand l'étiquette a été
  déplacée loin de sa ligne. La grille de propriétés et l'événement
  `selection` donnent donc la relation (`kind: 'connection'`). Toutes
  les étiquettes des relations sélectionnées, et seulement elles,
  prennent le contour de sélection (couleur `--ua-accent`) et passent
  au premier plan ; la ligne passe en gras (les pointes gardent leur
  taille). Le
  survol d'une relation (sa ligne ou une de ses étiquettes) en montre
  un aperçu plus discret : contour pointillé, ligne en demi-gras.
  Glisser une
  étiquette la déplace toujours, seule. À la fin d'un glisser, sur une
  étiquette comme sur le trait (segment, point de cassure), la
  relation devient la sélection, comme un élément glissé ; si elle
  était déjà sélectionnée, toute la sélection reste. Quand une seule relation est
  sélectionnée, chacune de ses étiquettes garde ses poignées de
  largeur. Cette mise en avant n'est qu'un affichage : rien n'est
  enregistré, aucun `changed`, rien à annuler, et elle n'apparaît
  jamais dans les exports SVG et PNG. Elle marche aussi en lecture
  seule, où un élément sélectionné prend désormais le même contour
  qu'en édition.

- **Sélection multiple** : Maj + clic ou Ctrl + clic (Cmd + clic sur
  macOS) ajoute un élément à la sélection ou l'en retire. Les gestes
  qui suivent (déplacer, aligner, retirer de la vue) s'appliquent à
  toute la sélection.
- **Lasso** : Maj + glisser, sur le fond ou en partant d'un objet
  (un cadre autour d'une tour de blocs, par exemple), dessine un
  cadre de sélection — l'objet de départ ne bouge pas ; au lâcher,
  les objets qu'il entoure **en entier** s'ajoutent à la sélection —
  un objet que le cadre coupe n'est pas pris. Une relation est prise
  quand le cadre entoure toute sa ligne, ou une de ses étiquettes
  (qui sélectionne sa relation) ; un bloc dessiné dans un autre est
  pris seul quand il est entouré. Glisser sans Maj fait toujours
  défiler le dessin. Marche aussi en lecture seule.
- **Tout sélectionner** : Ctrl + A (Cmd + A sur macOS), quand le
  focus est dans le composant, sélectionne tous les objets de la **vue
  affichée** — éléments, relations, notes et cadres ; rien des autres
  vues. Les étiquettes des relations ne comptent pas à part.
  `selection` part une fois, avec `count`. Dans un champ de texte
  (édition d'un libellé, grille de propriétés, champ de l'hôte),
  Ctrl + A garde son effet sur le texte. Vue vide : rien, aucun
  événement. Marche aussi en lecture seule. L'hôte a le même geste par
  la méthode `selectAll()`.
- **Copier, coller** : Ctrl + C et Ctrl + V (Cmd + C, Cmd + V sur
  macOS), quand le focus est dans le composant, et les entrées
  « Copier » et « Coller » du menu du clic droit ; voir `copy()` et
  `paste()`. « Copier » est grisée sans sélection ; « Coller » est
  grisée quand rien n'est copié et en lecture seule, et Ctrl + V n'y
  fait rien. Copier marche en lecture seule. Dans un champ de texte,
  Ctrl + C et Ctrl + V gardent leur effet sur le texte ; avec du texte
  sélectionné, Ctrl + C copie ce texte.
- **Focus** : le focus est dans le composant quand il est sur le
  dessin ou sur l'un de ses boutons (onglets, boîte à outils, zoom).
  Un clic dans le composant sur ce qui ne prend pas le focus (le nom
  d'un onglet de vue, un fond de panneau) le donne au dessin : après
  un changement d'onglet, Ctrl + V colle tout de suite, et Ctrl + Z
  annule ce collage. Un clic ou un focus hors du composant n'y envoie
  aucun raccourci.
- **Menu du clic droit** : un clic droit sur le dessin (sur le fond
  ou sur un objet) ouvre le menu du composant à l'endroit du clic, à
  la place de celui du navigateur ; il reste entièrement dans la
  fenêtre. Il propose « Copier », « Coller » et « Tout
  sélectionner », chacune avec son raccourci écrit à côté (« Ctrl +
  C », « ⌘ C » sur macOS…) ; « Tout sélectionner » est grisée sur une
  vue vide. Viennent ensuite, après un trait, le sous-menu
  « Aligner » : « Aligner à gauche », « Centrer », « Aligner à
  droite », un trait, « Aligner en haut », « Aligner au milieu »,
  « Aligner en bas », un trait, « Distribuer horizontalement »,
  « Distribuer verticalement » (voir `align()` et `distribute()`).
  Il s'ouvre au survol ou au clic de « Aligner », et au clavier par
  la flèche droite (la flèche gauche le referme) ; « Aligner » est
  grisé avec moins de 2 blocs sélectionnés et en lecture seule, les
  deux « Distribuer » le sont avec moins de 3. Clic droit sur un
  objet hors de la sélection : il
  devient la sélection avant l'ouverture du menu ; sur un objet déjà
  sélectionné, ou sur le fond, la sélection reste. Sur macOS, Ctrl +
  clic ouvre ce menu et Cmd + clic ajoute toujours à la sélection. Le
  menu se ferme par Échap, par un clic ailleurs, par le choix d'une
  entrée, quand la vue change ou que le dessin bouge ; les flèches
  passent d'une entrée à l'autre. Le petit pavé contextuel (relier,
  retirer de la vue) ne change pas. Marche aussi en lecture seule.
- **Création de relation déléguée à l'hôte** : avec le délégué
  optionnel `connect(cleSource, cleCible)`, le geste de liaison part
  entièrement chez l'hôte — le composant n'ouvre plus aucun panneau
  interne et ne consulte pas `allowedRelations`. L'hôte rend les
  relations à poser (`relations` : données complètes, existantes avec
  leur `chemin` ou nouvelles sans `chemin`), et au besoin les schémas
  (`schemasType`) et blocs de règles (`regles`) des types de relation
  encore inconnus du composant. Chaque relation est posée dans le
  sens que donnent sa `source` et sa `cible`, même inverse du geste ;
  une relation déjà posée entre ces nœuds n'est pas dupliquée ;
  `null` ou une liste vide annule le geste sans rien poser ni émettre.
  Une relation sans `chemin` ressort dans
  `SaveResult.nouvellesRelations` ; une relation existante jamais.
  Sans ce délégué, le comportement actuel reste (`allowedRelations`
  puis panneau interne).

  **Lien dessiné seulement (maquette)** : à la place de `relations`,
  l'hôte peut rendre `generique: { type, archimate, nom? }` — son type
  de lien, le type ArchiMate de relation et un libellé facultatif. Le
  composant trace alors un lien dessiné seulement entre les deux
  objets, **dans le sens du geste**, comme les liens des éléments
  génériques : même dessin, sélectionné, une étape d'annulation,
  enregistré dans la vue (`connexions[]: { id, de, vers, generique }`),
  jamais dans `nouvellesRelations`, exporté comme une relation de son
  type (Mermaid, PlantUML). `schemasType` et `regles` sont repris comme
  pour des relations.

  ```js
  connect: async (cleSource, cleCible) =>
    ({ generique: { type: 'flux', archimate: 'Flow', nom: 'Envoie le panier' } })
  ```

  - **Exactement un des deux** : `relations` non vide, ou `generique`.
    Les deux : rien n'est posé et un avertissement est écrit dans la
    console. Ni l'un ni l'autre (`{}`) : de même. `null` ou
    `relations: []` sans `generique` annulent toujours sans rien dire.
  - **Type ArchiMate vérifié** : il doit être une relation permise de
    la source vers la cible du geste par la notation ArchiMate (la même
    table que le composant applique à ses connexions). Sinon, rien n'est
    posé et le message de la boîte à outils le dit
    (`aucune relation « Access » n'est autorisée entre « A » et « B »`).
    Un `generique` sans `type` ou sans `archimate` est refusé de même.
  - **« Associer à une relation »** (sur un lien dessiné) attend des
    relations : un `generique` y est ignoré, avec un avertissement, et
    le lien reste tel quel.
- **Boîte à outils en accordéon** : l'attribut `toolbox-accordeon` du
  composant (option `toolboxAccordeon` de l'éditeur) replie tous les
  groupes au chargement d'un modèle et n'en laisse qu'un seul ouvert
  à la fois — en ouvrir un replie le précédent, replier celui qui est
  ouvert laisse tout replié. Quand l'hôte renvoie les groupes, le
  groupe ouvert le reste s'il existe encore (même id) ; disparu, tout
  est replié, et un groupe nouveau arrive replié. Le filtre texte
  garde son comportement. Sans le réglage, les groupes restent
  indépendants et dépliés au chargement.
- **Boîte à outils tenue à jour** : le contexte passé au délégué
  `toolbox` porte, en plus de `pointDeVue` et `vueId`, les clés des
  éléments retenus du modèle (`elements`) et celles des éléments
  posés dans la vue courante (`elementsVue`), d'après l'état vivant
  du dessin. Le composant redemande la boîte quand cet ensemble
  change (pose, suppression, annuler/refaire, chargement, changement
  de vue) ; une rafale de changements est regroupée en un seul appel
  (anti-rebond d'environ 300 ms), et rien n'est redemandé quand les
  clés n'ont pas bougé. `refreshToolbox()` (sur l'élément et la
  façade) force le rafraîchissement immédiatement. Le filtre texte,
  l'outil armé et l'état replié des groupes survivent au
  rafraîchissement.
- **Mise à jour d'un objet chargé** : l'hôte, seule source des
  objets, transmet la version modifiée par `updateObject(objet)` (sur
  l'élément `<urban-archimate>` et sur la façade). L'objet complet du
  contrat remplace les données de l'objet de même `cle`, et le dessin
  suit aussitôt dans toutes les vues (libellé, attributs et propriétés
  tels que les règles les calculent), sans rechargement : vue
  courante, sélection, zoom et position restent tels quels. La mise à
  jour n'émet pas `changed` et ne change ni le modèle enregistré ni
  le graphique (`save()` rend la même chose qu'avant) ; elle
  fonctionne aussi en lecture seule. La méthode refuse, avec une
  erreur qui nomme la clé et sans rien modifier : une clé inconnue ou
  mal formée, un `type` différent de celui chargé, une `source` ou
  une `cible` différentes pour une relation, et une mise à jour dont
  les règles résolvent un autre type ArchiMate (par exemple une
  jonction qui change de sorte) — recharger le modèle dans ce cas.
- **Thème** : voir ci-dessous.

## Thème

L'interface du composant (boîte à outils, grille de propriétés,
onglets des vues, surface de dessin, marques de sélection) suit
l'identité d'Ossie Studio, « Cartographe » (`docs/identite-visuelle.md`
d'ossie-studio) : IBM Plex Sans / Mono, lettrage en chasse fixe pour
les étiquettes courtes et les identifiants, angles vifs et traits d'un
pixel, pas d'ombre sauf sur ce qui flotte, trame de points sur la
surface de dessin, onglet actif en « station » sur sa ligne, une seule
couleur de ligne (sarcelle). **Les valeurs par défaut sont celles de
cette identité** : sans aucun réglage, le composant est dans le ton.

La **notation** suit le style des diagrammes d'Ossie (vue
« Application », graphe raw) : chaque élément est un **bloc blanc** à
filet `--border-strong`, libellé demi-gras couleur `--text`, comme les
blocs d'Ossie. La spécification ArchiMate ne normalise pas les couleurs
(les fonds jaune / cyan / vert ne sont qu'une convention de ses
figures) ; la **couche** d'un élément est ici une **ligne**, au sens du
plan de métro : une **bande de 4 px sur le bord gauche** et le
**pictogramme**, dans la couleur de la ligne de la couche, prise dans la
palette du `RailMap` d'Ossie (Okabe-Ito, lisible par les daltoniens) en
gardant la famille de teinte de la convention quand c'est possible :

| Couche | Ligne |
|---|---|
| Stratégie | vermillon `#D55E00` |
| Métier | orange `#E69F00` |
| Application | bleu `#0072B2` |
| Technologie, Physique | vert `#009E73` |
| Implémentation et migration | rose `#CC79A7` |
| Motivation | ciel `#56B4E9` |
| Autres (lieu, regroupement) | ardoise `#4F626E` |

Les relations sont des filets ardoise (`--muted`), plus marqués que les
liens d'Ossie (`--border-strong`) parce qu'en ArchiMate le tireté et la
pointe portent le type de la relation. La sélection reste sarcelle.

Ces couleurs sont des tokens `--ua-notation-*`, lus **à la création de
l'éditeur** (ils deviennent le style par défaut des éléments dessinés) :
un changement de token prend effet au prochain chargement du composant.
Elles ne sont écrites ni dans le graphique enregistré ni dans l'export
Open Group.

Les **icônes de la boîte à outils** sont fournies par l'hôte. Pour
qu'elles restent dans la même palette que le diagramme, une icône en SVG
en ligne peut pointer sur les tokens : elle est rendue dans le shadow DOM
du composant, où ils sont définis — par exemple
`<rect … style="fill: var(--ua-notation-element); stroke: var(--ua-notation-trait)"/>`
suivi d'une bande `style="fill: var(--ua-notation-metier)"`
(c'est ce que fait le site de démonstration, `site/hote.ts`).

Toute couleur de l'interface est un token `--ua-*` ; l'hôte les pose
sur l'élément (les propriétés personnalisées traversent le shadow DOM,
et une règle de l'hôte sur `urban-archimate { … }` l'emporte sur les
valeurs par défaut). `test/unit/theme.spec.js` refuse une couleur en
dur, un token non déclaré ou non documenté ici, et un couple
texte / fond sous le seuil WCAG AA.

| Token | Rôle | Token Ossie |
|---|---|---|
| `--ua-police` | police de l'interface | `--font-ui` |
| `--ua-police-mono` | chasse fixe : étiquettes, identifiants | `--mono` |
| `--ua-police-diagramme` | libellés dessinés dans le diagramme (lu à la création de l'éditeur) ; défaut : `--ua-police` | — |
| `--ua-texte` | texte | `--text` |
| `--ua-texte-secondaire` | texte secondaire, étiquettes | `--muted` |
| `--ua-fond` | fond de la surface de dessin, survol neutre | `--bg` |
| `--ua-trame-point` | points de la trame (`transparent` : sans trame) | `--grid-dot` |
| `--ua-fond-panneau` | panneaux, champs | `--panel` |
| `--ua-fond-discret` | puces (point de vue) | `--surface-muted` |
| `--ua-bordure` | filets, ligne des onglets | `--border` |
| `--ua-bordure-forte` | bordures de panneaux, de champs, de boutons | `--border-strong` |
| `--ua-accent` | couleur de ligne : bouton principal, sélection, onglet actif | `--primary` |
| `--ua-accent-survol` | survol du bouton principal | `--primary-hover` |
| `--ua-accent-texte` | texte sur l'accent | `--primary-fg` |
| `--ua-accent-fond` | fond d'une entrée sélectionnée (outil armé) | `--chip-bg` |
| `--ua-accent-fond-texte` | texte sur ce fond | `--chip-fg` |
| `--ua-erreur` | texte d'erreur | `--danger-fg` |
| `--ua-erreur-fond` | fond teinté d'erreur | `--danger-bg` |
| `--ua-focus` | anneau de focus clavier ; défaut : `--ua-accent` | — |
| `--ua-rayon` | rayon des panneaux | `--radius` |
| `--ua-rayon-sm` | rayon des boutons, champs, puces | `--radius-sm` |
| `--ua-ombre` | ombre de ce qui flotte (pad contextuel, menus) | `--shadow` |
| `--ua-notation-strategie` | ligne de la couche Stratégie (bande, pictogramme) | — |
| `--ua-notation-metier` | ligne de la couche Métier | — |
| `--ua-notation-application` | ligne de la couche Application | — |
| `--ua-notation-technologie` | ligne de la couche Technologie | — |
| `--ua-notation-physique` | ligne de la couche Physique | — |
| `--ua-notation-implementation` | ligne de la couche Implémentation et migration | — |
| `--ua-notation-motivation` | ligne de la couche Motivation | — |
| `--ua-notation-autre` | ligne des autres éléments (lieu, regroupement) | `--muted` |
| `--ua-notation-element` | fond des blocs | `--panel` |
| `--ua-notation-note` | fond des notes | `--panel` |
| `--ua-notation-trait` | filet des blocs, des cadres, des notes | `--border-strong` |
| `--ua-notation-relation` | relations, leurs pointes, jonctions | `--muted` |
| `--ua-notation-texte` | libellés du diagramme | `--text` |
| `--ua-notation-fond` | marques creuses (pointes ouvertes, losange vide, jonction Ou) | `--panel` |
| `--ua-notation-erreur` | nom d'un objet signalé en erreur (voir « Objets en erreur ») ; défaut : `--ua-erreur` | `--danger-fg` |

Raccord à poser dans Ossie Studio (`frontend/src/styles.css`), pour
qu'un changement de la palette d'Ossie se propage au composant :

```css
urban-archimate {
  --ua-police: var(--font-ui);
  --ua-police-mono: var(--mono);
  --ua-texte: var(--text);
  --ua-texte-secondaire: var(--muted);
  --ua-fond: var(--bg);
  --ua-trame-point: var(--grid-dot);
  --ua-fond-panneau: var(--panel);
  --ua-fond-discret: var(--surface-muted);
  --ua-bordure: var(--border);
  --ua-bordure-forte: var(--border-strong);
  --ua-accent: var(--primary);
  --ua-accent-survol: var(--primary-hover);
  --ua-accent-texte: var(--primary-fg);
  --ua-accent-fond: var(--chip-bg);
  --ua-accent-fond-texte: var(--chip-fg);
  --ua-erreur: var(--danger-fg);
  --ua-erreur-fond: var(--danger-bg);
  --ua-rayon: var(--radius);
  --ua-rayon-sm: var(--radius-sm);
  --ua-ombre: var(--shadow);
  /* notation : blocs et filets d'Ossie ; les lignes de couche gardent la
     palette du RailMap (couleurs de données, sans token côté Ossie) */
  --ua-notation-autre: var(--muted);
  --ua-notation-element: var(--panel);
  --ua-notation-note: var(--panel);
  --ua-notation-trait: var(--border-strong);
  --ua-notation-relation: var(--muted);
  --ua-notation-texte: var(--text);
  --ua-notation-fond: var(--panel);
}
```

Les polices ne sont pas embarquées dans le composant : il emploie
celles que la page a chargées (Ossie charge IBM Plex Sans 400/500/600/700
et Mono 400/500/600 par `@fontsource`, ce qui couvre les graisses
utilisées ici). Le site de démonstration (`site/`) est habillé comme un
écran d'Ossie et pose exactement ce raccord.
