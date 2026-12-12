import { describe, it, expect, afterEach } from 'vitest';

import '../../src/index.ts';
import { clearClip, readClip, writeClip } from '../../src/editor/clipboard.ts';

/**
 * Coller une vue garde le tracé des flèches et la place de leurs
 * étiquettes (ticket a92c2cf0).
 *
 * VUE-1 : A (60, 300, 150 × 60), B (400, 300, 400 × 60),
 * C (650, 60, 150 × 60), D (60, 60, 150 × 60).
 * - C1 A → B : part du haut de A au milieu (135, 300), monte en
 *   (135, 200), va en (450, 200), arrive sur le haut de B à 0,125
 *   (450, 300) ; deux étiquettes déplacées à la main ;
 * - C2 C → B : du bas de C à 0,4 (710, 120) au haut de B à 0,8
 *   (720, 300) ; deux étiquettes déplacées à la main ;
 * - C3 A → C : côté de départ reçu seul (droite, sans place) ;
 * - CG D → C : lien dessiné seul, de la droite de D à 0,25 (210, 75)
 *   à la gauche de C à 0,75 (650, 105).
 * VUE-2 : vide. VUE-3 : B seul, ailleurs et d'une autre taille.
 *
 * Le type de relation porte deux étiquettes : la clé, puis le nom.
 */
const CONNEXIONS_VUE_1 = {
  C1: {
    ancre_source: 'haut', place_source: 0.5,
    ancre_cible: 'haut', place_cible: 0.125,
    points: [ { x: 135, y: 200 }, { x: 450, y: 200 } ],
    libelle: { position: 0.5, dx: 0, dy: -15 },
    libelles: { 1: { position: 0.5, dx: 10, dy: 20 } }
  },
  C2: {
    ancre_source: 'bas', place_source: 0.4,
    ancre_cible: 'haut', place_cible: 0.8,
    libelle: { position: 0.5, dx: 40, dy: 0 },
    libelles: { 1: { position: 0.5, dx: 40, dy: 25 } }
  },
  C3: { ancre_source: 'droite' },
  CG: {
    ancre_source: 'droite', place_source: 0.25,
    ancre_cible: 'gauche', place_cible: 0.75
  }
};

function model() {
  const objet = (cle, nom) => ({
    chemin: `objets/${ cle }.yaml`,
    data: { cle, type: 'processus', nom }
  });
  const relation = (cle, source, cible, nom) => ({
    chemin: `objets/${ cle }.yaml`,
    data: { cle, type: 'flux', source, cible, nom }
  });

  return {
    id: 'MOD-COLLER-TRACE',
    nom: 'Coller le tracé',
    regles: { chemin: 'regles.yaml', data: { lang: 'fr', defaut: { name: '$.nom' } } },
    graphique: {
      chemin: 'graphique.yaml',
      data: {
        vues: {
          'VUE-1': {
            noeuds: {
              NA: { x: 60, y: 300, l: 150, h: 60 },
              NB: { x: 400, y: 300, l: 400, h: 60 },
              NC: { x: 650, y: 60, l: 150, h: 60 },
              ND: { x: 60, y: 60, l: 150, h: 60 }
            },
            connexions: structuredClone(CONNEXIONS_VUE_1)
          },
          'VUE-3': {
            noeuds: { NB3: { x: 100, y: 600, l: 300, h: 80 } }
          }
        }
      }
    },
    types: [
      { chemin: 'types/processus.schema.yaml',
        data: { title: 'Processus', 'x-archimate': 'BusinessProcess' } },
      { chemin: 'types/flux.schema.yaml',
        data: { title: 'Flux', 'x-archimate': 'Flow',
          'x-etiquettes': [ { valeur: '$.cle' }, { valeur: '$.nom' } ] } }
    ],
    documents: [
      objet('EL-A', 'Commande'),
      objet('EL-B', 'Paiement'),
      objet('EL-C', 'Livraison'),
      objet('EL-D', 'Relance'),
      relation('REL-AB', 'EL-A', 'EL-B', 'Déclenche'),
      relation('REL-CB', 'EL-C', 'EL-B', 'Alimente'),
      relation('REL-AC', 'EL-A', 'EL-C', 'Prévient')
    ],
    elements: [ 'EL-A', 'EL-B', 'EL-C', 'EL-D' ],
    relationships: [ 'REL-AB', 'REL-CB', 'REL-AC' ],
    vues: [
      {
        id: 'VUE-1', nom: 'Parcel',
        noeuds: [
          { id: 'NA', element: 'EL-A' },
          { id: 'NB', element: 'EL-B' },
          { id: 'NC', element: 'EL-C' },
          { id: 'ND', element: 'EL-D' }
        ],
        connexions: [
          { id: 'C1', relationship: 'REL-AB', de: 'NA', vers: 'NB' },
          { id: 'C2', relationship: 'REL-CB', de: 'NC', vers: 'NB' },
          { id: 'C3', relationship: 'REL-AC', de: 'NA', vers: 'NC' },
          { id: 'CG', de: 'ND', vers: 'NC',
            generique: { type: 'declenchement', archimate: 'Triggering', nom: 'puis' } }
        ]
      },
      { id: 'VUE-2', nom: 'Copie' },
      { id: 'VUE-3', nom: 'Ailleurs', noeuds: [ { id: 'NB3', element: 'EL-B' } ] }
    ]
  };
}

