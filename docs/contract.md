# urban-archimate component contract

> Version française : [contrat.md](./contrat.md)

The component provides the diagram and the transformation of the YAML
document. **It never touches the disk**: the host (Ossie-studio or the
demonstration page) reads and writes the files and remains **the only
source** of the objects, the types, the translation rules and the
relationship rules. The component does not know Ossie-studio: it only
knows a document and delegates, and it bundles no catalogue.

The YAML structures and their French keys are defined identically on
the Ossie-studio side (ticket "Format of the model, the rules file and
the graphics file" of the epic "Cartography — models and views"). The
API names (methods, events, delegates) are shared with `urban-bpmn`.

The data keys stay in French (`cle`, `nom`, `proprietes`, `vues`,
`noeuds`, `connexions`…): they are part of the contract shared with
the host, so this English version keeps them as they are.

The TypeScript types are authoritative:
[`src/contract/types.ts`](../src/contract/types.ts), published with the
package. The JSON Schema of the hydrated model:
[`schema/hydrated-model.schema.json`](../schema/hydrated-model.schema.json).

## Input — the hydrated model

The host passes the model document, each reference completed with its
content (`data`):

```yaml
id: MOD-BOUTIQUE-APPLICATIF
nom: Boutique — vue applicative
regles:    { chemin: cartographie/regles/standard.rules.yaml, data: { … } }
graphique: { chemin: …/boutique-applicatif.graphique.yaml,   data: { … } }
types:                        # schemas of the object types present
  - { chemin: cartographie/types/application.schema.yaml, data: { title: Application, x-archimate: ApplicationComponent, … } }
documents:                    # one document = one object
  - { chemin: cartographie/objets/application/app-boutique.yaml, data: { cle: APP-BOUTIQUE, type: application, nom: …, … } }
elements: [ APP-BOUTIQUE, OBJ-COMMANDE ]        # retained keys
relationships: [ REL-BOUTIQUE-ECRIT-COMMANDE ]
vues:
  - id: VUE-COOPERATION
    noeuds: [ … ]             # nodes (own id, object key), nesting, notes, frames, generic elements
    connexions: [ … ]         # placed relationships, links drawn only
```

- The **type** of an object is a host type; its schema (`types`) gives
  the ArchiMate type (`x-archimate`) and the added properties.
- The **rules** file says how an object becomes an ArchiMate element
  (see "Applying the rules"); the `defaut` rule is provided by the
  host like the other blocks.
- The **graphics** file only holds the drawing: absolute positions or
  positions relative to another node (`relatif`/`dx`/`dy`), sizes
  (`l`/`h`), anchors, bends (`points`), position of the texts
  (`libelle`), background of a note (`couleur`, see "Note colors"),
  place of the legend box (`legende`, see "Model legend").
- **Arrow ends placed by hand.** When the end of an arrow is dragged
  along the side of a block (or its first or last segment is moved),
  the graphics of the connection keep the side it touches
  (`ancre_source` / `ancre_cible`: `gauche`, `droite`, `haut`, `bas`)
  and its place along that side (`place_source` / `place_cible`, from
  0 to 1: left to right on the top and bottom sides, top to bottom on
  the left and right sides). At load, the end is drawn at that place.
  A place requires its side. An end never placed stores no place: it
  follows the line toward the center of the block, and a side alone
  (`ancre_*` without `place_*`) does not move it; `save()` returns it
  as received. The file therefore only changes for the arrows whose
  end was moved.
- **Relationships are objects**: same documents, with `source` and
  `cible` (target) in addition.
- The full example of the repository:
  [`examples/boutique/modele-hydrate.yaml`](../examples/boutique/modele-hydrate.yaml).

An invalid model is **refused** with a `ModelValidationError` whose
entries each name the faulty element. Checks on load:

1. a key of `elements` or `relationships` missing from `documents`;
2. a retained relationship whose source or target is not retained;
3. a node or connection that points to a key that is not retained, or
   to an unknown node;
4. a document none of whose objects is retained;
5. a graphics entry with no matching node or connection (**ignored
   and reported** as a warning, without refusal);
6. a relationship placed on a generic element
   (`connexion-relation-generique`), or a link drawn only that touches
   a note or a frame (`connexion-generique-extremite`) — see "Generic
   elements (mock-up)";
7. two legend items with the same id (`legende-item-en-double`) — see
   "Model legend".

## Delegates (functions provided by the host)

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

- **`toolbox`**: the content of the toolbox for the current view
  (groups; for each tool: `libelle` (label), `icone` (icon — URL or
  inline SVG), `cle` (key)). Called on every view change, with the
  viewpoint: the host does the filtering.
- **`drop`**: called **once**, with the key, when a tool is dropped.
  The host returns the object (`chemin` + `data`), the schema of its
  type if not already known, and the rules block of that type.
- **`allowedRelations`**: called **once**, with the two keys, before
  two nodes are connected. The host returns the allowed relationship
  types (each with its ArchiMate type and the schema that drives the
  property grid). If it returns none, the connection is refused with a
  message naming both objects.
- **`connect`** (optional): takes over the whole connect gesture
  instead of `allowedRelations` — relationships, or a link drawn only
  (`generique`); see "Relationship creation delegated to the host"
  below.
- **`search`** (optional): takes over the result of `search(texte)`,
  to filter on what the component does not know (the properties of
  the objects, those of related objects); see "Search delegated to the
  host" below.
- **`paste`** (optional): decides what a paste places in the target
  view (viewpoint, deleted objects) and gives their current data; see
  "Paste controlled by the host" below.
- **`allowedGenericRelations`** and **`attach`** (optional): the
  allowed relationships of a link drawn with a generic element, and
  the choice of the object that replaces a generic element; see
  "Generic elements (mock-up)" below.
- **`addView`** (optional): the "+" of the tab bar. The host asks for
  the new view in **its own dialog** (a name, and a viewpoint chosen in
  **its** list) and returns `{ nom, pointDeVue? }`, or `null` to cancel.
  The component creates and opens the view like `addVue(nom,
  pointDeVue)`. A malformed answer (blank name, viewpoint that is not a
  string) or a failing delegate: nothing is created, the error is shown
  in the toolbox. A second click while the host's dialog is open does
  not ask again. In read-only mode, the delegate is never called.

The component never makes up what a delegate should have answered: a
missing delegate disables the matching interaction. The optional
`connect`, `search`, `paste` and `addView` delegates are the exception:
without them, the component keeps its own behavior (see each; without
`addView`, "+" opens the tab bar's small form, name and viewpoint as
free text).

## The `<urban-archimate>` element

The custom element carries the same contract as the
`UrbanArchimateEditor` facade. Its styles are isolated (shadow DOM).

| Attribute | Property | Effect |
|---|---|---|
| `read-only` | `readOnly` | read-only: no change possible, no change event |
| `no-properties` | `noProperties` | hides the built-in property grid (the host plugs in its own) |
| `toolbox-accordeon` | `toolboxAccordeon` | accordion toolbox (see below) |
| `no-untranslated-mark` | `noUntranslatedMark` | draws without the "not translated" mark (see "Cultures of a model") |

| Method | Role |
|---|---|
| `delegates` (property) | the functions provided by the host |
| `loadModel(modele, options?)` | loads a hydrated model (object or YAML text) and opens the view `options.vue` (absent or unknown: the first one; an unknown view is reported by the `vue-a-ouvrir-inconnue` warning); returns the warnings |
| `save()` | returns `{ modele, graphique, nouvellesRelations }` |
| `updateObject(objet)` | updates an already loaded object, without reloading |
| `refreshToolbox()` | asks for the toolbox again, immediately |
| `exportExchange()` | returns the Open Group exchange format (XSD 3.1) as XML |
| `getExportCapabilities()` | the component's export formats (see "Exports") |
| `exportDiagram(request)` | produces an export (see "Exports") |
| `setCurrentVue(vueId)` | shows another view of the model |
| `fit(options?)` | centers the diagram at a readable zoom (see below) |
| `search(texte)` | searches the objects of the diagram by name, or as the `search` delegate decides; returns a promise of `[{ cle, libelle }]` (see below) |
| `select(cle)` | selects an object on the diagram; returns a promise of a boolean (see below) |
| `selectAll()` | selects every object of the displayed view, like Ctrl + A; returns how many (see below) |
| `align(type)` | aligns the selected blocks: `'left'`, `'center'`, `'right'`, `'top'`, `'middle'` or `'bottom'`, like the « Aligner » submenu; returns how many blocks moved (see below) |
| `distribute(orientation)` | spreads the selected blocks with equal gaps, `'horizontal'` or `'vertical'`; returns how many blocks moved (see below) |
| `copy()` | keeps the selection for a paste, like Ctrl + C; returns how many objects were copied (see below) |
| `paste(position?)` | pastes what was copied into the displayed view, like Ctrl + V; returns a promise of the report (see below) |
| `canPaste()` | tells whether `paste()` would paste (to grey out a host button) |
| `attachGeneric(nodeId)` | "Rattacher à un objet" (attach to an object) on a generic element; resolves to a boolean (see "Generic elements") |
| `associateLink(connectionId)` | "Associer à une relation" (associate with a relationship) on a link drawn only (see "Generic elements") |
| `getCultures()`, `setCultures(cultures)`, `getDisplayedCulture()`, `setDisplayedCulture(culture)`, `setLabel(culture, cle, texte)`, `getLabels(cle)`, `countLabels(culture)` | the cultures of the model and the labels by culture (see "Cultures of a model") |
| `setObjectsInError(cles)`, `getObjectsInError()` | the objects the host reports in error, whose name is drawn in red (see "Objects in error") |
| `setRelationStyles(styles)`, `getRelationStyles()` | the line of the relationships imposed by the host, by relationship type: pattern, color, width (see "Relationship style") |
| `getNoteColors()`, `getNoteColor(nodeId)`, `setNoteColor(nodeId, color)` | the background color of a note, from a fixed palette (see "Note colors") |
| `getLegend()`, `setLegend(items)`, `countLegendMarks(id)`, `getElementLegend(target)`, `setElementLegend(target, ids)`, `isLegendShown()`, `setLegendShown(shown)` | the legend of the model: its items, the elements they mark, its box per view (see "Model legend") |
| `editor` (property) | the underlying `UrbanArchimateEditor` facade |

**Framing: `fit(options?)`.** Centers the drawing of the displayed
view on the screen and sets the zoom so that it can be read: the
largest zoom at which the whole drawing fits with a margin, bounded by
`minZoom` and `maxZoom`. A small diagram keeps its natural size (it is
not blown up); a large one stays readable and overflows around its
center. The framing is computed from the model geometry, not from the
displayed drawing. Options: `padding` (margin in screen pixels,
default 40), `minZoom` (default 0.6: below it, labels can no longer
be read), `maxZoom` (default 1). The method returns the zoom applied,
or `null` when nothing was framed: no model, element not in the page,
or a component without size (hidden) — the framing then applies as
soon as it is shown. No change event. The ⤢ button of the zoom bar
does the same framing. Inconsistent values (`padding` < 0, `minZoom` >
`maxZoom`) throw an error.

**Searching: `search(texte)`.** Searches the objects placed in the
views of the model — elements and relationships; not notes, not group
frames, not objects retained but placed nowhere. An object is found
when its **label** contains the text, ignoring case, accents and
repeated spaces. The label is the name the diagram draws (after the
translation rules), or the key of an object without name. The method
returns a promise of an array of `{ cle, libelle }`, one per object
even when it is placed several times: first the labels that **start**
with the text, then the others, each group in alphabetical order. An empty text lists
every placed object; with no model, or on an element never put in the
page, the array is empty. The search follows the live state (placed
objects, objects renamed by `updateObject`, drawn relationships). It
changes nothing: no view, no selection, no event.

**Search delegated to the host: the `search` delegate.** The component
only searches the labels. With the `search` delegate, the host
decides, for instance to filter on the properties of related objects
("the applications related to a process whose owner is X").
`search(texte)` calls it **once**, with the text and **every** placed
object, found or not:

```ts
interface SearchCandidate {
  cle: ObjectKey;           // key of the object
  libelle: string;          // drawn label, as search returns it
  trouve: boolean;          // the component's search finds it
  objet: CartographyObject; // its live data, as a copy
}
```

- `trouve` (found) is the verdict of the label search; it is `true`
  for all when the text is empty.
- `objet` carries the live data: as loaded, as updated by
  `updateObject`, or a relationship drawn in this session. A
  relationship carries `source` and `cible`. These are copies: the
  host cannot alter the model through them.
- Order of the candidates: found ones first, in the order `search`
  would return without delegate; then the others, in alphabetical
  order of the label, then of the key. Keeping the keys of the found
  ones, in order, gives exactly the result without delegate.

The delegate returns (directly or through a promise) the **list of
keys** to keep, in the order wanted; `search` returns the
`{ cle, libelle }` in that order. A key of no placed object is
ignored; a repeated key counts once. If the delegate rejects, `search`
rejects with the same error; if it returns anything but an array of
strings, `search` rejects with a `TypeError`. With no model, or on an
element never put in the page, the delegate is not called and the
array is empty. The search stays read-only.

```js
editor.delegates = {
  ...delegates,
  // the found objects related to an object whose owner is X
  search(texte, candidats) {
    const byKey = new Map(candidats.map((c) => [ c.cle, c.objet ]));
    const ownerX = (cle) => byKey.get(cle)?.proprietes?.responsable === 'X';
    const relatedToX = (cle) => candidats.some(({ objet: r }) =>
      r.source && r.cible &&
      ((r.source === cle && ownerX(r.cible)) ||
       (r.cible === cle && ownerX(r.source))));

    return candidats.filter((c) => c.trouve && relatedToX(c.cle)).map((c) => c.cle);
  }
};
```

**Selecting: `select(cle)`.** Selects the object of that key, as
`search` returns it: every placement of it in the displayed view (an
object placed twice is selected twice; a relationship is selected by
its connection). When the displayed view does not place it, the first
view of the model that does is opened first (`vue-changed` event). A
selection out of the screen is scrolled into sight, zoom unchanged.
The method emits `selection`, like a click, and changes neither the
model nor the drawing (no `changed`, works in read-only mode). It
returns a promise: `true` when the object is selected, `false`,
changing nothing, when no view places it, no model is loaded or the
element is not in the page. A text or a key that is not a string
rejects the promise with a `TypeError`.

**Selecting all: `selectAll()`.** Does the same as Ctrl + A and as
the « Tout sélectionner » entry of the right-click menu, for a host
that offers the gesture elsewhere (a button, its own menu): selects
every object of the displayed view — elements, relationships, notes
and frames; nothing of the other views — and emits `selection` once,
like a click. Relationship labels are not counted apart. The method
returns how many objects are selected: `0`, without any event, on an
empty view, with no model or on an element never put in the page. It
changes neither the model nor the drawing and works in read-only
mode.

**Align and distribute: `align(type)`, `distribute(orientation)`.**
Do the same as the entries of the « Aligner » submenu of the
right-click menu. They move the selected **blocks** of the displayed
view — elements, notes and frames; selected relationships and their
labels are left aside, and arrows follow their blocks. A block drawn
inside another selected block moves with it, without being aligned on
its own; a block drawn inside another stays inside after the
alignment.

- `align(type)` needs at least 2 blocks. `'left'` lines the left edges
  up on the leftmost one, `'right'` the right edges on the rightmost
  one, `'top'` and `'bottom'` do the same vertically. `'center'` puts
  the centres on one vertical line, `'middle'` on one horizontal line:
  the one through the middle of the box around the blocks.
- `distribute(orientation)` needs at least 3 blocks. The two outermost
  blocks stay in place; the others are spread between them, in their
  order, so that the gaps between neighbours are equal — left to right
  (`'horizontal'`) or top to bottom (`'vertical'`).
- Each call is **a single operation**: one undo restores everything,
  `changed` is emitted once, the selection stays. The method returns
  how many blocks moved: `0`, changing nothing, with too few blocks,
  blocks already aligned, in read-only mode or with no model. An
  unknown name throws a `TypeError`.

**Copy and paste: `copy()`, `paste(position?)`, `canPaste()`.** Copy
keeps the selection of the displayed view; paste places it in the
displayed view — another view of the same model, or a view of another
model opened in the same page. Paste places **the same objects** (same
keys), never duplicates: the component creates no host object.

- `copy()` does what Ctrl + C and the « Copier » menu entry do. It
  keeps the selected elements, notes and frames, with what is drawn in
  them; the selected relationships; the relationships whose two ends
  are copied, selected or not. For each: the key (the data is read
  again at paste time), the size, the place in the group and the
  nesting. It returns how many objects were copied and emits `copy`
  (`{ count }`); `0`, without any event, when nothing is selected: the
  previous copy stays. Works in read-only mode. The system clipboard
  is not used: what is copied is kept **at page level**, and survives
  a view change, the element being recreated by the host, and another
  model being loaded.
- `paste(position?)` does what Ctrl + V and the « Coller » menu entry
  do: it places what was copied into the displayed view, **as one
  operation** — one undo removes the whole paste, `changed` is
  emitted once, and what was pasted becomes the selection. `position`:
  the top-left corner of the group, in drawing coordinates (those of
  the graphics file); without it, under the pointer when the pointer
  is over the drawing, otherwise centered in the visible part (the
  menu pastes at the right-click point). The group keeps its relative
  positions, sizes and nesting — a nesting is kept when the parent is
  pasted too or already in the view. Each end of a pasted line keeps
  its side and its place along that side (`ancre_*`, `place_*`), even
  on an element already in the view; a line pasted with both its ends
  also keeps its bendpoints and the place of its labels: it is drawn
  like the copied one, shifted by the move of the group.
  - An element already in the view is not placed a second time: the
    pasted relationships connect to it. A relationship is placed only
    when both its ends are in the view after the paste; otherwise it
    is left aside. Notes, frames and generic elements are pasted as
    new ones, with their text; a link drawn only is, when both its
    ends are copied.
  - Pasted relationships are existing ones: never in
    `nouvellesRelations`. `save()` returns the new nodes in the
    graphics of the view, with no duplicate id.
  - The promise resolves to the report, also emitted as `paste` and
    shown in a message at the bottom left of the drawing (it stays as
    long as it names a refusal or an object left aside):

    ```ts
    interface PasteReport {
      vueId: string;
      placed: ObjectKey[];         // elements and relationships placed
      notes: number;               // notes pasted
      frames: number;              // frames pasted
      generics: number;            // generic elements and links drawn only pasted
      alreadyInView: ObjectKey[];  // already in the view: not placed again
      refused: PasteIssue[];       // refused by the host
      skipped: PasteIssue[];       // left aside by the component
    }
    interface PasteIssue { key: ObjectKey; label: string; reason: string; }
    ```

  - It resolves to `null`, doing nothing, when nothing was copied, in
    read-only mode, with no model, or while another placement is under
    way. When the `paste` delegate rejects or answers wrongly
    (`TypeError`), it rejects, the message shows the error and nothing
    is placed; the same when the displayed view changes while the host
    answers.
- `canPaste()` returns true when something was copied in the page, a
  model is loaded and the element is not read-only: enough to grey out
  a « Paste » button of the host (read it again on the `copy` event).

**Paste controlled by the host: the `paste` delegate.** Called **once**
per paste, with the keys of the copied objects to place (elements and
relationships the view does not place yet; never notes or frames) and
the target view, in the form `toolbox` receives (`vueId`,
`pointDeVue`, `elements`, `elementsVue`). It returns:

```ts
interface PasteResult {
  objects: { chemin: string, data: CartographyObject }[]; // accepted, current data
  schemas?: { chemin: string, data: TypeSchema }[];       // types not known yet
  rules?: { elements?: RuleBlock[], relationships?: RuleBlock[] };
  refused?: { key: ObjectKey, reason: string }[];
}
```

The component places the accepted objects with the returned data, not
the data of the moment of the copy (an already loaded object is
updated everywhere, as by `updateObject`), and reports each refusal,
naming the object and its reason. A key neither accepted nor refused
is left aside; a key that was not asked is ignored. An object the
rules cannot translate is left aside with the engine's message.

```js
editor.delegates = {
  ...editor.delegates,
  async paste(keys, { pointDeVue }) {
    const objects = [];
    const refused = [];

    for (const key of keys) {
      const ref = await space.read(key);            // { chemin, data } or null

      if (!ref) {
        refused.push({ key, reason: 'objet supprimé depuis la copie' });
      } else if (!viewpointAccepts(pointDeVue, ref.data.type)) {
        refused.push({ key, reason: 'type interdit par le point de vue de la vue' });
      } else {
        objects.push(ref);
      }
    }

    return { objects, refused };
  }
};
```

**Without this delegate**, a paste places only the objects already
loaded in the model, with no viewpoint check; in another model, the
missing objects are left aside (« absent du modèle chargé »). A host
that upgrades without providing the delegate keeps working.

An element **never put in the page** can load a model: `loadModel`
checks it (same refusals) and keeps it; it is drawn as soon as the
element is attached, and it can be exported meanwhile. An element
removed then put back in the page recreates its editor with the last
model loaded.

To **reload a model after saving it** without going through the first
view, the host passes the displayed view (the one of the last
`vue-changed` event, or the one it opened):
`loadModel(modele, { vue: vueId })`.

| Event | When | `detail` |
|---|---|---|
| `changed` | on every change | — |
| `selection` | on every selection change | see "Other" |
| `vue-changed` | when the displayed view changes | `{ vueId }` |
| `import-done` | at the end of a load | `{ warnings }` |
| `culture-change` | at load, and when the cultures or the displayed culture change | `{ cultures, culture_affichee }` |
| `legend-change` | at load, at a view change, and when the legend, a mark or the display of the box change (undo included) | `{ items, affichee }` |
| `copy` | when a copy keeps the selection | `{ count }` |
| `paste` | at the end of a paste | the report (`PasteReport`) |

The Python module serves the element and its files at the chosen
path: `urban-archimate.js`, the TypeScript types (`types/`), the JSON
Schema, and the licenses (`LICENSE`, `NOTICE`,
`THIRD-PARTY-LICENSES.txt`; see [licenses.md](./licenses.md)).

## Cultures of a model

A model can carry the labels of its elements and relationships in
other languages. These labels live **in the model only**: the `nom` of
the objects (`CartographyObject.nom`) never changes.

```yaml
cultures: [ en-GB, de ]       # BCP 47 codes, in the host's order
culture_affichee: en-GB       # absent: the original labels
libelles:                     # by culture, then by object key
  en-GB: { APP-01: Order desk, FLX-07: sends orders }
  de: { APP-01: Bestellannahme }
```

- The three keys are optional. A culture code follows the pattern
  `^[A-Za-z]{2,3}(-[A-Za-z0-9]{1,8})*$`; codes compare as written
  (`en-GB` and `en-gb` are two cultures).
- A label holds for the model: an object placed twice shows the same
  one. Notes, frames, generic elements and links are not concerned
  (their text is already free).
- **`save()`** returns these keys in `modele`, after `vues`,
  deterministically: `cultures` in their order, `libelles` in the order
  of the cultures, object keys sorted. It removes the labels of an
  object no longer in the model, those of a culture no longer in
  `cultures`, and a culture without labels. Without these keys, the
  returned model is the same as before, byte for byte.
- **`culture_affichee` not in `cultures`** (hand-written file): the
  drawing shows the original labels, with the
  `culture-affichee-inconnue` warning; it is not a load error. `save()`
  does not return it.

**Drawing.** With a displayed culture, the box of an element and the
label of a relationship show the label of that culture. Rule of the
configured labels (`x-etiquettes`): the translated label replaces
**every label whose value is the name of the object** (path `$.nom`),
and only those. Labels that show other properties do not change.
Without `x-etiquettes`, the translated label replaces the default
label (the name).

Without a label in the displayed culture, the original label is drawn
in italics with a small round mark ("Non traduit" on hover), in the
notation text color (`--ua-notation-texte`): it follows the theme.
Changing the displayed culture redraws in place: no reload, the
geometry does not move, the undo history is kept.

The mark is for the translator, not for the reader. The
**`no-untranslated-mark`** attribute (`noUntranslatedMark` property)
removes it: the original name is drawn without italics or ring. It
can be set before or after `loadModel`; setting or removing it
redraws in place, without reload or event (the changes made since the
load stay). It is independent of `read-only`. The facade does the same
with `setUntranslatedMark(false)` (read by `getUntranslatedMark()`) or
the `untranslatedMark: false` option. The exports never show the
mark.

**Search.** `search` finds an object by its original label as well as
by its label in the displayed culture; the returned `libelle` (and
that of the candidates passed to the `search` delegate) is the
displayed text, without the mark.

**Methods** (of the element and of the facade):

| Method | Role |
|---|---|
| `getCultures()` | the cultures of the model, in their order (`[]` without a model) |
| `setCultures(cultures)` | sets the cultures; a culture taken out loses its labels and, when it was the displayed one, the drawing goes back to the original labels |
| `getDisplayedCulture()` | the displayed culture, or `null` (original labels) |
| `setDisplayedCulture(culture)` | shows the drawing in a culture of the model, or in the original labels (`null`) |
| `setLabel(culture, cle, texte)` | sets the label of an element or a relationship in a culture (surrounding spaces removed); `null` or empty removes it |
| `getLabels(cle)` | the labels of an object, by culture, in their order (to fill the host's grid on selection) |
| `countLabels(culture)` | how many labels of that culture `save()` would write: what taking it out would remove |

- **Events**: `culture-change` (`{ cultures, culture_affichee }`) on
  every change of the cultures or of the displayed culture, and on
  every load, right after `import-done` (even without cultures:
  `{ cultures: [], culture_affichee: null }`). `setCultures` and
  `setLabel` emit `changed` (`{ scope: 'model' }`);
  `setDisplayedCulture` too in edit mode, since the choice is saved. A
  call that changes nothing emits nothing. These calls come from the
  host: they do not go through the undo history (Ctrl + Z).
- **Read-only**: `setDisplayedCulture` stays allowed, to read a
  diagram in another language without the right to modify it; it
  redraws and emits `culture-change`, not `changed`. `setCultures` and
  `setLabel` are refused.
- **Errors**: a refusal throws a `CultureError` (exported by the
  package) whose `code` is `culture-inconnue` (culture not in
  `cultures`), `cultures-invalides` (not an array, malformed code,
  duplicate), `objet-inconnu` (`setLabel` on a key that is neither an
  element nor a relationship of the model), `libelle-invalide` (text
  that is not a string), `lecture-seule` or `aucun-modele`. Without a
  model, `getCultures`, `getDisplayedCulture` and `getLabels` return
  empty values.

**Exports.** `exportDiagram` uses the displayed culture, without the
mark: SVG and PNG as on screen; Mermaid and PlantUML with the
translated name of the elements (and of the relationships in PlantUML,
Mermaid writing only their type), the original name when there is no
label. `exportExchange()` (and the `archimate-exchange` format) writes
**one `name` per language** for each element and relationship, since
the exchange format allows it (repeatable `LangString`): the label of
the displayed culture first, with `xml:lang` = that culture; then the
original name, in the language of the rules (`lang`); then the labels
of the other cultures, in their order. A language already written is
not repeated (compared without case). Without cultures, the export is
the same as before.

## Objects in error

The host can report objects **in error** — an object that vanished or
is inconsistent, which the host replaced by "⚠ Disparu : CLÉ", for
example. Their name is drawn in red so they stand out on the diagram.

```js
diagram.setObjectsInError([ 'APP-01', 'FLX-07' ]);  // replaces the list
diagram.getObjectsInError();                         // [ 'APP-01', 'FLX-07' ]
diagram.setObjectsInError([]);                       // nothing in error
```

- **What turns red: the text only.** For an element, the name in its
  block; the block, its band and its pictogram do not change. For a
  relationship, the label of its name: with `x-etiquettes`, **every
  label whose value is the name** (`$.nom`), the others keep their
  color; without, the default label. The line does not change: it
  keeps the notation's, or the style imposed by the host (see
  "Relationship style").
- **The color** is the `--ua-notation-erreur` token, whose default is
  `--ua-erreur` (`#B42318`, AA-readable on the blocks and the surface):
  a host that sets `--ua-erreur` for its dark theme sets this red too.
  Like the other notation tokens, it is read when the editor is
  created.
- **With a displayed culture**, an object in error and not translated
  keeps the italics and the "not translated" ring, drawn in red too.
- **It is a display state of the host**, never saved: `save()` keeps no
  trace of it, no event is emitted (no `changed`, nor any other), the
  undo history is not touched. Changing the list redraws in place,
  without reloading. The list is set before or after `loadModel`, and
  stays from one load to the next; it is allowed in read-only mode.
  The element keeps it when the editor is rebuilt (change of
  `read-only`, for example) and even before it is attached to the
  document.
- **A key unknown to the model is ignored**, without error (an object
  that is not in the displayed view simply has nothing to draw). A list
  that is not an array of texts throws a `TypeError`.
- **Exports**: SVG and PNG show the red, as on screen. The text exports
  (Mermaid, PlantUML) and the Open Group exchange do not carry it: they
  are data, without color.
- **Facade**: the same methods on `UrbanArchimateEditor`, plus the
  `objectsInError` option at creation.

## Relationship style

The host can impose the **line of the relationships by relationship
type**: the pattern, the color and the width. For example, to draw its
flows as a solid line, or to tell apart two types that share the same
ArchiMate type.

```js
diagram.setRelationStyles({
  flux: { motif: 'plein' },
  service: { couleur: '#2060c0', epaisseur: 3 }
});                                // replaces every style
diagram.getRelationStyles();       // a copy of what is kept
diagram.setRelationStyles({});     // back to the notation
```

```ts
interface RelationStyle {
  motif?: 'plein' | 'tirets' | 'pointilles';  // solid, dashed, dotted
  couleur?: string;     // any CSS color
  epaisseur?: number;   // in px, from 1 to 6
}
```

- **The key is the host type**: the `type` field of the relationship
  object (`documents[].data.type`), not its ArchiMate type. A link
  drawn only (`generique.type`) follows the same rule.
- **A missing field keeps the notation's value.** `{ flux: { couleur:
  'red' } }` keeps the dashes of a flow and its width.
- **The patterns**: `plein` (no dashes), `tirets` (6 then 3),
  `pointilles` (2 then 2). The lengths are multiplied by the width, so
  a thick line keeps readable dashes; without an imposed pattern, the
  dashes of the notation follow the width too.
- **The arrowhead takes the color, never another shape.** On a thick
  line, it grows with it: (width + 2) / 3 times its size, twice at
  4 px. The line stops inside the arrowhead, so that its square end
  does not stick out, and the arrowhead always touches the block. The
  start ends (diamond, dot) follow the same rule.
- **A selected or hovered relationship** keeps its style; its line is
  made 2 px wider (1 px on hover) than the imposed width. **A
  relationship in error** keeps its style too: the red of the error
  applies to its name, not to the line.
- **An invalid value is ignored field by field**, with a warning in
  the console and no exception: an unknown pattern, a width outside 1
  to 6 or not a number, an empty or unreadable color. The other fields
  of the same style apply. A style with no valid field is dropped. Only
  an argument that is not an object (`null`, an array) throws a
  `TypeError`.
- **It is a display state of the host**, never saved: neither `save()`
  nor the graphics file keep any trace of it, no event is emitted, the
  undo history is not touched. Changing the styles redraws in place,
  without reloading. The styles are set before or after `loadModel`,
  and stay from one load to the next; they are allowed in read-only
  mode. The element keeps them when the editor is rebuilt and even
  before it is attached to the document.
- **Exports**: SVG and PNG draw the style, as on screen. The text
  exports (Mermaid, PlantUML) and the Open Group exchange do not carry
  it.
- **Facade**: the same methods on `UrbanArchimateEditor`, plus the
  `relationStyles` option at creation. The `RelationStyle` type is
  exported with the public types.

## Note colors

A note can take a **background color**, chosen from a fixed palette of
light hues. The color belongs to the note, in its view: two notes of
the same view can have two colors.

```js
diagram.getNoteColors();
// [ { id: 'yellow', libelle: { fr: 'Jaune', en: 'Yellow' }, couleur: '#FFF4B3' }, … ]
diagram.setNoteColor('N4', 'blue');   // node id of the note, as `viewElementId`
diagram.getNoteColor('N4');           // 'blue'
diagram.setNoteColor('N4', null);     // back to the default background
```

| id | fr | en | hue |
|---|---|---|---|
| `yellow` | Jaune | Yellow | `#FFF4B3` |
| `orange` | Orange | Orange | `#FFE0C2` |
| `red` | Rouge | Red | `#FFD6D6` |
| `pink` | Rose | Pink | `#F9D9EE` |
| `purple` | Violet | Purple | `#E6DCF7` |
| `blue` | Bleu | Blue | `#D6E8FA` |
| `green` | Vert | Green | `#D8F0DA` |
| `grey` | Gris | Grey | `#E7EAED` |

