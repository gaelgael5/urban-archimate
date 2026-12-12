import { describe, it, expect, afterEach } from 'vitest';

import '../../src/index.ts';

/**
 * Lasso (Maj + glisser) et sous-menu « Aligner » du clic droit.
 *
 * VUE-1 :
 * - A (100, 100, 150 × 60), B (300, 180, 100 × 40), C (500, 60, 200 × 80),
 *   D (800, 140, 120 × 60) ; la relation A → B porte son nom ;
 * - P (100, 400, 500 × 220), avec Q (150, 450, 100 × 50) et
 *   R (350, 500, 120 × 60) dessinés dedans.
 */
function model() {
  const objet = (cle, nom) => ({
    chemin: `objets/${ cle }.yaml`,
    data: { cle, type: 'processus', nom }
  });

  return {
    id: 'MOD-ALIGNER',
    nom: 'Aligner',
    regles: { chemin: 'regles.yaml', data: { lang: 'fr', defaut: { name: '$.nom' } } },
    graphique: {
      chemin: 'graphique.yaml',
      data: {
        vues: {
          'VUE-1': {
            noeuds: {
              NA: { x: 100, y: 100, l: 150, h: 60 },
              NB: { x: 300, y: 180, l: 100, h: 40 },
              NC: { x: 500, y: 60, l: 200, h: 80 },
              ND: { x: 800, y: 140, l: 120, h: 60 },
              NP: { x: 100, y: 400, l: 500, h: 220 },
              NQ: { x: 150, y: 450, l: 100, h: 50 },
              NR: { x: 350, y: 500, l: 120, h: 60 }
            }
          }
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
      objet('EL-C', 'Livraison'),
      objet('EL-D', 'Facture'),
      objet('EL-P', 'Plateforme'),
      objet('EL-Q', 'Service'),
      objet('EL-R', 'Stock'),
      { chemin: 'objets/REL-AB.yaml',
        data: { cle: 'REL-AB', type: 'flux', source: 'EL-A', cible: 'EL-B', nom: 'Déclenche' } }
    ],
    elements: [ 'EL-A', 'EL-B', 'EL-C', 'EL-D', 'EL-P', 'EL-Q', 'EL-R' ],
    relationships: [ 'REL-AB' ],
    vues: [
      {
        id: 'VUE-1', nom: 'Vue 1',
        noeuds: [
          { id: 'NA', element: 'EL-A' },
          { id: 'NB', element: 'EL-B' },
          { id: 'NC', element: 'EL-C' },
          { id: 'ND', element: 'EL-D' },
          { id: 'NP', element: 'EL-P', enfants: [
            { id: 'NQ', element: 'EL-Q' },
            { id: 'NR', element: 'EL-R' }
          ] }
        ],
        connexions: [ { id: 'C1', relationship: 'REL-AB', de: 'NA', vers: 'NB' } ]
      }
    ]
  };
}

const elements = [];

afterEach(() => {
  while (elements.length) {
    elements.pop().remove();
  }
});

async function shown({ readOnly = false } = {}) {
  const element = document.createElement('urban-archimate');
  element.setAttribute('style', 'display:block;width:1200px;height:800px');

  if (readOnly) {
    element.setAttribute('read-only', '');
  }

  document.body.appendChild(element);
  elements.push(element);

  await element.loadModel(model());

  return element;
}

const diagramOf = (element) => element.editor.getDiagram();
const registryOf = (element) => diagramOf(element).get('elementRegistry');
const selectionOf = (element) => diagramOf(element).get('selection');
const svgOf = (element) => diagramOf(element).get('canvas')._svg;
const menuOf = (element) => element.shadowRoot.querySelector('.ua-context-menu:not(.ua-context-submenu)');
const submenuOf = (element) => element.shadowRoot.querySelector('.ua-context-submenu');
const entryOf = (element, id) =>
  element.shadowRoot.querySelector(`.ua-context-menu [data-entry="${ id }"]`);

const nodeOf = (element, cle) => registryOf(element).filter((shape) =>
  !shape.waypoints && !shape.labelTarget && shape.businessObject &&
  shape.businessObject.hostKey === cle)[ 0 ];

const lineOf = (element, cle) => registryOf(element).filter((shape) =>
  shape.waypoints && shape.businessObject && shape.businessObject.hostKey === cle)[ 0 ];

const boxOf = (element, cle) => {
  const node = nodeOf(element, cle);
  return { x: node.x, y: node.y, width: node.width, height: node.height };
};

const selectedKeys = (element) => selectionOf(element).get()
  .map((shape) => shape.businessObject.hostKey).sort();

function select(element, cles) {
  selectionOf(element).select(cles.map((cle) => nodeOf(element, cle)));
}

/** Where a point of the drawing is on screen. */
function toScreen(element, point) {
  const canvas = diagramOf(element).get('canvas');
  const viewbox = canvas.viewbox();
  const rect = svgOf(element).getBoundingClientRect();

  return {
    clientX: rect.left + (point.x - viewbox.x) * viewbox.scale,
    clientY: rect.top + (point.y - viewbox.y) * viewbox.scale
  };
}

/**
 * Maj + glisser d'un point à un autre (coordonnées du dessin), sur le
 * fond, ou en partant de `startOn`.
 */
function lasso(element, from, to, startOn = null) {
  const dragging = diagramOf(element).get('dragging');
  dragging.setOptions({ manual: true });

  const event = (point, type = 'mousemove') => new MouseEvent(type, {
    ...toScreen(element, point), shiftKey: true, button: 0, bubbles: true, composed: true
  });

  const target = startOn ? registryOf(element).getGraphics(startOn) : svgOf(element);
  target.dispatchEvent(event(from, 'mousedown'));
  dragging.move(event({ x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }));
  dragging.move(event(to));
  dragging.end();
}

function rightClick(element) {
  svgOf(element).dispatchEvent(new MouseEvent('contextmenu', {
    bubbles: true, cancelable: true, composed: true, button: 2, clientX: 300, clientY: 300
  }));
}

function key(name) {
  window.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }));
}

