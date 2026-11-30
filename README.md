# urban-archimate

ArchiMate® diagram editor, delivered as a web component and built on
[diagram-js](https://github.com/bpmn-io/diagram-js), the diagram engine of the
[bpmn.io](https://bpmn.io) project.

`urban-archimate` is developed for [Ossie-studio] style hosts: the host owns
the objects, the types, the translation rules and the relationship rules; the
component renders and edits ArchiMate views of those objects. The component
never touches the disk — the host reads and writes the files.

## Origin

This repository incorporates and continues
[archimate-js](https://github.com/archimodel/archimate-js) by **Vincent
Boulet** (MIT license, version 0.0.4, last upstream commit November 2024). See
[NOTICE](./NOTICE) for the exact imported commit. What this repository does
with it:

- dependencies (diagram-js 12 → 15, moddle 5 → 8, …) raised to their current
  stable versions, with the breakages fixed;
- a modern build (Vite), linter (ESLint) and test suite (Vitest, running in a
  real Chromium) wired into GitHub Actions;
- the embedded relationship tables are exported to
  [`data/archimate-relationship-tables.json`](./data/archimate-relationship-tables.json)
  for the host's catalogue; the component itself will receive relationship
  rules from the host (see the backlog);
- upcoming: a YAML "hydrated model" contract with host delegates, a
  host-provided toolbox, a schema-driven property grid, a
  `<urban-archimate>` custom element published on PyPI as `urban-archimate`.

ArchiMate® is a registered trademark of The Open Group.

## Notation

The full ArchiMate 3.2 notation (every element of every layer,
junctions included, every relationship, notes, group frames, nesting)
is rendered by the component. Visual control:
[docs/captures/tous-elements.png](./docs/captures/tous-elements.png),
generated from
[examples/tous-elements](./examples/tous-elements/modele-hydrate.yaml)
by `node scripts/capture-examples.mjs`.

## Utilisation

Le composant est publié sur **PyPI** (paquet `urban-archimate`), qui
embarque le JS construit, les types TypeScript du contrat et le JSON
Schema du modèle hydraté :

```bash
pip install urban-archimate==x.y.z
```

```python
import urban_archimate
urban_archimate.mount(app, "/api/archimate")   # FastAPI / Starlette
```

```html
<script type="module" src="/api/archimate/urban-archimate.js"></script>
<urban-archimate></urban-archimate>
<script>
  const editeur = document.querySelector('urban-archimate');
  // connect (optionnel) prend tout le geste de liaison : l'hôte rend
  // les relations à poser, le composant n'ouvre aucun panneau interne
  editeur.delegates = { toolbox, drop, allowedRelations, connect };
  editeur.addEventListener('changed', (e) => ...);
  await editeur.loadModel(modeleHydrate);
  const { modele, graphique, nouvellesRelations } = editeur.save();
</script>
```

Styles isolés (shadow DOM), thème par variables CSS `--ua-*`, palette
de notation comprise (couleurs des couches, traits, libellés) : par
défaut, l'identité « Cartographe » d'Ossie Studio.
Contrat complet : [docs/contrat.md](./docs/contrat.md). La publication
PyPI est faite par la CI à chaque étiquette `vx.y.z` (versionnage
sémantique, [CHANGELOG](./CHANGELOG.md)) — configurer le dépôt comme
« trusted publisher » du projet PyPI, environnement `pypi`.

## Démonstration

Le dépôt embarque un **site de démonstration** (`site/`) : un hôte
statique dans un domaine neutre (une boutique en ligne) qui possède
les fichiers (un objet par fichier, types, règles, deux modèles et
leurs graphiques), hydrate un modèle, fournit la boîte à outils et
répond aux délégués de pose et de relations permises. Boutons :
lecture seule, affichage du modèle enregistré (sans `data`), du
graphique et des nouvelles relations tels que le composant les rend,
export Open Group.

```bash
npx vite --config site/vite.config.js   # développement
npm run build:site                      # construction (dist-site/)
```

Il est publié sur **GitHub Pages** par la CI (`.github/workflows/pages.yml`)
à chaque poussée sur `main` et à chaque version — activer Pages sur le
dépôt : Settings → Pages → Source « GitHub Actions ». Aperçus :
[docs/captures/site-demonstration.png](./docs/captures/site-demonstration.png),
[docs/captures/site-demonstration-couches.png](./docs/captures/site-demonstration-couches.png).

## Development

```bash
npm install
npm run lint     # eslint
npm test         # vitest: unit (node) + browser (chromium)
npm run build    # vite library build to dist/
```

Try the modeler locally:

```bash
npx vite        # then open http://localhost:5173/demo/
```

To regenerate the relationship tables export:

```bash
npx vite-node scripts/export-relationship-tables.mjs
```

## License

MIT — see [LICENSE](./LICENSE). Original archimate-js code
Copyright (c) 2022 Vincent Boulet, also MIT; attribution kept in
[NOTICE](./NOTICE). The bundled ArchiMate symbol font is licensed under the
SIL Open Font License 1.1 (see `vendor/archimate-font/LICENSE`).