- **Saved in the graphics**: `vues.<view>.noeuds.<node>.couleur` holds
  the **id** of the hue, never a color code, so that the palette can
  evolve. A note never colored, or set back to default, has no
  `couleur` key: it is saved as before.
- **Readable**: the text of a colored note is dark (`#0D1C26`),
  whatever the theme. The hues are light enough for this text, in the
  light theme as in the dark theme. The default background stays the
  theme's (`--ua-notation-note`).
- **An unknown value** (written by hand, or coming from a newer
  version) is drawn with the default background, and `save()` returns
  it as is. `getNoteColor` returns it as is too.
- **Undo**: changing the color is a step of the history (Ctrl + Z,
  Ctrl + Y). The same color creates no step. Event: `changed`
  (`{ scope: 'graphics' }`), like any change of the drawing.
- **Selection**: the `selection` event gives the current color of each
  selected note (`couleur`, `null` for the default background).
- **Right click**: with notes in the selection, the menu offers
  "Couleur de la note"; its submenu gives "Par défaut" (default) and
  the eight hues. All the selected notes change in one step.
- **Copy-paste** keeps the color of the note.
- **Exports**: SVG and PNG draw the hue. The Open Group exchange keeps
  the note with its hue in its style
  (`<style><fillColor r g b /></style>`, after its `<label>`); an
  unknown value writes no style there.