describe('lasso : Maj + glisser sur le fond', () => {

  it('sélectionne les blocs entourés en entier, pas ceux que le cadre coupe', async () => {
    const element = await shown();

    // entoure A et B ; coupe C (qui commence en x = 500)
    lasso(element, { x: 90, y: 50 }, { x: 600, y: 230 });

    expect(selectedKeys(element)).toEqual([ 'EL-A', 'EL-B', 'REL-AB' ]);
  });

  it('une étiquette entourée sélectionne sa relation ; un cadre trop petit ne prend rien', async () => {
    const element = await shown();
    const label = registryOf(element).filter((shape) => shape.labelTarget === lineOf(element, 'REL-AB'))[ 0 ];

    expect(label).toBeTruthy();

    lasso(element,
      { x: label.x - 5, y: label.y - 5 },
      { x: label.x + label.width + 5, y: label.y + label.height + 5 });

    expect(selectedKeys(element)).toEqual([ 'REL-AB' ]);

    selectionOf(element).select([]);
    lasso(element, { x: 110, y: 110 }, { x: 120, y: 120 });

    expect(selectedKeys(element)).toEqual([]);
  });

  it('ajoute à la sélection en cours (Maj), comme Maj + clic', async () => {
    const element = await shown();

    select(element, [ 'EL-D' ]);
    lasso(element, { x: 490, y: 50 }, { x: 710, y: 150 });

    expect(selectedKeys(element)).toEqual([ 'EL-C', 'EL-D' ]);
  });

  it('en partant d\'un bloc : le lasso aussi, le bloc ne bouge pas', async () => {
    const element = await shown();

    // part du milieu de P, entoure Q et R
    lasso(element, { x: 140, y: 440 }, { x: 480, y: 570 }, nodeOf(element, 'EL-P'));

    expect(selectedKeys(element)).toEqual([ 'EL-Q', 'EL-R' ]);
    expect(boxOf(element, 'EL-P')).toEqual({ x: 100, y: 400, width: 500, height: 220 });
  });

  it('un bloc dessiné dans un autre : pris s\'il est entouré, même sans son parent', async () => {
    const element = await shown();

    lasso(element, { x: 140, y: 440 }, { x: 260, y: 510 });

    expect(selectedKeys(element)).toEqual([ 'EL-Q' ]);
  });

  it('la touche L ne fait rien (seul Maj + glisser dessine le lasso)', async () => {
    const element = await shown();

    diagramOf(element).get('canvas').focus();
    const event = new KeyboardEvent('keydown', { key: 'l', bubbles: true, cancelable: true });
    svgOf(element).dispatchEvent(event);

    expect(diagramOf(element).get('lassoTool').isActive()).toBeFalsy();
    expect(diagramOf(element).get('editorActions').isRegistered('lassoTool')).toBe(false);
    expect(event.defaultPrevented).toBe(false);
  });

  it('marche aussi en lecture seule', async () => {
    const element = await shown({ readOnly: true });

    lasso(element, { x: 90, y: 50 }, { x: 410, y: 230 });

    expect(selectedKeys(element)).toEqual([ 'EL-A', 'EL-B', 'REL-AB' ]);
  });
});