/** Les lignes de VUE-1, par clé (le lien dessiné seul : « lien »). */
const LIGNES = [ 'REL-AB', 'REL-CB', 'REL-AC', 'lien' ];

const elements = [];

afterEach(() => {
  while (elements.length) {
    elements.pop().remove();
  }

  clearClip();
});

async function shown(input = model(), options) {
  const element = document.createElement('urban-archimate');
  element.setAttribute('style', 'display:block;width:1200px;height:800px');

  document.body.appendChild(element);
  elements.push(element);

  await element.loadModel(input, options);

  return element;
}

const diagramOf = (element) => element.editor.getDiagram();
const registryOf = (element) => diagramOf(element).get('elementRegistry');
const svgOf = (element) => diagramOf(element).get('canvas')._svg;

/** La ligne dessinée d'une clé de relation, ou le lien dessiné seul. */
const lineOf = (element, cle) => registryOf(element).filter((shape) =>
  shape.waypoints && shape.businessObject &&
  (cle === 'lien' ? !!shape.businessObject.hostGeneric : shape.businessObject.hostKey === cle))[ 0 ];

const nodeOf = (element, cle) => registryOf(element).filter((shape) =>
  !shape.waypoints && !shape.labelTarget && shape.businessObject &&
  shape.businessObject.hostKey === cle)[ 0 ];

const pointsOf = (element, cle) =>
  lineOf(element, cle).waypoints.map((point) => ({ x: point.x, y: point.y }));

/** Centre de chaque étiquette de la ligne, par rang. */
function labelsOf(element, cle) {
  const line = lineOf(element, cle);
  const centres = {};

  for (const label of registryOf(element).filter((shape) => shape.labelTarget === line)) {
    centres[ label.uaRang ] = { x: label.x + label.width / 2, y: label.y + label.height / 2 };
  }

  return centres;
}

/** La géométrie enregistrée de chaque ligne d'une vue, par clé. */
function geometriesOf(saved, vueId) {
  const vue = saved.modele.vues.find((candidate) => candidate.id === vueId);
  const connexions = (saved.graphique.vues[ vueId ] || {}).connexions || {};
  const result = {};

  for (const connexion of vue.connexions || []) {
    result[ connexion.generique ? 'lien' : connexion.relationship ] =
      connexions[ connexion.id ] || {};
  }

  return result;
}

/** Le modèle d'entrée relu après un enregistrement (ce que fait l'hôte). */
function reloaded(saved) {
  const input = model();
  input.vues = saved.modele.vues;
  input.graphique.data = saved.graphique;
  return input;
}

const shifted = (point, delta) => ({ x: point.x + delta.x, y: point.y + delta.y });

function expectNear(point, expected, tolerance = 1) {
  expect(Math.abs(point.x - expected.x)).toBeLessThanOrEqual(tolerance);
  expect(Math.abs(point.y - expected.y)).toBeLessThanOrEqual(tolerance);
}

function expectPath(points, expected, tolerance = 1) {
  expect(points).toHaveLength(expected.length);
  points.forEach((point, index) => expectNear(point, expected[ index ], tolerance));
}

function expectLabels(centres, expected, tolerance = 2) {
  expect(Object.keys(centres).sort()).toEqual(Object.keys(expected).sort());

  for (const rang of Object.keys(expected)) {
    expectNear(centres[ rang ], expected[ rang ], tolerance);
  }
}