- **Read-only**: the color is shown, `setNoteColor` is refused and the
  menu is greyed out.
- **Errors**: a refusal throws a `NoteColorError` (exported by the
  package) whose `code` is `couleur-inconnue` (neither an id of the
  palette nor `null`), `note-inconnue` (not a note of the displayed
  view), `lecture-seule` (read-only) or `aucun-modele` (no model).

## Model legend

A model can carry a **legend**: an ordered list of items
`{ id, libelle, couleur }` (id, label, color). Each element can be
marked by one or several items. The mark holds in **all the views**
where the element is drawn. Each view can show a **"Légende" box**
that lists the items.

```js
diagram.setLegend([
  { id: 'a', libelle: 'Groupe applicatif', couleur: '#2e7d32' },
  { id: 'acme', libelle: 'Périmètre Acme', couleur: '#1565c0' }
]);
diagram.setElementLegend('APP-LIBRAIRIE', [ 'a' ]);            // by key
diagram.setElementLegend({ viewElementId: 'N7' }, [ 'acme' ]); // generic element
diagram.getElementLegend('APP-LIBRAIRIE');                      // [ 'a' ]
diagram.countLegendMarks('a');      // elements that removing 'a' would unmark
diagram.setLegendShown(true);       // box in the displayed view
diagram.isLegendShown();            // true
```