describe('aligner et distribuer', () => {

  it('les six alignements de A, B, C : bords extérieurs, ou milieu de la sélection', async () => {
    const element = await shown();
    const expected = {
      left: { x: [ 100, 100, 100 ] },
      right: { x: [ 550, 600, 500 ] },
      center: { x: [ 325, 350, 300 ] },
      top: { y: [ 60, 60, 60 ] },
      bottom: { y: [ 160, 180, 140 ] },
      middle: { y: [ 110, 120, 100 ] }
    };

    for (const [ type, positions ] of Object.entries(expected)) {
      select(element, [ 'EL-A', 'EL-B', 'EL-C' ]);
      const before = [ 'EL-A', 'EL-B', 'EL-C' ].map((cle) => boxOf(element, cle));

      expect(element.align(type)).toBeGreaterThan(0);

      const after = [ 'EL-A', 'EL-B', 'EL-C' ].map((cle) => boxOf(element, cle));
      const [ axis, other ] = positions.x ? [ 'x', 'y' ] : [ 'y', 'x' ];

      expect(after.map((box) => box[ axis ])).toEqual(positions[ axis ]);
      expect(after.map((box) => box[ other ])).toEqual(before.map((box) => box[ other ]));

      diagramOf(element).get('commandStack').undo();
      expect([ 'EL-A', 'EL-B', 'EL-C' ].map((cle) => boxOf(element, cle))).toEqual(before);
    }
  });

  it('une seule opération : une annulation, un changed ; la sélection reste ; la flèche suit', async () => {
    const element = await shown();
    const changes = [];
    element.addEventListener('changed', (event) => changes.push(event.detail));

    select(element, [ 'EL-A', 'EL-B', 'EL-C' ]);
    const end = () => lineOf(element, 'REL-AB').waypoints.at(-1);
    const before = { ...end() };

    // C est déjà en haut : seuls A et B bougent
    expect(element.align('top')).toBe(2);
    expect(changes).toHaveLength(1);
    expect(selectedKeys(element)).toEqual([ 'EL-A', 'EL-B', 'EL-C' ]);
    expect(end().y).not.toBe(before.y);

    diagramOf(element).get('commandStack').undo();
    expect(boxOf(element, 'EL-A').y).toBe(100);
    expect(boxOf(element, 'EL-C').y).toBe(60);
  });

  it('déjà alignés, ou moins de 2 blocs : rien ne bouge, pas d\'opération', async () => {
    const element = await shown();
    const changes = [];
    element.addEventListener('changed', (event) => changes.push(event));

    select(element, [ 'EL-A' ]);
    expect(element.align('left')).toBe(0);

    select(element, [ 'EL-A', 'EL-B' ]);
    element.align('left');
    expect(element.align('left')).toBe(0);
    expect(changes).toHaveLength(1);
  });

  it('Ctrl + A puis aligner : les flèches et étiquettes sont laissées de côté ; un bloc dessiné dans un sélectionné bouge avec lui', async () => {
    const element = await shown();
    element.selectAll();

    const q = boxOf(element, 'EL-Q');
    const p = boxOf(element, 'EL-P');

    element.align('right');

    // P va sur le bord droit le plus à droite (920) ; Q le suit
    const pAfter = boxOf(element, 'EL-P');
    expect(pAfter.x + pAfter.width).toBe(920);
    expect(boxOf(element, 'EL-Q').x - q.x).toBe(pAfter.x - p.x);
    expect(boxOf(element, 'EL-A').x + 150).toBe(920);
  });

  it('deux blocs dessinés dans P alignés entre eux : ils restent dans P, au chargement suivant aussi', async () => {
    const element = await shown();
    select(element, [ 'EL-Q', 'EL-R' ]);

    expect(element.align('top')).toBe(1);
    expect(boxOf(element, 'EL-R').y).toBe(450);

    const vue = element.save().modele.vues[ 0 ];
    const parent = vue.noeuds.find((noeud) => noeud.id === 'NP');

    expect(parent.enfants.map((enfant) => enfant.id).sort()).toEqual([ 'NQ', 'NR' ]);
    expect(vue.noeuds.map((noeud) => noeud.id)).not.toContain('NR');
    expect(nodeOf(element, 'EL-R').host).toBe(nodeOf(element, 'EL-P'));
  });

  it('distribuer horizontalement A, B, C, D : A et D restent, écarts égaux ; verticalement aussi', async () => {
    const element = await shown();
    select(element, [ 'EL-A', 'EL-B', 'EL-C', 'EL-D' ]);

    element.distribute('horizontal');

    const [ a, b, c, d ] = [ 'EL-A', 'EL-B', 'EL-C', 'EL-D' ].map((cle) => boxOf(element, cle));
    expect(a.x).toBe(100);
    expect(d.x).toBe(800);

    for (const gap of [ b.x - (a.x + a.width), c.x - (b.x + b.width), d.x - (c.x + c.width) ]) {
      expect(Math.abs(gap - 250 / 3)).toBeLessThanOrEqual(1);
    }

    // trois blocs seulement : la distribution verticale demande 3 blocs
    select(element, [ 'EL-A', 'EL-B' ]);
    expect(element.distribute('vertical')).toBe(0);
  });

  it('en lecture seule, ou avec un nom inconnu', async () => {
    const element = await shown({ readOnly: true });
    select(element, [ 'EL-A', 'EL-B', 'EL-C' ]);

    expect(element.align('left')).toBe(0);
    expect(element.distribute('horizontal')).toBe(0);
    expect(boxOf(element, 'EL-B').x).toBe(300);

    expect(() => element.align('gauche')).toThrow(TypeError);
    expect(() => element.distribute('diagonal')).toThrow(TypeError);
  });
});

