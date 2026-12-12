import { describe, it, expect, afterEach } from 'vitest';

import '../../src/index.ts';

/**
 * La place du bout d'une flèche le long d'un côté (ticket b59e8c9e) :
 * enregistrée quand on l'a placée à la main, relue au chargement.
 *
 * NA (0, 200, 150 × 60) → NB (400, 0, 150 × 60), dans deux vues. Sans
 * place, la ligne va du centre de NA vers le centre de NB : elle sort
 * de NA par le haut en (135, 200) et entre dans NB par le bas en
 * (415, 60).
 */
function model({ connexions = {} } = {}) {
  const objet = (cle, nom) => ({
    chemin: `objets/${ cle }.yaml`,
    data: { cle, type: 'processus', nom }
  });

  const noeuds = {
    NA: { x: 0, y: 200, l: 150, h: 60 },
    NB: { x: 400, y: 0, l: 150, h: 60 }
  };

  const vue = (id) => ({
    id, nom: id,
    noeuds: [ { id: 'NA', element: 'EL-A' }, { id: 'NB', element: 'EL-B' } ],
    connexions: [ { id: 'C1', relationship: 'REL-AB', de: 'NA', vers: 'NB' } ]
  });

  return {
    id: 'MOD-BOUTS',
    nom: 'Bouts de flèches',
    regles: { chemin: 'regles.yaml', data: { lang: 'fr', defaut: { name: '$.nom' } } },
    graphique: {
      chemin: 'graphique.yaml',
      data: {
        vues: {
          'VUE-1': { noeuds, connexions: connexions[ 'VUE-1' ] || {} },
          'VUE-2': { noeuds, connexions: connexions[ 'VUE-2' ] || {} }
        }
      }
    },
    types: [
      { chemin: 'types/processus.schema.yaml',
        data: { title: 'Processus', 'x-archimate': 'BusinessProcess' } },
      { chemin: 'types/flux.schema.yaml',
        data: { title: 'Flux', 'x-archimate': 'Flow' } }
    ],
    documents: [
      objet('EL-A', 'Commande'),
      objet('EL-B', 'Paiement'),
      { chemin: 'objets/rel-ab.yaml',
        data: { cle: 'REL-AB', type: 'flux', source: 'EL-A', cible: 'EL-B' } }
    ],
    elements: [ 'EL-A', 'EL-B' ],
    relationships: [ 'REL-AB' ],
    vues: [ vue('VUE-1'), vue('VUE-2') ]
  };
}

const elements = [];

afterEach(() => {
  while (elements.length) {
    elements.pop().remove();
  }
});

async function shown({ readOnly = false, input = model(), options } = {}) {
  const element = document.createElement('urban-archimate');
  element.setAttribute('style', 'display:block;width:1200px;height:800px');

  if (readOnly) {
    element.setAttribute('read-only', '');
  }

  document.body.appendChild(element);
  elements.push(element);

  const result = await element.loadModel(input, options);

  return { element, warnings: result.warnings };
}

const diagramOf = (element) => element.editor.getDiagram();
const registryOf = (element) => diagramOf(element).get('elementRegistry');
const modelingOf = (element) => diagramOf(element).get('modeling');

const lineOf = (element) => registryOf(element).filter((shape) =>
  shape.waypoints && shape.businessObject.hostKey === 'REL-AB')[ 0 ];

const nodeOf = (element, cle) => registryOf(element).filter((shape) =>
  !shape.waypoints && !shape.labelTarget && shape.businessObject.hostKey === cle)[ 0 ];

const start = (line) => line.waypoints[ 0 ];
const end = (line) => line.waypoints[ line.waypoints.length - 1 ];