**Saved format.** In the model, after the cultures:

```yaml
legende:
  items:
    - { id: a, libelle: Groupe applicatif, couleur: '#2e7d32' }
    - { id: acme, libelle: Périmètre Acme, couleur: '#1565c0' }
  elements:                 # by element key, the ids of its items
    APP-LIBRAIRIE: [ a ]
vues:
  - id: VUE-1
    noeuds:
      - { id: N7, generique: { type: application, archimate: ApplicationComponent, nom: Futur outil, legende: [ acme ] } }
```

and in the graphics, the place of the box of each view that has shown
it (top-left corner): `vues.<view>.legende: { x, y }`, plus
`masquee: true` (hidden) when it is hidden (the place is kept for the
next display; `masquee` only takes `true`). A view that never showed
the box has no `legende` key.

- **The mark is in the model**, never in the `data` of the object. An
  element is designated by its key; a generic element (without key) by
  `{ viewElementId }`, the id of its node in the displayed view, and
  carries its items in `generique.legende`. Relationships are not
  marked.
- **Without a legend, nothing changes**: a model without items is
  saved byte for byte as before. `legende` is only written when there
  is at least one item; `elements`, only when there is at least one
  mark. The keys of `elements` are sorted, and the ids of a mark follow
  the order of the items: `load(save())` then `save()` gives the same
  bytes.
