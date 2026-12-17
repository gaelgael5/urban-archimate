# urban-archimate

> Version française : [README.fr.md](./README.fr.md)

ArchiMate® diagram editor, delivered as a web component
(`<urban-archimate>`) and built on
[diagram-js](https://github.com/bpmn-io/diagram-js), the diagram engine
of the [bpmn.io](https://bpmn.io) project.

The component is made for hosts such as Ossie-studio: **the host owns
the objects**, their types, the translation rules and the relationship
rules; the component renders and edits ArchiMate views of those
objects. It never touches the disk — the host reads and writes the
files.

## What it does

- Renders the full **ArchiMate 3.2** notation: every element of every
  layer, junctions, every relationship, notes, group frames, nesting
  ([visual check](./docs/captures/tous-elements.png)).
- Loads a **hydrated YAML model** (objects, types, rules, graphics)
  and returns, on save, the model without data, the graphics file and
  the relationships drawn by the user.
- **Toolbox provided by the host**, filled with the real objects of
  its cartography; drag and drop or click to place.
- **Relationship rules from the host**: a forbidden connection is
  refused; the host can take over the whole connect gesture, and
  return either relationships or a link drawn only (mock-up,
  `ConnectResult.generique`). See the
  [contract](./docs/contract.md#delegates-functions-provided-by-the-host).
- **Property grid** driven by the type schema (or hidden, so the host
  plugs in its own).
- **Several views** per model, with tabs; configurable **labels on
  relationships** (values, colors, background, margins, width),
  easy to recognize: clicking a label selects its relationship, and the
  selected relationship highlights all its labels.
- **Exports done by the component** (urban-* export standard): SVG and
  PNG of a view, Mermaid and PlantUML of a view, Open Group exchange
  format (XSD 3.1) of the model — even when the component is hidden or
  was never put in the page.
- **Search and selection driven by the host**: `search(texte)`
  returns the objects of the diagram whose name contains the text,
  `select(cle)` selects one (opening its view when needed). With the
  `search` delegate, the host takes over the result, e.g. to filter on
  the properties of related objects.
- **Select all**: Ctrl + A (⌘ A on Mac) or the component's right-click
  menu select every object of the displayed view; `selectAll()` does
  the same for the host.
- **Copy and paste between views**, and between models of the same
  page: Ctrl + C / Ctrl + V (⌘ on Mac), the right-click menu, or
  `copy()` / `paste()`. A paste places **the same objects** (same
  keys), never duplicates, as one undoable operation. With the `paste`
  delegate, the host decides what may be placed in the target view
  (viewpoint, deleted objects) and gives the current data. **Without
  it, a paste places only the objects already loaded in the model,
  with no viewpoint check.**
- **Generic elements (mock-up)**: a typed box attached to no object,
  dashed and marked "maquette" (also in the image exports), to draw a
  view before the real objects exist; links drawn only between them.
  Later, the grid attaches a generic element to an object chosen by
  the host (same place, its links stay) and associates a drawn link
  with a real relationship.
- **Cultures of a model**: elements and relationships can carry one
  label per language (`cultures`, `culture_affichee`, `libelles`), kept
  in the model only — the name of the objects does not change. The
  drawing, the search and the exports follow the displayed culture; an
  object without a label in that culture keeps its original name, in
  italics with a small "not translated" mark (absent from the exports,
  and removed by the `no-untranslated-mark` attribute for a diagram
  shown to readers). The host does the input in its grid (`setCultures`,
  `setDisplayedCulture`, `setLabel`, `getLabels`, `countLabels`,
  `culture-change` event). See the
  [contract](./docs/contract.md#cultures-of-a-model).

  **Rule of the configured labels (`x-etiquettes`)**, to apply as is
  by a host that redoes the text exports (Mermaid, PlantUML): the translated label replaces **every label whose value is the name of
  the object** (path `$.nom`), and only those. Labels that show other
  properties do not change. Without `x-etiquettes`, the translated label
  replaces the default label (the name). In the text exports,
  the name of an element or a relationship is replaced by its label in
  the displayed culture when it has one.
- **Objects in error**: the host reports objects by key
  (`setObjectsInError`); their name is drawn in red — the text only,
  in the image exports too —, never saved and without any event. See
  the [contract](./docs/contract.md#objects-in-error).
- **Relationship style**: the host imposes the line by relationship
  type (`setRelationStyles`): pattern, color, width; the arrowhead
  takes the color. In the image exports too, never saved. See the
  [contract](./docs/contract.md#relationship-style).
- **Note colors**: a note takes a background from a palette of eight
  light hues (`getNoteColors`, `setNoteColor`, right-click menu),
  saved in the graphics by id, kept by copy-paste and the exports. See
  the [contract](./docs/contract.md#note-colors).
- **Model legend**: the model carries ordered items
  `{ id, libelle, couleur }` (`setLegend`); the host marks elements
  with them (`setElementLegend`, by key or `{ viewElementId }` for a
  generic element), in every view. Marked elements carry colored dots
  with a tooltip; each view can show a movable "Légende" box, which
  keeps its place when hidden then shown again (`setLegendShown`,
  `legend-change` event). The item labels are given
  by the host and **not translated**. See the
  [contract](./docs/contract.md#model-legend).
- Read-only mode, theme through CSS variables (`--ua-*`).

## Install and use

The component is published on **PyPI** (package `urban-archimate`). It
ships the built JS, the TypeScript types of the contract, the JSON
Schema of the hydrated model and the license notices.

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
  const editor = document.querySelector('urban-archimate');
  // connect (optional) takes the whole connect gesture: the host returns
  // the relationships to place, or a link drawn only ({ generique }),
  // the component opens no internal panel
  editor.delegates = { toolbox, drop, allowedRelations, connect };
  editor.addEventListener('changed', (e) => { /* mark as modified */ });
  editor.addEventListener('selection', (e) => { /* e.detail.elements */ });
  await editor.loadModel(hydratedModel);
  const { modele, graphique, nouvellesRelations } = editor.save();
</script>
```

Attributes: `read-only`, `no-properties` (hide the built-in property
grid), `toolbox-accordeon` (one toolbox group open at a time). Styles
are isolated (shadow DOM); by default the component wears the
"Cartographe" identity of Ossie Studio.

## Documentation

| Topic | English | Français |
|---|---|---|
| Component contract (model, delegates, element, events, theme) | [docs/contract.md](./docs/contract.md) | [docs/contrat.md](./docs/contrat.md) |
| Licenses of the component and of everything it uses | [docs/licenses.md](./docs/licenses.md) | [docs/licences.md](./docs/licences.md) |
| Changes per version | [CHANGELOG.md](./CHANGELOG.md) (French) | [CHANGELOG.md](./CHANGELOG.md) |

The TypeScript types are authoritative:
[`src/contract/types.ts`](./src/contract/types.ts).

## Demonstration

The repository holds a **demonstration site** (`site/`): a static host
in a neutral domain (an online shop) that owns the files (one object
per file, types, rules, two models and their graphics), hydrates a
model, provides the toolbox and answers the delegates. Buttons:
read-only, display of the saved model, the graphics and the new
relationships as the component returns them, Open Group export.

It is published on **GitHub Pages** by the CI on every push to `main`:
<https://gaelgael5.github.io/urban-archimate/>.

```bash
npx vite --config site/vite.config.js   # development
npm run build:site                      # build (dist-site/)
```

## Development

```bash
npm install
npm run lint        # eslint
npm run typecheck   # tsc
npm test            # vitest: unit (node) + browser (real Chromium)
npm run build       # library build to dist/ + THIRD-PARTY-LICENSES.txt
npm run build:python  # assembles the Python package
```

PyPI publishing is done by the CI on every `vX.Y.Z` tag (semantic
versioning). The repository is a "trusted publisher" of the PyPI
project, environment `pypi`.

## Origin

This repository incorporates and continues
[archimate-js](https://github.com/archimodel/archimate-js) by
**Vincent Boulet** (MIT license, version 0.0.4, last upstream commit in
November 2024). See [NOTICE](./NOTICE) for the exact imported commit.
The dependencies were raised to their current versions (diagram-js 12 →
15, moddle 5 → 8…), and the component contract, toolbox, property
grid, web component and tests were added.

## License

**MIT** — see [LICENSE](./LICENSE).

`urban-archimate.js` bundles code from 25 third-party projects, all
under permissive licenses (MIT, ISC, BSD-3-Clause, Apache-2.0): their
full notices are in [THIRD-PARTY-LICENSES.txt](./THIRD-PARTY-LICENSES.txt),
shipped with the package. The summary of every license, and what it
requires, is in [docs/licenses.md](./docs/licenses.md).

ArchiMate® is a registered trademark of The Open Group.