/** Les côtés, places et coudes d'une géométrie enregistrée. */
function traceOf(geometry) {
  const trace = {};

  for (const key of [ 'ancre_source', 'place_source', 'ancre_cible', 'place_cible', 'points' ]) {
    if (geometry[ key ] !== undefined) {
      trace[ key ] = geometry[ key ];
    }
  }

  return trace;
}

/** Ce que dessine VUE-1 : tracés et étiquettes de chaque ligne. */
function drawing(element) {
  return Object.fromEntries(LIGNES.map((cle) => [ cle, {
    points: pointsOf(element, cle),
    labels: labelsOf(element, cle)
  } ]));
}

/** Copie toute la vue affichée (même chose que Ctrl + A, Ctrl + C). */
function copyAll(element) {
  element.selectAll();
  element.copy();
}

/** A shortcut on the drawing, focused as after a click. */
function press(element, key) {
  diagramOf(element).get('canvas').focus();

  svgOf(element).dispatchEvent(new KeyboardEvent('keydown', {
    key, bubbles: true, cancelable: true, ctrlKey: true
  }));
}

function nextPaste(element) {
  return new Promise((resolve) => {
    element.addEventListener('paste', (event) => resolve(event.detail), { once: true });
  });
}

/** Glisse la sélection en tenant le bloc de `cle`, comme à la souris. */
function dragSelection(element, cle, by) {
  const diagram = diagramOf(element);
  const dragging = diagram.get('dragging');
  const gfx = registryOf(element).getGraphics(nodeOf(element, cle));
  const box = gfx.getBoundingClientRect();
  const scale = diagram.get('canvas').viewbox().scale;

  const at = (dx, dy, type = 'mousemove') => new MouseEvent(type, {
    clientX: box.left + box.width / 2 + dx * scale,
    clientY: box.top + box.height / 2 + dy * scale,
    button: 0, bubbles: true, composed: true
  });

  dragging.setOptions({ manual: true });
  gfx.dispatchEvent(at(0, 0, 'mousedown'));
  dragging.move(at(by.x / 2, by.y / 2));
  dragging.move(at(by.x, by.y));
  dragging.end();
}