- **Dots**: a marked element carries small round dots in the colors of
  its items, at the top left of the block (the pictogram is at the top
  right, the "not translated" mark at the bottom left). Up to 4 dots in
  a square; beyond, 3 dots then "+n". Each dot has a rim (so that a
  light color stays visible) and a tooltip with the label of its item;
  the one of "+n" lists the hidden items.
- **Box**: it lists the items (dot and label), under the title
  "Légende". Each view shows it or not, at its own place. Shown for the
  first time, it is placed to the right of the drawing, at the top (in
  an empty view: at the top left of the visible area). In edit mode, it
  moves with the mouse. **Hidden then shown again, it comes back to its
  place**: hiding keeps the place (`masquee: true`), save and reload
  included. The view scrolls so that it is visible. **A legend without
  items draws no box**, even in a view that shows it.
- **Not ArchiMate elements**: dots and box are neither selectable, nor
  taken by the lasso or "Select all", nor copied, nor counted in the
  exports, and the box has no property grid. A click on the box does
  not change the selection.
- **Removing an item removes its marks**, everywhere.
  `countLegendMarks(id)` gives beforehand the number of elements it
  marks (retained elements and generic elements of all views), so that
  the host can ask for confirmation.
- **An orphan mark** — to a key that is not a retained element (a
  relationship, a removed element) or to an absent item — is ignored
  when drawing and removed on save, without error.
- **Undo**: changing the items, marking an element, showing, hiding or
  moving the box are steps of the history (Ctrl + Z). A call that
  changes nothing emits nothing.
- **Events**: `legend-change` (`{ items, affichee }`: the items, and
  whether the displayed view shows the box) on every change, at load
  and at a view change. Items and marks emit `changed`
  (`{ scope: 'model' }`); showing, hiding or moving the box,
  `changed` (`{ scope: 'graphics' }`).
- **Labels**: the labels of the items are **not translated**; the host
  gives the ones it wants to see. The title of the box is "Légende".
- **Colors**: `#rrggbb` only. An empty or duplicate id, an empty label
  or an invalid color refuse the whole call.
- **Exports**: SVG and PNG show the dots and the box of the view when
  it shows it, within the frame of the image; the box is in the active
  layer of the canvas, like the rest of the drawing (class
  `ua-legende`), for a host that takes the SVG there itself. The Open
  Group exchange, Mermaid and PlantUML keep no trace of it.
- **Read-only**: dots and box are shown, nothing can be modified.
  `setLegendShown` stays allowed as a mere display: nothing is saved,
  no `changed`, only `legend-change`; the exports show what the screen
  shows.
- **Errors**: a refusal throws a `LegendError` (exported by the
  package) whose `code` is `legende-invalide` (not an array, item
  without id or label), `couleur-invalide`, `item-en-double`,
  `item-inconnu` (`setElementLegend` with an id outside the legend),
  `element-inconnu` (neither an element of the model nor a generic
  element of the displayed view), `lecture-seule` or `aucun-modele`.
  Without a model, `getLegend` returns `[]` and `isLegendShown`
  returns `false`.
- **Facade**: the same methods on `UrbanArchimateEditor`. The types
  `LegendItem`, `ModelLegend`, `LegendPlace`, `LegendTarget`,
  `LegendChangeEvent` and
  `NoteColor` are exported with the public types.

## Generic elements (mock-up)

A **generic element** is a typed box attached to **no object** of the
host: it is used to mock up a view before the real objects exist. A
**link drawn only** is a connection with no relationship behind it: a
relationship type and an optional label. Like notes and frames, they
only exist in the view: never in `elements`, `relationships`,
`documents` or `nouvellesRelations`.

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

- `generique.type` is the host type (the one the object would have),
  `generique.archimate` the ArchiMate type drawn, `generique.nom` the
  name shown (optional). A node carries exactly one of `element`,
  `note`, `cadre`, `generique`; a connection exactly one of
  `relationship`, `generique`. A model without generic elements loads
  and saves as before.
- A generic element nests and contains other elements like a real
  one. A relationship (`relationship`) cannot touch a generic element;
  a link drawn only does not touch a note or a frame.
- **Toolbox**: a tool that carries `generique: { type, archimate }`
  places a generic element of that type, named after the tool's
  `libelle`, **without calling** `drop` (its `cle` only identifies
  it). The host decides whether to offer these tools (for instance a
  "Maquette" group, one per type). The name is changed by double
  click, like a note.
- **Recognizable**: dashed outline and a "maquette" mark at the bottom
  right, in the drawing as in the SVG and PNG exports, in the theme
  colors (`--ua-notation-relation` for the mark).
- **Connect**: when at least one end is generic, the component calls
  `allowedGenericRelations(source, cible)` — each end is a `LinkEnd`
  `{ type, archimate, cle? }` (the `cle` only for an object) — then has
  the relationship type and an optional label chosen in the grid.
  Without this delegate, a generic element cannot be connected
  (message).
- **Attach to an object**: the grid of a generic element offers
  "Rattacher à un objet" (also `attachGeneric(nodeId)`). The component
  calls `attach(generique, context)`; the host has the object chosen
  in its own dialog and returns it like a drop (`DropResult`), or
  `null` to cancel. The object takes the place of the generic element
  — same node, same place, same size; its links and children stay.
  Refused, changing nothing, when the object is drawn as another
  ArchiMate type. Without this delegate, the button is greyed out.
