# urban-archimate (Python package)

ArchiMate® diagram editor as a web component (`<urban-archimate>`),
shipped in a Python package and served from FastAPI / Starlette.

Éditeur de diagrammes ArchiMate® en composant web
(`<urban-archimate>`), embarqué dans un paquet Python et servi depuis
FastAPI / Starlette.

```python
import urban_archimate

urban_archimate.mount(app, "/api/archimate")
```

```html
<script type="module" src="/api/archimate/urban-archimate.js"></script>
<urban-archimate></urban-archimate>
```

Served at the mount path / servis au chemin choisi:

- `urban-archimate.js` — the component / le composant;
- `types/` — TypeScript types of the contract / types TypeScript du contrat;
- `hydrated-model.schema.json` — JSON Schema of the hydrated model;
- `LICENSE`, `NOTICE`, `THIRD-PARTY-LICENSES.txt` — licenses / licences.

## License / Licence

MIT. The component bundles code from 25 third-party projects under
permissive licenses (MIT, ISC, BSD-3-Clause, Apache-2.0); their notices
ship in `THIRD-PARTY-LICENSES.txt`. / Le composant embarque le code de
25 projets tiers sous licence permissive ; leurs notices sont livrées
dans `THIRD-PARTY-LICENSES.txt`.

Documentation (contract, licenses — EN / FR):
<https://github.com/gaelgael5/urban-archimate>.

ArchiMate® is a registered trademark of The Open Group.