/** Within a pixel: diagram-js rounds the docking points. */
function expectNear(point, expected) {
  expect(Math.abs(point.x - expected.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(point.y - expected.y)).toBeLessThanOrEqual(1);
}

/** What the end drag does on drop: reconnect on the same block, at the pointer. */
function dragEnd(element, pointer) {
  const line = lineOf(element);
  modelingOf(element).reconnectEnd(line, line.target, pointer);
}

const connexionOf = (element, vueId = 'VUE-1') =>
  element.save().graphique.vues[ vueId ].connexions.C1;

/** The input model with the graphics as saved. */
function reloaded(element) {
  const input = model();
  input.graphique.data = element.save().graphique;
  return input;
}

describe('bout de flèche placé le long d\'un côté (b59e8c9e)', () => {

  it('glissé le long du côté : save() rend son côté et sa place, l\'autre bout rien', async () => {
    const { element } = await shown();

    expectNear(end(lineOf(element)), { x: 415, y: 60 });
    expect(connexionOf(element)).toEqual({});

    // the pointer drops inside NB, near its bottom side
    dragEnd(element, { x: 500, y: 55 });

    const docking = end(lineOf(element));
    expect(docking.y).toBe(60);
    expect(docking.x).toBeGreaterThan(480);

    const connexion = connexionOf(element);
    expect(connexion.ancre_cible).toBe('bas');
    expect(connexion.place_cible).toBeCloseTo((docking.x - 400) / 150, 3);

    // the source end still follows the line toward the center of NA
    expect(connexion.ancre_source).toBeUndefined();
    expect(connexion.place_source).toBeUndefined();

    // the same arrow in the other view is untouched
    expect(connexionOf(element, 'VUE-2')).toEqual({});
  });

  it('rechargé, le bout est au même endroit, et se réenregistre à l\'identique', async () => {
    const { element } = await shown();
    dragEnd(element, { x: 500, y: 55 });

    const placed = { ...end(lineOf(element)) };
    const saved = element.save().graphique;

    const { element: again } = await shown({ input: reloaded(element) });

    expectNear(end(lineOf(again)), placed);
    expect(again.save().graphique).toEqual(saved);
  });

  it('les deux bouts placés : dessinés là où le fichier les met', async () => {
    const input = model({ connexions: { 'VUE-1': { C1: {
      ancre_source: 'droite', place_source: 0.25,
      ancre_cible: 'gauche', place_cible: 0.75
    } } } });

    const { element } = await shown({ input });

    const line = lineOf(element);
    expectNear(start(line), { x: 150, y: 215 });
    expectNear(end(line), { x: 400, y: 45 });

    expect(connexionOf(element)).toEqual({
      ancre_source: 'droite', place_source: 0.25,
      ancre_cible: 'gauche', place_cible: 0.75
    });
  });

  it('dans une vue qui n\'est plus affichée aussi', async () => {
    const { element } = await shown();
    dragEnd(element, { x: 500, y: 55 });

    const placed = { ...end(lineOf(element)) };
    const placeVue1 = connexionOf(element).place_cible;

    await element.editor.setCurrentVue('VUE-2');

    // VUE-1 is not drawn any more: its place is still saved
    expect(connexionOf(element).place_cible).toBe(placeVue1);
    expect(connexionOf(element, 'VUE-2')).toEqual({});

    // placed in VUE-2 too, elsewhere
    dragEnd(element, { x: 430, y: 55 });
    const placeVue2 = connexionOf(element, 'VUE-2').place_cible;
    expect(placeVue2).toBeLessThan(placeVue1);

    await element.editor.setCurrentVue('VUE-1');
    expectNear(end(lineOf(element)), placed);
    expect(connexionOf(element).place_cible).toBe(placeVue1);
    expect(connexionOf(element, 'VUE-2').place_cible).toBe(placeVue2);
  });

  it('annuler le glissement : le fichier redevient celui chargé', async () => {
    const { element } = await shown();
    const before = element.save().graphique;

    dragEnd(element, { x: 500, y: 55 });
    expect(connexionOf(element).place_cible).toBeDefined();

    diagramOf(element).get('commandStack').undo();

    expectNear(end(lineOf(element)), { x: 415, y: 60 });
    expect(element.save().graphique).toEqual(before);

    diagramOf(element).get('commandStack').redo();
    expect(connexionOf(element).ancre_cible).toBe('bas');
  });

  it('déplacer une boîte : un bout jamais placé n\'enregistre rien, un bout placé garde sa place', async () => {
    const { element } = await shown();

    modelingOf(element).moveShape(nodeOf(element, 'EL-B'), { x: 60, y: 20 });
    expect(connexionOf(element)).toEqual({});

    dragEnd(element, { x: 520, y: 75 });
    const placed = connexionOf(element);

    // the placed end goes along with its block, at the same place
    modelingOf(element).moveShape(nodeOf(element, 'EL-B'), { x: -100, y: 30 });
    expect(connexionOf(element)).toEqual(placed);

    // moving the other block turns the line around the end's anchor
    // (diagram-js): the end may slide along its side, the file follows
    modelingOf(element).moveShape(nodeOf(element, 'EL-A'), { x: 0, y: 40 });

    const target = nodeOf(element, 'EL-B');
    const docking = end(lineOf(element));
    const connexion = connexionOf(element);

    expect(connexion.ancre_cible).toBe('bas');
    expect(docking.y).toBe(target.y + target.height);
    expect(connexion.place_cible).toBeCloseTo((docking.x - target.x) / target.width, 3);
  });

  it('un graphique sans place (côté seul) se dessine comme avant et se réenregistre à l\'identique', async () => {
    const input = model({ connexions: { 'VUE-1': { C1: {
      ancre_source: 'droite', ancre_cible: 'gauche'
    } } } });

    const { element } = await shown({ input });

    // the side alone does not move the ends: center to center
    expectNear(start(lineOf(element)), { x: 135, y: 200 });
    expectNear(end(lineOf(element)), { x: 415, y: 60 });

    expect(connexionOf(element)).toEqual({ ancre_source: 'droite', ancre_cible: 'gauche' });
  });

  it('en lecture seule, le bout est dessiné à sa place', async () => {
    const input = model({ connexions: { 'VUE-1': { C1: {
      ancre_cible: 'gauche', place_cible: 0.75
    } } } });

    const { element } = await shown({ input, readOnly: true });

    expectNear(end(lineOf(element)), { x: 400, y: 45 });
  });
});

describe('loadModel(modele, { vue }) : la vue à ouvrir (b59e8c9e)', () => {

  it('ouvre directement la vue demandée', async () => {
    const opened = [];
    const element = document.createElement('urban-archimate');
    element.setAttribute('style', 'display:block;width:1200px;height:800px');
    document.body.appendChild(element);
    elements.push(element);

    // the first view is never drawn on the way
    diagramOf(element).get('eventBus').on('import.render.complete', () => {
      const line = registryOf(element).filter((shape) => shape.waypoints)[ 0 ];
      opened.push(line && line.businessObject.$parent.hostVueId);
    });

    const { warnings } = await element.loadModel(model(), { vue: 'VUE-2' });

    expect(warnings).toEqual([]);
    expect(element.editor.currentVue.id).toBe('VUE-2');
    expect(lineOf(element).businessObject.$parent.hostVueId).toBe('VUE-2');
    expect(opened).not.toContain('VUE-1');
  });

  it('une vue inconnue ouvre la première, avec un avertissement', async () => {
    const { element, warnings } = await shown({ options: { vue: 'VUE-9' } });

    expect(element.editor.currentVue.id).toBe('VUE-1');
    expect(warnings.map((w) => w.code)).toEqual([ 'vue-a-ouvrir-inconnue' ]);
  });
});