- **Associate a link with a relationship**: on a link drawn only whose
  two ends are objects, the grid offers "Associer à une relation"
  (also `associateLink(connectionId)`): the usual connect window opens
  (`connect` delegate, or the new relationship form with
  `allowedRelations`); the chosen relationship replaces the link, with
  its path. A new relationship goes to `nouvellesRelations` like any
  drawn one.
- **Undo / redo** covers placing, renaming, drawing, attaching and
  associating (one step each).
- **Exports**: Mermaid and PlantUML show a generic element as an
  element of its type marked "maquette"; the Open Group exchange gives
  it an element of its type carrying the `maquette` property (`true`).
  A link drawn only is exported as a relationship of its type.

## Exports (urban-* standard)

The component does its own exports, following the standard "Export
of the urban-* web components" version 1 (docflow `globals`): one
method says what it can do, another one produces the file. A host
uses them without knowing anything of the component's internals.

```ts
getExportCapabilities(): Promise<ExportCapabilities>
exportDiagram(request: ExportRequest): Promise<ExportResult>
```

The `Export*` types and the `ExportError` class are exported by the
package. The same methods exist on the `UrbanArchimateEditor` facade.

| `format` | Genre | Version | Scope | Content |
|---|---|---|---|---|
| `svg` | `view` | `1.1` | one view | the drawing of the view, standalone SVG |
| `png` | `view` | `1.2` | one view | the same drawing, rasterised |
| `archimate-exchange` | `model` | `3.1` | the model | what `exportExchange()` returns |
| `mermaid` | `flowchart` | `11` (default), `10` | one view | styled Mermaid flowchart |
| `plantuml` | `archimate` | `1.2023+` | one view | PlantUML, standard ArchiMate library |

Options: `margin` (px, default 20, from 0 to 200) and `background`
(CSS color or `transparent`, default `#ffffff`) for `svg` and `png`;
`scale` (density, default 2, from 1 to 4) for `png`.

- **Static capabilities**: the answer depends neither on the model nor
  on the screen; it is available before any load, on an element never
  attached. The Python package publishes the same description in
  `static/export-capabilities.json` (served by `mount()`).
- **Independent of the display**: component visible, hidden
  (`visibility: hidden`, `display: none`), off screen, zero-sized or
  never put in the page — same file. The frame is computed from the
  model geometry, never from the displayed drawing.
- **Any view**: `view` names the view to export (absent: the displayed
  view). The displayed view does not change.
- **No side effect**: neither the model, the selection, the view nor
  the zoom change, and no event is emitted. Two identical calls return
  the same content, byte for byte.
- **Live state**: the export shows the drawing as it is, including
  what is not saved yet (placed or moved objects, drawn
  relationships).
- **Standalone SVG**: inline styles (no `var(--…)`), no external link,
  no interaction artefact, valid XML ids, relationship markers inside
  the file. The diagram font is not embedded in the SVG: the font
  stack ends with a generic family (`sans-serif`), used where the font
  is missing.
- **PNG**: rasterisation of the SVG in an off-page `<canvas>`. To keep
  the text font, the component embeds, for the rasterisation, the
  first font of the stack that the page provides (readable,
  same-origin stylesheets). Otherwise the text is rendered with the
  fallback family and the `EXPORT_FONT_FALLBACK` warning says so.
- **Mermaid and PlantUML**: what is exported is what the view shows
  (its nodes and connections), not the whole model; positions are not
  carried over (Mermaid and PlantUML lay out themselves). Mermaid:
  `flowchart LR`, one node per element (name, ArchiMate type as a
  subtitle), one class (`classDef`) per layer, one arrow per
  connection named by the relationship type, dotted for access,
  influence, association, realization and specialization; Mermaid 11
  gives one shape per kind (`@{ shape: … }`), Mermaid 10 the classic
  shapes. PlantUML: `!include <archimate/Archimate>`, one macro per
  type (`Technology_Service`, `Technology_Node`…), `Rel_<Type>` named
  by the relationship, directed access (`Rel_Access_r`, `_w`, `_rw`),
  junction `Junction_And` / `Junction_Or` (one-space label), a type
  without a macro exported as a generic `Grouping` (counted
  `generic`). In both: a frame — or a grouping with children —
  contains its children (`subgraph`, `Grouping … { … }`); other nested
  elements are exported next to their parent; a note is not exported
  and is counted; a node or connection that does not resolve is
  skipped and counted. In PlantUML, a double quote in a label becomes
  an apostrophe and a line break `\n`. This behavior follows the
  description of the export Ossie-studio made server side (Ossie
  tickets db06b8e6 and 410c205e); its reference files could not be
  read again for this version, so a difference in detail remains
  possible.
- **Counts**: `counts.exported` by category — `element`, `relation`,
  `lien` (line between a note and an element), `note`, `cadre`
  (frame) (and `generic` in PlantUML); for `archimate-exchange`:
  `element`, `relation`, `vue`. An
  empty view returns a valid file with the `EXPORT_EMPTY` warning.
- **File name**: slug of the model name, suffixed with the slug of the
  view when the model has several views (`boutique-cooperation.svg`).
- **Errors**: the promise is rejected with an `ExportError` whose
  `code` is `EXPORT_FORMAT_UNKNOWN`, `EXPORT_GENRE_UNKNOWN`,
  `EXPORT_VERSION_UNKNOWN`, `EXPORT_OPTION_INVALID`,
  `EXPORT_VIEW_UNKNOWN`, `EXPORT_NO_DOCUMENT` (no model loaded) or
  `EXPORT_FAILED`. An unknown value is refused, never replaced by the
  default.
- **Existing methods**: `exportExchange()` stays; the diagram's
  `saveSVG()` (`editor.getDiagram().saveSVG()`) returns the `svg`
  format of the displayed view — the same drawing.

## Output — saving

```ts
const { modele, graphique, nouvellesRelations } = editor.save();
```

- **`modele`**: the model **without the `data`** (paths only), ready
  to write — the `types` list, a hydration artefact, goes away.
- **`graphique`**: the content of the graphics file.
- **`nouvellesRelations`** (new relationships): the relationships
  drawn on the diagram that do not exist yet on the host side
  (complete objects, with `source`, `cible`, `proprietes`); the host
  creates the files and checks key uniqueness. They only enter
  `documents` once rehydrated by the host.

The component keeps the model **clean**: it does not return a document
none of whose objects is retained, nor a node pointing to a key that
is not retained.

## Basic ArchiMate attributes

