# Licenses

> Version française : [licences.md](./licences.md)

A summary of the licenses of urban-archimate and of everything it
uses, up to date for version 0.10.0. It is an informative summary, not
legal advice: when in doubt, the license texts prevail (`LICENSE`,
`NOTICE` and `THIRD-PARTY-LICENSES.txt`).

## In short

- **urban-archimate is licensed under the MIT License.**
- Everything the component bundles is under a **permissive** license
  (MIT, ISC, BSD-3-Clause, Apache-2.0). No copyleft license (GPL,
  LGPL, MPL…) in what is shipped.
- You may use it, modify it, redistribute it and include it in
  commercial or proprietary software.
- The one practical obligation: **keep the license notices with the
  code**. The package ships them itself: `LICENSE`, `NOTICE` and
  `THIRD-PARTY-LICENSES.txt`.
- ArchiMate® is a registered trademark of The Open Group.

## 1. The component's license

**MIT**, © 2026 black beard (file [`LICENSE`](../LICENSE)).

| Allowed | Required | Excluded |
|---|---|---|
| Use, copy, modify, merge, publish, distribute, sublicense, sell | Keep the copyright notice and the license text in every copy | Any warranty: the software is provided "as is" |

**Origin of the code.** urban-archimate incorporates and continues
[`archimate-js`](https://github.com/archimodel/archimate-js) by
Vincent Boulet (MIT, © 2022), version 0.0.4, commit `9c73897`. That
code lives in `lib/`. The attribution is kept in
[`NOTICE`](../NOTICE).

**ArchiMate trademark.** ArchiMate® is a registered trademark of The
Open Group. The relationship tables
(`data/archimate-relationship-tables.json`) come from archimate-js,
which built them from the ArchiMate 3.2 specification.

## 2. What the shipped package contains

The Python package `urban-archimate` (PyPI) contains:

- `urban-archimate.js`, the built component, and its sourcemap;
- the TypeScript types of the contract and the JSON Schema of the
  hydrated model;
- `LICENSE`, `NOTICE` and `THIRD-PARTY-LICENSES.txt`;
- the Python module `urban_archimate` (function `mount`).

`urban-archimate.js` bundles code from **25 third-party projects**.
The list comes from the bundle's sourcemap: it is what is actually
shipped, not just what is declared.

| Project | Version | License | Copyright holder | Role |
|---|---|---|---|---|
| `archimate-js` | 0.0.4 | MIT | Vincent Boulet | original code of the component (`lib/`) |
| `diagram-js` | 15.30.1 | MIT | Camunda Services GmbH | diagram engine |
| `diagram-js-direct-editing` | 3.6.0 | MIT | camunda Services GmbH | in-place label editing |
| `didi` | 12.0.0 | MIT | Vojta Jína | dependency injection (via diagram-js) |
| `min-dash` | 5.1.0 | MIT | camunda Services GmbH | utilities |
| `min-dom` | 5.3.0 | MIT | Nico Rehwaldt | DOM utilities |
| `domify` | 3.0.0 | MIT | TJ Holowaychuk | DOM creation (via min-dom) |
| `tiny-svg` | 4.1.4 | MIT | Nico Rehwaldt | SVG handling |
| `path-intersection` | 4.2.1 | MIT | camunda Services GmbH | path intersections (via diagram-js) |
| `preact` | 10.29.8 | MIT | Jason Miller | menu UI (via diagram-js) |
| `htm` | 3.1.1 | **Apache-2.0** | Google Inc. | UI templates (via diagram-js) |
| `clsx` | 2.1.1 | MIT | Luke Edwards | CSS classes (via diagram-js) |
| `inherits-browser` | 0.1.0 | **ISC** | Nico Rehwaldt, Isaac Z. Schlueter | class inheritance |
| `ids` | 3.0.2 | MIT | camunda Services GmbH | identifier generation |
| `moddle` | 8.2.1 | MIT | Camunda Services GmbH | ArchiMate metamodel |
| `moddle-xml` | 12.3.2 | MIT | Camunda Services GmbH | XML (Open Group export) |
| `saxen` | 11.2.0 | MIT | Vopilovskii Konstantin | XML parsing (via moddle-xml) |
| `object-refs` | 0.4.0 | MIT | camunda Services GmbH | bidirectional references |
| `ajv` | 8.20.0 | MIT | Evgeny Poberezkin | JSON Schema validation of the model |
| `fast-deep-equal` | 3.1.3 | MIT | Evgeny Poberezkin | comparison (via ajv) |
| `fast-uri` | 3.1.9 | **BSD-3-Clause** | Gary Court, The Fastify team | URI parsing (via ajv) |
| `json-schema-traverse` | 1.0.0 | MIT | Evgeny Poberezkin | schema traversal (via ajv) |
| `js-yaml` | 5.5.0 | MIT | Vitaly Puzrin | YAML reading |
| `hex-and-rgba` | 2.0.0 | MIT | BananaAcid | color conversion |
| `css.escape` | 1.5.1 | MIT | Mathias Bynens | CSS escaping |

Breakdown: 22 MIT, 1 ISC, 1 BSD-3-Clause, 1 Apache-2.0.

## 3. What each license requires

| License | Projects | What to do when redistributing |
|---|---|---|
| MIT | 22 | Keep the copyright notice and the license text. |
| ISC | `inherits-browser` | Same as MIT. |
| BSD-3-Clause | `fast-uri` | Same as MIT, and do not use the authors' names to promote a derived product without their consent. |
| Apache-2.0 | `htm` | Provide a copy of the license, keep the attribution notices, mark modified files (we do not modify htm), reproduce its NOTICE file if it has one (htm has none). Apache-2.0 also grants a patent license. |

Special case: the NOTICE file of `path-intersection` states that its
code derives from Snap.svg (Apache-2.0, © 2013 Adobe Systems). That
NOTICE is reproduced.

These obligations are met by:

- `THIRD-PARTY-LICENSES.txt`, which holds the full text of each
  license and each NOTICE;
- a banner at the top of `urban-archimate.js`, which points to that
  file when the JS travels on its own.

## 4. Python dependencies

| Package | License | Role |
|---|---|---|
| `starlette` | BSD-3-Clause | the only declared dependency, for `mount()` |
| `anyio` | MIT | dependency of starlette |
| `idna` | BSD-3-Clause | dependency of anyio |
| `typing_extensions` | PSF-2.0 | dependency of anyio, depending on the Python version |

These packages are installed by pip on the host side. They are not
bundled into our package, so their notices travel with them. Versions
seen in December 2026: starlette 1.10.0, anyio 4.16.0, idna 3.20,
typing_extensions 4.16.0.

## 5. What is not shipped

### The archimate-font font

`vendor/archimate-font` (OFL-1.1, Vincent Boulet) is only used by the
legacy `demo/` page, through `assets/archimate-js.css`. The component
draws its pictograms as SVG and does not bundle this font. It is not
in the PyPI package.

### Development tools

| Tool | License | Use |
|---|---|---|
| `vite`, `vite-node` | MIT | build |
| `vitest`, `@vitest/browser-playwright` | MIT | tests |
| `playwright` | Apache-2.0 | test browser |
| `typescript` | Apache-2.0 | typing |
| `eslint`, `@eslint/js`, `typescript-eslint`, `globals` | MIT | lint |
| `@types/js-yaml` | MIT | types |
| `react`, `react-dom` | MIT | integration test in a React host |
| `mermaid`, `mermaid10` (Mermaid 11 and 10) | MIT | tests: render the Mermaid exports with the real Mermaid |
| `@fontsource/ibm-plex-sans`, `@fontsource/ibm-plex-mono` | OFL-1.1 | fonts of the demonstration site |

The full installed tree has 339 packages: 250 MIT, 40 ISC,
20 Apache-2.0, 10 BSD-3-Clause, 6 BSD-2-Clause, 3 OFL-1.1, 3 MPL-2.0,
2 BlueOak-1.0.0, 1 PSF-2.0, 1 Unlicense, 1 "MPL-2.0 or Apache-2.0"
(`dompurify`), 1 EPL-2.0 (`elkjs`), and `khroma`, with no license
field but under MIT according to its license file. The weak copyleft
licenses are all in tools: `lightningcss` (MPL-2.0, an internal Vite
tool during the build), `elkjs` (EPL-2.0) and `dompurify` (MPL-2.0 or
Apache-2.0, at your choice), pulled by Mermaid for the tests. None of
this code is bundled: it imposes nothing on the shipped package.

### CI

The GitHub Actions of the CI (code checkout, Node, Python, Pages, PyPI
publishing) run on GitHub. They are not redistributed.

## 6. The demonstration site

The site published on GitHub Pages redistributes the component and the
**IBM Plex Sans** and **IBM Plex Mono** fonts (OFL-1.1, © IBM Corp.).
The OFL allows using, embedding and redistributing these fonts with
software, provided they are not sold on their own and their license is
kept. The site publishes `THIRD-PARTY-LICENSES.txt` (the component's
notices and the fonts' license), linked from the page footer.

## 7. Compatibility

All these licenses are permissive and compatible with the component's
MIT License. A host, open source or proprietary (Ossie-studio or any
other), can include urban-archimate with no constraint on its own
code.

One condition: if it redistributes `urban-archimate.js`, it keeps
`LICENSE`, `NOTICE` and `THIRD-PARTY-LICENSES.txt` next to it. The
Python module already serves them at the same place as the JS
(`<path>/THIRD-PARTY-LICENSES.txt`).

## 8. How this summary stays up to date

- `THIRD-PARTY-LICENSES.txt` is generated by
  `scripts/third-party-licenses.mjs` on every `npm run build`, from
  the bundle's sourcemap.
- The CI fails if the committed file no longer matches the bundle.
- The build fails if a bundled project is not named in this summary
  (in English and in French).
- To add a dependency: run `npm run build`, complete the table of
  section 2 in both languages, commit the regenerated file.

## 9. History

Versions **0.1.0 to 0.2.4** were published on PyPI without these
notices: the wheel held no `LICENSE`, no `NOTICE` and no third-party
texts, and the bundle kept no trace of them. This is fixed from
**0.3.0** on: using at least that version is recommended.