describe('le sous-menu « Aligner » du clic droit', () => {

  it('les entrées dans l\'ordre, en trois groupes séparés ; grisées selon le nombre de blocs', async () => {
    const element = await shown();

    rightClick(element);
    expect(entryOf(element, 'align').disabled).toBe(true);

    select(element, [ 'EL-A', 'EL-B' ]);
    rightClick(element);

    const align = entryOf(element, 'align');
    expect(align.disabled).toBe(false);
    expect(align.getAttribute('aria-haspopup')).toBe('menu');

    align.dispatchEvent(new MouseEvent('mouseenter'));

    const submenu = submenuOf(element);
    expect(submenu).toBeTruthy();
    expect([ ...submenu.children ].map((child) => child.dataset.entry || '—')).toEqual([
      'align-left', 'align-center', 'align-right', '—',
      'align-top', 'align-middle', 'align-bottom', '—',
      'distribute-horizontal', 'distribute-vertical'
    ]);
    expect([ ...submenu.querySelectorAll('.ua-context-menu-label') ].map((label) => label.textContent))
      .toEqual([
        'Aligner à gauche', 'Centrer', 'Aligner à droite',
        'Aligner en haut', 'Aligner au milieu', 'Aligner en bas',
        'Distribuer horizontalement', 'Distribuer verticalement'
      ]);

    // deux blocs : aligner oui, distribuer non
    expect(entryOf(element, 'align-left').disabled).toBe(false);
    expect(entryOf(element, 'distribute-horizontal').disabled).toBe(true);

    // le sous-menu s'ouvre à hauteur de son entrée, dans la fenêtre
    const box = submenu.getBoundingClientRect();
    expect(Math.abs(box.top - (align.getBoundingClientRect().top - 4))).toBeLessThanOrEqual(1);
    expect(box.left).toBeGreaterThanOrEqual(0);
    expect(box.right).toBeLessThanOrEqual(window.innerWidth);

    // survoler une autre entrée du menu le ferme
    entryOf(element, 'copy').dispatchEvent(new MouseEvent('mouseenter'));
    expect(submenuOf(element)).toBeNull();
  });

  it('choisir « Aligner à gauche » aligne et ferme le menu', async () => {
    const element = await shown();
    select(element, [ 'EL-A', 'EL-B', 'EL-C' ]);

    rightClick(element);
    entryOf(element, 'align').click();
    expect(entryOf(element, 'distribute-horizontal').disabled).toBe(false);

    entryOf(element, 'align-left').click();

    expect(menuOf(element)).toBeNull();
    expect(submenuOf(element)).toBeNull();
    expect([ 'EL-A', 'EL-B', 'EL-C' ].map((cle) => boxOf(element, cle).x)).toEqual([ 100, 100, 100 ]);
  });

  it('au clavier : flèche droite ouvre, flèche gauche revient, Échap ferme', async () => {
    const element = await shown();
    select(element, [ 'EL-A', 'EL-B' ]);
    rightClick(element);

    entryOf(element, 'align').focus();
    key('ArrowRight');

    expect(submenuOf(element)).toBeTruthy();
    expect(element.shadowRoot.activeElement.dataset.entry).toBe('align-left');

    key('ArrowDown');
    expect(element.shadowRoot.activeElement.dataset.entry).toBe('align-center');

    key('ArrowLeft');
    expect(submenuOf(element)).toBeNull();
    expect(element.shadowRoot.activeElement.dataset.entry).toBe('align');
    expect(menuOf(element)).toBeTruthy();

    key('Escape');
    expect(menuOf(element)).toBeNull();
  });

  it('en lecture seule : « Aligner » est grisé', async () => {
    const element = await shown({ readOnly: true });
    select(element, [ 'EL-A', 'EL-B', 'EL-C' ]);

    rightClick(element);

    expect(entryOf(element, 'align').disabled).toBe(true);
  });
});