Convention shared with Ossie-studio ("the attributes specific to
ArchiMate are stored with the ArchiMate values, the screen showing the
French labels"):

| ArchiMate type | Object property | Values | Displayed labels |
|---|---|---|---|
| `Access` | `proprietes.acces` | `Read`, `Write`, `ReadWrite` (absent = unspecified) | lecture, écriture, lecture-écriture |
| `Influence` | `proprietes.modificateur` | free text (`+`, `++`, `-`, …) | — |
| `Association` | `proprietes.dirigee` | `true` (absent = undirected) | dirigée |
| `Junction` | `proprietes.jonction` | `And`, `Or` (absent = `And`) | et, ou |

The host has a single `Junction` type; the component resolves the
attribute into an "and" junction (filled circle) or an "or" junction
(hollow circle), both when rendering and in the Open Group export
(`AndJunction` / `OrJunction`). In a rules block, the `junctionType`
key can say where to read the value (path `$.proprietes.jonction` or
literal); without a block, the object's `jonction` property is read
directly.

The property grid of a new relationship is built from the schema of
the type returned by the `allowedRelations` delegate (strings, numbers,
enumerations, booleans, required fields) and from these basic
attributes. An empty optional value is not sent.

## Other

- **Read-only**: `readOnly` option; no change possible and no change
  event emitted.
- **Events**: `changed` on every change (the host's "modified"
  indicator); `selection` on every selection change. Its detail
  carries the first selected element (`cle`, `viewElementId`, `kind` —
  `node`, `connection`, `note`, `cadre` (frame), or `null` when the
  selection is empty), the full list `elements` (one entry per
  selected element, in selection order, each with `cle` — absent for a
  note, a frame or a generic element —, `viewElementId`, `kind`,
  `generique: true` for a generic element or a link drawn only, and
  `couleur` for a note: the id of its color, or `null` for the default
  background — see "Note colors"), and `count`, the number of selected
  elements (`elements.length`). The fields of the first element also
  include its `couleur` when it is a note.
- **Relationship labels**: a connection whose relationship has a name
  shows it at the middle of the line; no name, no label. The schema of
  a relationship type can carry **`x-etiquettes`**, an ordered list
  that replaces this default label: each entry has a `valeur` (value:
  a path into the object such as `$.nom` or `$.proprietes.acces`, or a
  literal — a value that resolves empty is not shown) and an optional
  `couleur` (CSS color of the text; absent, the notation text color).
  The labels stack at the middle of the line, move with the mouse,
  follow the line, and their positions are saved in the graphics file:
  `connexions.<id>.libelle` (`{ position, dx, dy }` — `position`
  between 0 and 1 along the line) for the first one,
  `connexions.<id>.libelles` (same shapes, by rank `"1"`, `"2"`, …)
  for the next ones; a label never moved saves nothing. `updateObject`
  recomputes the texts; a label whose value was empty when the view
  was mounted appears the next time the view is opened. In read-only
  mode, the labels show at their saved positions.

  Each entry of `x-etiquettes` accepts four more optional keys.
  **`fond`** (background: a CSS color, same convention as `couleur`)
  draws a rectangle behind the text, fitted to the text with a small
  fixed inset chosen by the component — the rectangle is part of the
  label: clicking or dragging it is clicking or dragging the label.
  **`marge_haute`** and **`marge_basse`** (top and bottom margins:
  pixels, integers ≥ 0) are gaps **between edges** in the default
  stack. Labels stack by their real height (lines and background
  included): the first one is placed by its bottom edge above the
  line, the next ones edge to edge below it. A small base gap (3 px)
  separates the line from the nearest label on each side; the first
  label's `marge_basse` pushes it further up from the line (its
  `marge_haute` has no effect); below the line, the gap between two
  neighbours is the `marge_basse` of the upper one plus the
  `marge_haute` of the lower one. The default place of a label counts
  the heights and margins of all the labels before it in the list — a
  label not drawn (empty value) only counts its margins.
  **`largeur`** (width: pixels, 40 to 600) replaces the automatic wrap
  width (90 px) for every label of that rank: the text wraps at that
  width and the label is that wide. A label can also be widened or
  narrowed **with the mouse** (selection handles): that width wins
  over the type's, is saved with the position
  (`connexions.<id>.libelle.largeur` or `libelles.<rank>.largeur`) and
  disappears when the label is back at its default width. Margins and
  width only change the default place and shape: a label moved with
  the mouse keeps its saved position. An unreadable value (negative or
  non-numeric margin, empty `fond`, non-numeric `largeur`) counts as
  absent, and an out-of-range `largeur` is clamped into range, without
  refusing the model: checking the values is the host's job.

  **Recognizing the labels of a relation.** A relation label is never
  selected on its own: selecting it (click, Ctrl + click, Shift +
  click, lasso, end of a drag) selects its relation, like a click on
  the line, even when the label was moved far from its line. The
  property grid and the `selection` event therefore give the relation
  (`kind: 'connection'`). Every label of the selected relations, and
  only those, takes the selection outline (color `--ua-accent`) and
  comes to the foreground; the line is drawn bold (arrowheads keep
  their size).
  Hovering a relation (its line or one of its labels) shows a fainter
  preview: dashed outline, semi-bold line. Dragging a label still moves
  it, alone. At the end of a drag, on a label as on the line (segment,
  bendpoint), the relation becomes the selection, like a dragged
  element; if it was already selected, the whole selection stays. When a single relation is selected, each of its labels
  keeps its width handles. This highlight is display only: nothing is
  saved, no `changed`, nothing to undo, and it never shows in the SVG
  and PNG exports. It also works in read-only mode, where a selected
  element now gets the same outline as in edit mode.

- **Multiple selection**: Shift + click or Ctrl + click (Cmd + click
  on macOS) adds an element to the selection or removes it. The
  following gestures (move, align, remove from the view) apply to the
  whole selection.
- **Lasso**: Shift + drag, on the background or starting from an
  object (a frame around a tower of blocks, for instance), draws a
  selection box — the starting object does not move; on release,
  the objects it **fully** encloses are added to the selection — an
  object the box cuts through is not taken. A relationship is taken
  when the box encloses its whole line, or one of its labels (which
  selects its relationship); a block drawn inside another is taken on
  its own when enclosed. Dragging without Shift still scrolls the
  drawing. Works in read-only mode too.
- **Select all**: Ctrl + A (Cmd + A on macOS), while the focus is in
  the component, selects every object of the **displayed view** —
  elements, relationships, notes and frames; nothing of the other
  views. Relationship labels are not counted apart. `selection` is
  emitted once, with `count`. In a text field (label editing,
  property grid, host field), Ctrl + A keeps its effect on the text.
  Empty view: nothing, no event. Works in read-only mode too. The host
  has the same gesture through the `selectAll()` method.
- **Copy, paste**: Ctrl + C and Ctrl + V (Cmd + C, Cmd + V on macOS),
  while the focus is in the component, and the « Copier » and
  « Coller » entries of the right-click menu; see `copy()` and
  `paste()`. « Copier » is greyed out without a selection; « Coller »
  is greyed out when nothing was copied and in read-only mode, where
  Ctrl + V does nothing. Copy works in read-only mode. In a text
  field, Ctrl + C and Ctrl + V keep their effect on the text; with
  text selected, Ctrl + C copies that text.
- **Focus**: the focus is in the component when it is on the drawing
  or on one of its buttons (tabs, toolbox, zoom). A click in the
  component on something that takes no focus (the name of a view tab,
  a panel background) gives it to the drawing: after a tab change,
  Ctrl + V pastes right away, and Ctrl + Z undoes that paste. A click
  or a focus outside the component sends it no shortcut.
- **Right-click menu**: a right click on the drawing (on the
  background or on an object) opens the component's menu at the place
  of the click, instead of the browser's; it stays fully inside the
  window. It offers « Copier » (copy), « Coller » (paste) and « Tout
  sélectionner » (select all), each with its shortcut written next to
  it (« Ctrl + C », « ⌘ C » on macOS…); « Tout sélectionner » is
  greyed out on an empty view. Then come, after a line, the
  « Aligner » (align) submenu: « Aligner à gauche », « Centrer »,
  « Aligner à droite », a line, « Aligner en haut », « Aligner au
  milieu », « Aligner en bas », a line, « Distribuer
  horizontalement », « Distribuer verticalement » (see `align()` and
  `distribute()`). It opens on hovering or clicking « Aligner », and
  from the keyboard with the right arrow (the left arrow closes it);
  « Aligner » is greyed out with fewer than 2 selected blocks and in
  read-only mode, both « Distribuer » entries with fewer than 3. Right
  click on an object
  outside the selection: it becomes the selection before the menu
  opens; on an already selected object, or on the background, the
  selection stays. On macOS, Ctrl + click opens this menu and Cmd +
  click still adds to the selection. The menu closes on Escape, on a
  click elsewhere, when an entry is chosen, when the view changes or
  the drawing moves; arrow keys move between entries. The small
  context pad (connect, remove from the view) does not change. Works
  in read-only mode too.
- **Relationship creation delegated to the host**: with the optional
  `connect(cleSource, cleCible)` delegate, the connect gesture goes
  entirely to the host — the component opens no internal panel and
  does not consult `allowedRelations`. The host returns the
  relationships to place (`relations`: full data, existing ones with
  their `chemin` or new ones without `chemin`), and if needed the
  schemas (`schemasType`) and rules blocks (`regles`) of relationship
  types still unknown to the component. Each relationship is placed in
  the direction its `source` and `cible` give, even if opposite to the
  gesture; a relationship already placed between those nodes is not
  duplicated; `null` or an empty list cancels the gesture without
  placing or emitting anything. A relationship without `chemin` comes
  out in `SaveResult.nouvellesRelations`; an existing one never does.
  Without this delegate, the previous behavior stays
  (`allowedRelations` then the internal panel).

  **Link drawn only (mock-up)**: instead of `relations`, the host can
  return `generique: { type, archimate, nom? }` — its link type, the
  ArchiMate relationship type and an optional label. The component
  then draws a link drawn only between the two objects, **in the
  direction of the gesture**, like the links of the generic elements:
  same drawing, selected, one undo step, saved in the view
  (`connexions[]: { id, de, vers, generique }`), never in
  `nouvellesRelations`, exported as a relationship of its type
  (Mermaid, PlantUML). `schemasType` and `regles` are taken in as for
  relationships.

  ```js
  connect: async (cleSource, cleCible) =>
    ({ generique: { type: 'flux', archimate: 'Flow', nom: 'Envoie le panier' } })
  ```

  - **Exactly one of the two**: a non-empty `relations`, or
    `generique`. Both: nothing is placed and a warning is written to
    the console. Neither (`{}`): the same. `null` or `relations: []`
    without `generique` still cancel silently.
  - **ArchiMate type checked**: it must be a relationship the ArchiMate
    notation allows from the source to the target of the gesture (the
    same table the component applies to its connections). Otherwise
    nothing is placed and the toolbox message says so
    (`aucune relation « Access » n'est autorisée entre « A » et « B »`).
    A `generique` without `type` or `archimate` is refused the same way.
  - **"Associer à une relation"** (on a link drawn only) expects
    relationships: a `generique` is ignored there, with a warning, and
    the link stays as it is.