describe('coller une vue garde le tracé de ses flèches (a92c2cf0)', () => {

  it('critères 1 et 2 : chaque relation collée a les mêmes côtés et places, et ses coudes décalés du déplacement du groupe', async () => {
    const element = await shown();
    const original = geometriesOf(element.save(), 'VUE-1');
    const before = drawing(element);

    copyAll(element);
    await element.setCurrentVue('VUE-2');

    // le groupe commence en (60, 60) : il va en (400, 160)
    const delta = { x: 340, y: 100 };
    await element.paste({ x: 400, y: 160 });

    const pasted = geometriesOf(element.save(), 'VUE-2');

    for (const cle of [ 'REL-AB', 'REL-CB', 'REL-AC' ]) {
      const expected = traceOf(original[ cle ]);

      if (expected.points) {
        expected.points = expected.points.map((point) => shifted(point, delta));
      }

      expect(traceOf(pasted[ cle ])).toEqual(expected);
      expectPath(pointsOf(element, cle),
        before[ cle ].points.map((point) => shifted(point, delta)));
    }

    // le côté reçu seul (sans place) suit aussi
    expect(traceOf(pasted[ 'REL-AC' ])).toEqual({ ancre_source: 'droite' });
  });

  it('critère 3 : un lien dessiné seul garde ses côtés et ses places', async () => {
    const element = await shown();
    const before = drawing(element);

    copyAll(element);
    await element.setCurrentVue('VUE-2');
    await element.paste({ x: 400, y: 160 });

    expect(traceOf(geometriesOf(element.save(), 'VUE-2').lien)).toEqual({
      ancre_source: 'droite', place_source: 0.25,
      ancre_cible: 'gauche', place_cible: 0.75
    });
    expectPath(pointsOf(element, 'lien'),
      before.lien.points.map((point) => shifted(point, { x: 340, y: 100 })));
  });

  it('critère 4 : deux étiquettes par flèche, à la même place par rapport à leur flèche ; puis identiques après save() et loadModel()', async () => {
    const element = await shown();
    const before = drawing(element);

    copyAll(element);
    await element.setCurrentVue('VUE-2');
    await element.paste({ x: 400, y: 160 });

    const delta = { x: 340, y: 100 };
    const pasted = drawing(element);

    for (const cle of [ 'REL-AB', 'REL-CB' ]) {
      expect(Object.keys(before[ cle ].labels)).toEqual([ '0', '1' ]);
      expectLabels(pasted[ cle ].labels, Object.fromEntries(
        Object.entries(before[ cle ].labels).map(([ rang, centre ]) => [ rang, shifted(centre, delta) ])));
    }

    const saved = element.save();
    const geometries = geometriesOf(saved, 'VUE-2');

    expect(geometries[ 'REL-AB' ].libelle).toEqual(CONNEXIONS_VUE_1.C1.libelle);
    expect(geometries[ 'REL-AB' ].libelles).toEqual(CONNEXIONS_VUE_1.C1.libelles);
    expect(geometries[ 'REL-CB' ].libelle).toEqual(CONNEXIONS_VUE_1.C2.libelle);
    expect(geometries[ 'REL-CB' ].libelles).toEqual(CONNEXIONS_VUE_1.C2.libelles);

    await element.loadModel(reloaded(saved), { vue: 'VUE-2' });

    for (const cle of LIGNES) {
      expectPath(pointsOf(element, cle), pasted[ cle ].points);
      expectLabels(labelsOf(element, cle), pasted[ cle ].labels);
    }

    expect(element.save().graphique).toEqual(saved.graphique);
  });

  it('critère 5 : B déjà dans la vue ailleurs, et d\'une autre taille : le côté et la place des bouts sur B sont gardés', async () => {
    const element = await shown();

    copyAll(element);
    await element.setCurrentVue('VUE-3');

    // C arrive au-dessus de B (100, 600, 300 × 80)
    await element.paste({ x: 0, y: 0 });

    const report = geometriesOf(element.save(), 'VUE-3');

    expect(report[ 'REL-CB' ]).toMatchObject({
      ancre_source: 'bas', place_source: 0.4,
      ancre_cible: 'haut', place_cible: 0.8
    });
    expect(report[ 'REL-AB' ]).toMatchObject({ ancre_cible: 'haut', place_cible: 0.125 });

    // dessinés sur le haut de B, à 0,8 et à 0,125 de sa largeur
    const points = pointsOf(element, 'REL-CB');
    expectNear(points[ points.length - 1 ], { x: 100 + 0.8 * 300, y: 600 });

    const ab = pointsOf(element, 'REL-AB');
    expectNear(ab[ ab.length - 1 ], { x: 100 + 0.125 * 300, y: 600 });
  });

  it('critère 6 : un presse-papiers d\'une version plus ancienne (sans côtés ni places) se colle comme avant', async () => {
    const element = await shown();

    copyAll(element);

    const clip = readClip();
    for (const line of [ ...clip.relations, ...clip.links ]) {
      delete line.ends;
      delete line.sides;
    }
    writeClip(clip);

    await element.setCurrentVue('VUE-2');
    const report = await element.paste({ x: 400, y: 160 });

    expect(report.placed).toEqual(expect.arrayContaining([ 'REL-AB', 'REL-CB', 'REL-AC' ]));

    const pasted = geometriesOf(element.save(), 'VUE-2');

    // les coudes suivent le groupe ; les bouts vont vers le centre des blocs
    expect(traceOf(pasted[ 'REL-AB' ])).toEqual({
      points: [ { x: 475, y: 300 }, { x: 790, y: 300 } ]
    });
    expect(traceOf(pasted[ 'REL-CB' ])).toEqual({});
    expect(traceOf(pasted.lien)).toEqual({});
  });

  it('critère 7 : au clavier, Ctrl + V au pointeur, puis save() et loadModel() : la vue collée reste la même', async () => {
    const element = await shown();
    const before = drawing(element);

    press(element, 'a');
    press(element, 'c');
    await element.setCurrentVue('VUE-2');

    const host = element.shadowRoot.querySelector('.ua-canvas');
    const rect = host.getBoundingClientRect();

    host.dispatchEvent(new PointerEvent('pointermove', {
      bubbles: true, clientX: rect.left + 350, clientY: rect.top + 70
    }));

    const pasted = nextPaste(element);
    press(element, 'v');
    await pasted;

    // le déplacement du groupe : celui de D, son coin haut gauche
    const d = nodeOf(element, 'EL-D');
    const delta = { x: d.x - 60, y: d.y - 60 };

    const after = drawing(element);

    for (const cle of LIGNES) {
      expectPath(after[ cle ].points, before[ cle ].points.map((point) => shifted(point, delta)));
      expectLabels(after[ cle ].labels, Object.fromEntries(
        Object.entries(before[ cle ].labels).map(([ rang, centre ]) => [ rang, shifted(centre, delta) ])));
    }

    const saved = element.save();
    const again = await shown(reloaded(saved), { vue: 'VUE-2' });

    for (const cle of LIGNES) {
      expectPath(pointsOf(again, cle), after[ cle ].points);
      expectLabels(labelsOf(again, cle), after[ cle ].labels);
    }

    expect(again.save().graphique).toEqual(saved.graphique);
  });
});