- **Accordion toolbox**: the component's `toolbox-accordeon` attribute
  (the editor's `toolboxAccordeon` option) collapses every group when
  a model is loaded and keeps at most one open at a time — opening one
  collapses the previous one, collapsing the open one leaves
  everything collapsed. When the host sends the groups again, the open
  group stays open if it still exists (same id); if it is gone,
  everything is collapsed, and a new group arrives collapsed. The text
  filter keeps its behavior. Without the setting, groups stay
  independent and expanded on load.
- **Toolbox kept up to date**: the context passed to the `toolbox`
  delegate carries, besides `pointDeVue` and `vueId`, the keys of the
  model's retained elements (`elements`) and those of the elements
  placed in the current view (`elementsVue`), from the live state of
  the drawing. The component asks for the toolbox again when that set
  changes (drop, removal, undo/redo, load, view change); a burst of
  changes is grouped into a single call (debounce of about 300 ms),
  and nothing is asked when the keys did not move. `refreshToolbox()`
  (on the element and the facade) forces the refresh immediately. The
  text filter, the armed tool and the collapsed state of the groups
  survive the refresh.
- **Updating a loaded object**: the host, the only source of the
  objects, passes the modified version through `updateObject(objet)`
  (on the `<urban-archimate>` element and on the facade). The full
  contract object replaces the data of the object with the same `cle`,
  and the drawing follows at once in every view (label, attributes and
  properties as the rules compute them), without reloading: current
  view, selection, zoom and position stay as they are. The update does
  not emit `changed` and changes neither the saved model nor the
  graphics (`save()` returns the same thing as before); it also works
  in read-only mode. The method refuses, with an error naming the key
  and without changing anything: an unknown or malformed key, a `type`
  different from the loaded one, a different `source` or `cible` for a
  relationship, and an update whose rules resolve another ArchiMate
  type (for example a junction that changes kind) — reload the model
  in that case.
- **Theme**: see below.

## Theme

The component's interface (toolbox, property grid, view tabs, drawing
surface, selection marks) follows the Ossie Studio identity,
"Cartographe" (`docs/identite-visuelle.md` in ossie-studio): IBM Plex
Sans / Mono, monospace lettering for short labels and identifiers,
sharp corners and one-pixel strokes, no shadow except on what floats,
a dot grid on the drawing surface, the active tab as a "station" on
its line, a single line color (teal). **The default values are those
of this identity**: with no setting at all, the component fits.

The **notation** follows the style of Ossie's diagrams ("Application"
view, raw graph): each element is a **white block** with a
`--border-strong` stroke and a semibold `--text` label, like Ossie's
blocks. The ArchiMate specification does not standardise colors (the
yellow / cyan / green fills are only a convention of its figures);
here the **layer** of an element is a **line**, in the subway-map
sense: a **4 px band on the left edge** and the **pictogram**, in the
color of the layer's line, taken from the palette of Ossie's `RailMap`
(Okabe-Ito, readable by color-blind people) while keeping the hue
family of the convention when possible:

| Layer | Line |
|---|---|
| Strategy | vermilion `#D55E00` |
| Business | orange `#E69F00` |
| Application | blue `#0072B2` |
| Technology, Physical | green `#009E73` |
| Implementation and migration | pink `#CC79A7` |
| Motivation | sky `#56B4E9` |
| Other (location, grouping) | slate `#4F626E` |

Relationships are slate strokes (`--muted`), stronger than Ossie's
links (`--border-strong`) because in ArchiMate the dashes and the
arrowhead carry the relationship type. The selection stays teal.

These colors are `--ua-notation-*` tokens, read **when the editor is
created** (they become the default style of the drawn elements): a
token change takes effect at the next load of the component. They are
written neither in the saved graphics nor in the Open Group export.

The **toolbox icons** are provided by the host. To keep them in the
same palette as the diagram, an inline SVG icon can point to the
tokens: it is rendered in the component's shadow DOM, where they are
defined — for example
`<rect … style="fill: var(--ua-notation-element); stroke: var(--ua-notation-trait)"/>`
followed by a band `style="fill: var(--ua-notation-metier)"`
(this is what the demonstration site does, `site/hote.ts`).

Every interface color is a `--ua-*` token; the host sets them on the
element (custom properties pierce the shadow DOM, and a host rule on
`urban-archimate { … }` wins over the default values).
`test/unit/theme.spec.js` refuses a hard-coded color, a token not
declared or not documented in the French contract, and a text /
background pair below the WCAG AA threshold.

| Token | Role | Ossie token |
|---|---|---|
| `--ua-police` | interface font | `--font-ui` |
| `--ua-police-mono` | monospace: labels, identifiers | `--mono` |
| `--ua-police-diagramme` | labels drawn in the diagram (read when the editor is created); default: `--ua-police` | — |
| `--ua-texte` | text | `--text` |
| `--ua-texte-secondaire` | secondary text, labels | `--muted` |
| `--ua-fond` | drawing surface background, neutral hover | `--bg` |
| `--ua-trame-point` | grid dots (`transparent`: no grid) | `--grid-dot` |
| `--ua-fond-panneau` | panels, fields | `--panel` |
| `--ua-fond-discret` | chips (viewpoint) | `--surface-muted` |
| `--ua-bordure` | strokes, tab line | `--border` |
| `--ua-bordure-forte` | borders of panels, fields, buttons | `--border-strong` |
| `--ua-accent` | line color: primary button, selection, active tab | `--primary` |
| `--ua-accent-survol` | primary button hover | `--primary-hover` |
| `--ua-accent-texte` | text on the accent | `--primary-fg` |
| `--ua-accent-fond` | background of a selected entry (armed tool) | `--chip-bg` |
| `--ua-accent-fond-texte` | text on that background | `--chip-fg` |
| `--ua-erreur` | error text | `--danger-fg` |
| `--ua-erreur-fond` | tinted error background | `--danger-bg` |
| `--ua-focus` | keyboard focus ring; default: `--ua-accent` | — |
| `--ua-rayon` | panel radius | `--radius` |
| `--ua-rayon-sm` | radius of buttons, fields, chips | `--radius-sm` |
| `--ua-ombre` | shadow of what floats (context pad, menus) | `--shadow` |
| `--ua-notation-strategie` | line of the Strategy layer (band, pictogram) | — |
| `--ua-notation-metier` | line of the Business layer | — |
| `--ua-notation-application` | line of the Application layer | — |
| `--ua-notation-technologie` | line of the Technology layer | — |
| `--ua-notation-physique` | line of the Physical layer | — |
| `--ua-notation-implementation` | line of the Implementation and migration layer | — |
| `--ua-notation-motivation` | line of the Motivation layer | — |
| `--ua-notation-autre` | line of the other elements (location, grouping) | `--muted` |
| `--ua-notation-element` | block background | `--panel` |
| `--ua-notation-note` | note background | `--panel` |
| `--ua-notation-trait` | stroke of blocks, frames, notes | `--border-strong` |
| `--ua-notation-relation` | relationships, their arrowheads, junctions | `--muted` |
| `--ua-notation-texte` | diagram labels | `--text` |
| `--ua-notation-fond` | hollow marks (open arrowheads, empty diamond, Or junction) | `--panel` |
| `--ua-notation-erreur` | name of an object reported in error (see "Objects in error"); default: `--ua-erreur` | `--danger-fg` |

The bridge to set in Ossie Studio (`frontend/src/styles.css`), so that
a change of Ossie's palette propagates to the component:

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
  /* notation: Ossie's blocks and strokes; the layer lines keep the
     RailMap palette (data colors, no token on the Ossie side) */
  --ua-notation-autre: var(--muted);
  --ua-notation-element: var(--panel);
  --ua-notation-note: var(--panel);
  --ua-notation-trait: var(--border-strong);
  --ua-notation-relation: var(--muted);
  --ua-notation-texte: var(--text);
  --ua-notation-fond: var(--panel);
}
```

The fonts are not bundled in the component: it uses those the page has
loaded (Ossie loads IBM Plex Sans 400/500/600/700 and Mono 400/500/600
through `@fontsource`, which covers the weights used here). The
demonstration site (`site/`) is dressed like an Ossie screen and sets
exactly this bridge.