describe('déplacer un groupe garde la place enregistrée des étiquettes (a92c2cf0)', () => {

  it('tout sélectionner puis glisser à la souris : la géométrie enregistrée des étiquettes ne change pas ; rechargées au même endroit', async () => {
    const element = await shown();
    const before = drawing(element);
    const original = element.save();

    element.selectAll();
    dragSelection(element, 'EL-A', { x: -290, y: 40 });

    const a = nodeOf(element, 'EL-A');
    const delta = { x: a.x - 60, y: a.y - 300 };
    expect(Math.abs(delta.x + 290)).toBeLessThanOrEqual(1);

    const moved = drawing(element);

    for (const cle of [ 'REL-AB', 'REL-CB' ]) {
      expectLabels(moved[ cle ].labels, Object.fromEntries(
        Object.entries(before[ cle ].labels).map(([ rang, centre ]) => [ rang, shifted(centre, delta) ])));
    }

    const saved = element.save();
    const geometries = saved.graphique.vues[ 'VUE-1' ].connexions;

    for (const id of [ 'C1', 'C2' ]) {
      expect(geometries[ id ].libelle).toEqual(CONNEXIONS_VUE_1[ id ].libelle);
      expect(geometries[ id ].libelles).toEqual(CONNEXIONS_VUE_1[ id ].libelles);
    }

    await element.loadModel(reloaded(saved), { vue: 'VUE-1' });

    for (const cle of LIGNES) {
      expectLabels(labelsOf(element, cle), moved[ cle ].labels);
    }

    // un autre glissé, puis annuler : le fichier redevient le même
    element.selectAll();
    dragSelection(element, 'EL-A', { x: 120, y: 0 });
    diagramOf(element).get('commandStack').undo();

    expect(element.save().graphique).toEqual(saved.graphique);

    // seuls les blocs et les coudes ont bougé depuis le chargement
    const ends = (connexions) => Object.fromEntries(Object.entries(connexions)
      .map(([ id, geometry ]) => [ id, { ...geometry, points: undefined } ]));

    expect(ends(saved.graphique.vues[ 'VUE-1' ].connexions))
      .toEqual(ends(original.graphique.vues[ 'VUE-1' ].connexions));
  });

  it('le cas du ticket : coller, glisser le groupe collé (il reste sélectionné), enregistrer, recharger : les étiquettes ne sautent pas', async () => {
    const element = await shown();

    copyAll(element);
    await element.setCurrentVue('VUE-2');
    await element.paste({ x: 400, y: 160 });

    dragSelection(element, 'EL-A', { x: -290, y: 0 });

    const moved = drawing(element);
    const saved = element.save();
    const geometries = geometriesOf(saved, 'VUE-2');

    expect(geometries[ 'REL-AB' ].libelle).toEqual(CONNEXIONS_VUE_1.C1.libelle);
    expect(geometries[ 'REL-AB' ].libelles).toEqual(CONNEXIONS_VUE_1.C1.libelles);
    expect(geometries[ 'REL-CB' ].libelle).toEqual(CONNEXIONS_VUE_1.C2.libelle);
    expect(geometries[ 'REL-CB' ].libelles).toEqual(CONNEXIONS_VUE_1.C2.libelles);

    const again = await shown(reloaded(saved), { vue: 'VUE-2' });

    for (const cle of LIGNES) {
      expectPath(pointsOf(again, cle), moved[ cle ].points);
      expectLabels(labelsOf(again, cle), moved[ cle ].labels);
    }
  });
});
