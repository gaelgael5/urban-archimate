import { describe, it, expect, afterEach } from 'vitest';

import '../../src/index.ts';

/**
 * Étiquettes des relations reconnaissables (ticket ab9f348f).
 *
 * EL-A → EL-B → EL-C. REL-AB porte trois étiquettes (les x-etiquettes de
 * son type : son nom, un littéral, l'identifiant), REL-BC n'en porte
 * aucune (type sans x-etiquettes, relation sans nom).
 */
function model() {
  const objet = (cle, nom) => ({
    chemin: `objets/${ cle }.yaml`,
    data: { cle, type: 'processus', nom }
  });

  return {
    id: 'MOD-ETIQ',
    nom: 'Étiquettes reconnaissables',
    regles: { chemin: 'regles.yaml', data: { lang: 'fr', defaut: { name: '$.nom' } } },
    graphique: {
      chemin: 'graphique.yaml',
      data: {
        vues: {
          'VUE-1': {
            noeuds: {
              NA: { x: 0, y: 0, l: 150, h: 60 },
              NB: { x: 400, y: 0, l: 150, h: 60 },
              NC: { x: 800, y: 0, l: 150, h: 60 }
            }
          }
        }
      }
    },
    types: [
      { chemin: 'types/processus.schema.yaml',
        data: { title: 'Processus', 'x-archimate': 'BusinessProcess' } },
      { chemin: 'types/declenchement.schema.yaml',
        data: {
          title: 'Déclenchement', 'x-archimate': 'Triggering',
          'x-etiquettes': [ { valeur: '$.nom' }, { valeur: 'à valider' }, { valeur: '$.cle' } ]
        } },
      { chemin: 'types/flux.schema.yaml',
        data: { title: 'Flux', 'x-archimate': 'Flow' } }
    ],
    documents: [
      objet('EL-A', 'Commande'),
      objet('EL-B', 'Paiement'),
      objet('EL-C', 'Livraison'),
      { chemin: 'objets/rel-ab.yaml',
        data: { cle: 'REL-AB', type: 'declenchement', source: 'EL-A', cible: 'EL-B', nom: 'Déclenche' } },
      { chemin: 'objets/rel-bc.yaml',
        data: { cle: 'REL-BC', type: 'flux', source: 'EL-B', cible: 'EL-C' } }
    ],
    elements: [ 'EL-A', 'EL-B', 'EL-C' ],
    relationships: [ 'REL-AB', 'REL-BC' ],
    vues: [ {
      id: 'VUE-1', nom: 'Vue 1',
      noeuds: [
        { id: 'NA', element: 'EL-A' },
        { id: 'NB', element: 'EL-B' },
        { id: 'NC', element: 'EL-C' }
      ],
      connexions: [
        { id: 'C1', relationship: 'REL-AB', de: 'NA', vers: 'NB' },
        { id: 'C2', relationship: 'REL-BC', de: 'NB', vers: 'NC' }
      ]
    } ]
  };
}

/** Un modèle à deux relations étiquetées : REL-BC prend aussi le type déclenchement. */
function twoLabelledRelations() {
  const m = model();
  m.documents[ 4 ].data.type = 'declenchement';
  m.documents[ 4 ].data.nom = 'Livre';
  return m;
}

const elements = [];

afterEach(() => {
  while (elements.length) {
    elements.pop().remove();
  }
});

async function shown({ readOnly = false, build = model } = {}) {
  const element = document.createElement('urban-archimate');
  element.setAttribute('style', 'display:block;width:1200px;height:800px');

  if (readOnly) {
    element.setAttribute('read-only', '');
  }

  document.body.appendChild(element);
  elements.push(element);

  await element.loadModel(build());

  return element;
}

const diagramOf = (element) => element.editor.getDiagram();
const registryOf = (element) => diagramOf(element).get('elementRegistry');
const selectionOf = (element) => diagramOf(element).get('selection');
const gfxOf = (element, shape) => registryOf(element).getGraphics(shape);

const lineOf = (element, cle) => registryOf(element).filter((shape) =>
  shape.waypoints && shape.businessObject.hostKey === cle)[ 0 ];

const labelsOf = (element, cle) => registryOf(element).filter((shape) =>
  shape.labelTarget && shape.labelTarget.businessObject.hostKey === cle)
  .sort((a, b) => a.uaRang - b.uaRang);

const nodeOf = (element, cle) => registryOf(element).filter((shape) =>
  !shape.waypoints && !shape.labelTarget && shape.businessObject.hostKey === cle)[ 0 ];

const highlighted = (element, shape) => gfxOf(element, shape).classList.contains('ua-etiquette-liee');

/** Les étiquettes surlignées de la vue, par texte. */
const highlightedTexts = (element) => registryOf(element)
  .filter((shape) => shape.labelTarget && highlighted(element, shape))
  .map((shape) => shape.name)
  .sort();

/** Le contour d'une étiquette, tel que le navigateur le peint. */
function outlineOf(element, shape) {
  const outline = gfxOf(element, shape).querySelector('.djs-outline');
  return outline && getComputedStyle(outline);
}

/** Le trait d'une ligne : son tracé et son épaisseur peinte, en pixels. */
function strokeOf(element, line) {
  const path = gfxOf(element, line).querySelector(':scope > .djs-visual > path');
  return { d: path.getAttribute('d'), width: parseFloat(getComputedStyle(path).strokeWidth) };
}

/** La couleur d'accent du thème, résolue. */
function accentOf(element) {
  const probe = document.createElement('span');
  probe.style.color = 'var(--ua-accent)';
  element.shadowRoot.querySelector('.ua-editeur').appendChild(probe);
  const color = getComputedStyle(probe).color;
  probe.remove();
  return color;
}

/** Le clic tel que diagram-js le publie (élément + événement DOM). */
function click(element, shape, modifiers = {}) {
  diagramOf(element).get('eventBus').fire('element.click', {
    element: shape,
    gfx: gfxOf(element, shape),
    originalEvent: {
      button: 0, ctrlKey: false, metaKey: false, shiftKey: false, ...modifiers
    }
  });
}

function hover(element, shape, type = 'element.hover') {
  diagramOf(element).get('eventBus').fire(type, {
    element: shape,
    gfx: gfxOf(element, shape),
    originalEvent: { button: 0 }
  });
}

function selectionEvents(element) {
  const events = [];
  element.addEventListener('selection', (event) => events.push(event.detail));
  return events;
}

const resizersOf = (element) =>
  diagramOf(element).get('canvas').getLayer('resizers').querySelectorAll('.djs-resizer').length;

describe('étiquettes des relations reconnaissables (ticket ab9f348f)', () => {

  it('relation sélectionnée : toutes ses étiquettes sont surlignées, et seulement elles (critère 1)', async () => {
    const element = await shown({ build: twoLabelledRelations });

    selectionOf(element).select(lineOf(element, 'REL-AB'));

    expect(highlightedTexts(element)).toEqual([ 'Déclenche', 'REL-AB', 'à valider' ]);

    for (const label of labelsOf(element, 'REL-AB')) {
      const style = outlineOf(element, label);
      expect(style.visibility).toBe('visible');
      expect(style.stroke).toBe(accentOf(element));
    }

    for (const label of labelsOf(element, 'REL-BC')) {
      expect(highlighted(element, label)).toBe(false);
    }

    // le trait de la relation passe en gras, pas celui de la voisine
    expect(strokeOf(element, lineOf(element, 'REL-AB')).width).toBe(3);
    expect(strokeOf(element, lineOf(element, 'REL-BC')).width).toBe(1);
  });

  it('les étiquettes surlignées passent au premier plan, puis reprennent leur place', async () => {
    const element = await shown();
    const labels = labelsOf(element, 'REL-AB');
    const group = gfxOf(element, labels[ 0 ]).parentNode;
    const parent = group.parentNode;
    const before = Array.from(parent.children);

    // un élément posé après les étiquettes les recouvre
    parent.appendChild(gfxOf(element, nodeOf(element, 'EL-A')).parentNode);
    const order = Array.from(parent.children);

    selectionOf(element).select(lineOf(element, 'REL-AB'));

    const last = Array.from(parent.children).slice(-labels.length);
    expect(last).toEqual(labels.map((label) => gfxOf(element, label).parentNode));

    selectionOf(element).select(null);

    expect(Array.from(parent.children)).toEqual(order);
    expect(before.length).toBe(order.length);
  });

  it('un élément sélectionné, ou rien : aucune étiquette surlignée', async () => {
    const element = await shown();

    selectionOf(element).select(nodeOf(element, 'EL-A'));
    expect(highlightedTexts(element)).toEqual([]);

    selectionOf(element).select(lineOf(element, 'REL-AB'));
    selectionOf(element).select(null);
    expect(highlightedTexts(element)).toEqual([]);
    expect(strokeOf(element, lineOf(element, 'REL-AB')).width).toBe(1);
  });

  it('clic sur une étiquette : sa relation est sélectionnée, la grille et l\'événement la donnent (critère 2)', async () => {
    const element = await shown();
    const events = selectionEvents(element);
    const [ , litteral ] = labelsOf(element, 'REL-AB');

    click(element, litteral);

    expect(selectionOf(element).get()).toEqual([ lineOf(element, 'REL-AB') ]);
    expect(highlightedTexts(element)).toEqual([ 'Déclenche', 'REL-AB', 'à valider' ]);
    expect(events.at(-1)).toMatchObject({ cle: 'REL-AB', kind: 'connection', count: 1 });
    expect(element.shadowRoot.querySelector('.ua-grille').textContent).toContain('REL-AB');

    // re-cliquer une étiquette de la relation sélectionnée la désélectionne,
    // comme un clic sur sa ligne
    click(element, labelsOf(element, 'REL-AB')[ 2 ]);

    expect(selectionOf(element).get()).toEqual([]);
    expect(highlightedTexts(element)).toEqual([]);
  });

  it('Ctrl + clic sur une étiquette ajoute sa relation à la sélection', async () => {
    const element = await shown();

    click(element, nodeOf(element, 'EL-C'));
    click(element, labelsOf(element, 'REL-AB')[ 0 ], { ctrlKey: true });

    expect(selectionOf(element).get().map((shape) => shape.id).sort())
      .toEqual([ lineOf(element, 'REL-AB').id, nodeOf(element, 'EL-C').id ].sort());
    expect(highlightedTexts(element)).toEqual([ 'Déclenche', 'REL-AB', 'à valider' ]);
  });

  it('une étiquette éloignée de sa ligne sélectionne toujours sa relation', async () => {
    const element = await shown();
    const [ , litteral ] = labelsOf(element, 'REL-AB');

    diagramOf(element).get('modeling').moveShape(litteral, { x: 0, y: 400 });
    click(element, litteral);

    expect(selectionOf(element).get()).toEqual([ lineOf(element, 'REL-AB') ]);
    expect(highlighted(element, litteral)).toBe(true);
  });

  it('glisser une étiquette la déplace toujours, seule ; sa relation finit sélectionnée', async () => {
    const element = await shown();
    const diagram = diagramOf(element);
    const dragging = diagram.get('dragging');
    const [ nom, litteral, cle ] = labelsOf(element, 'REL-AB');
    const before = [ nom, litteral, cle ].map((label) => ({ x: label.x, y: label.y }));

    dragging.setOptions({ manual: true });

    const box = gfxOf(element, litteral).getBoundingClientRect();
    const at = (dx, dy, type = 'mousemove') => new MouseEvent(type, {
      clientX: box.left + box.width / 2 + dx,
      clientY: box.top + box.height / 2 + dy,
      button: 0, bubbles: true, composed: true
    });

    gfxOf(element, litteral).dispatchEvent(at(0, 0, 'mousedown'));
    dragging.move(at(30, 40));
    dragging.move(at(60, 80));
    dragging.end();

    const scale = diagram.get('canvas').viewbox().scale;

    expect(Math.abs(litteral.x - before[ 1 ].x - Math.round(60 / scale))).toBeLessThanOrEqual(1);
    expect(Math.abs(litteral.y - before[ 1 ].y - Math.round(80 / scale))).toBeLessThanOrEqual(1);
    expect({ x: nom.x, y: nom.y }).toEqual(before[ 0 ]);
    expect({ x: cle.x, y: cle.y }).toEqual(before[ 2 ]);

    expect(selectionOf(element).get()).toEqual([ lineOf(element, 'REL-AB') ]);
    expect(highlightedTexts(element)).toEqual([ 'Déclenche', 'REL-AB', 'à valider' ]);

    // le déplacement reste une seule étape annulable
    diagram.get('commandStack').undo();
    expect({ x: litteral.x, y: litteral.y }).toEqual(before[ 1 ]);
  });

  it('glisser une étiquette d\'une relation déjà sélectionnée avec d\'autres : la sélection reste entière', async () => {
    const element = await shown();
    const diagram = diagramOf(element);
    const dragging = diagram.get('dragging');
    const litteral = labelsOf(element, 'REL-AB')[ 1 ];
    const before = { x: litteral.x, y: litteral.y };

    selectionOf(element).select([ nodeOf(element, 'EL-C'), lineOf(element, 'REL-AB') ]);
    dragging.setOptions({ manual: true });

    const box = gfxOf(element, litteral).getBoundingClientRect();
    const at = (dx, dy, type = 'mousemove') => new MouseEvent(type, {
      clientX: box.left + box.width / 2 + dx,
      clientY: box.top + box.height / 2 + dy,
      button: 0, bubbles: true, composed: true
    });

    gfxOf(element, litteral).dispatchEvent(at(0, 0, 'mousedown'));
    dragging.move(at(20, 30));
    dragging.move(at(40, 60));
    dragging.end();

    // l'étiquette seule a bougé ; l'élément reste où il était
    expect(litteral.y).toBeGreaterThan(before.y);
    expect(nodeOf(element, 'EL-C').x).toBe(800);
    expect(selectionOf(element).get().map((shape) => shape.id).sort())
      .toEqual([ lineOf(element, 'REL-AB').id, nodeOf(element, 'EL-C').id ].sort());
  });

  it('glisser le trait d\'une relation finit comme un glisser d\'étiquette : la relation est sélectionnée', async () => {
    const element = await shown();
    const diagram = diagramOf(element);
    const dragging = diagram.get('dragging');
    const canvas = diagram.get('canvas');
    const line = lineOf(element, 'REL-BC');
    const waypoints = line.waypoints.map((point) => ({ x: point.x, y: point.y }));

    selectionOf(element).select(nodeOf(element, 'EL-A'));
    dragging.setOptions({ manual: true });

    // un point du trait, en coordonnées écran
    const viewbox = canvas.viewbox();
    const rect = canvas._svg.getBoundingClientRect();
    const middle = {
      x: (waypoints[ 0 ].x + waypoints[ 1 ].x) / 2,
      y: (waypoints[ 0 ].y + waypoints[ 1 ].y) / 2
    };
    const at = (dx, dy, type = 'mousemove') => new MouseEvent(type, {
      clientX: rect.left + (middle.x - viewbox.x) * viewbox.scale + dx,
      clientY: rect.top + (middle.y - viewbox.y) * viewbox.scale + dy,
      button: 0, bubbles: true, composed: true
    });

    // un point de cassure ajouté au milieu, tiré vers le bas
    diagram.get('bendpointMove').start(at(0, 0, 'mousedown'), line, 1, true);
    dragging.move(at(0, 30));
    dragging.move(at(0, 60));
    dragging.end();

    expect(line.waypoints.length).toBe(waypoints.length + 1);
    expect(selectionOf(element).get()).toEqual([ line ]);

    diagram.get('commandStack').undo();
    expect(line.waypoints.map((point) => ({ x: point.x, y: point.y }))).toEqual(waypoints);
  });

  it('multi-sélection : les étiquettes de toutes les relations sélectionnées', async () => {
    const element = await shown({ build: twoLabelledRelations });

    selectionOf(element).select([ lineOf(element, 'REL-AB'), lineOf(element, 'REL-BC') ]);

    expect(highlightedTexts(element)).toEqual(
      [ 'Déclenche', 'Livre', 'REL-AB', 'REL-BC', 'à valider', 'à valider' ]);
  });

  it('une relation sans étiquette se sélectionne comme avant', async () => {
    const element = await shown();
    const events = selectionEvents(element);

    expect(labelsOf(element, 'REL-BC').filter((label) => label.name)).toEqual([]);

    click(element, lineOf(element, 'REL-BC'));

    expect(selectionOf(element).get()).toEqual([ lineOf(element, 'REL-BC') ]);
    expect(highlightedTexts(element)).toEqual([]);
    expect(events.at(-1)).toMatchObject({ cle: 'REL-BC', kind: 'connection' });
  });

  it('une seule relation sélectionnée : chaque étiquette garde ses poignées de largeur', async () => {
    const element = await shown();
    const labels = labelsOf(element, 'REL-AB');

    selectionOf(element).select(labels[ 0 ]);
    const handles = resizersOf(element);

    expect(handles).toBeGreaterThan(0);
    expect(handles % labels.length).toBe(0);

    // une étiquette élargie : les poignées des trois restent
    diagramOf(element).get('modeling').resizeShape(labels[ 1 ], {
      x: labels[ 1 ].x, y: labels[ 1 ].y, width: 200, height: labels[ 1 ].height
    });
    expect(resizersOf(element)).toBe(handles);

    // plusieurs éléments sélectionnés : pas de poignées
    selectionOf(element).select([ lineOf(element, 'REL-AB'), nodeOf(element, 'EL-A') ]);
    expect(resizersOf(element)).toBe(0);
  });

  it('survol d\'une étiquette : aperçu de la relation, retiré à la sortie (critère 3)', async () => {
    const element = await shown();
    const line = lineOf(element, 'REL-AB');
    const labels = labelsOf(element, 'REL-AB');

    hover(element, labels[ 2 ]);

    for (const shape of [ line, ...labels ]) {
      expect(gfxOf(element, shape).classList.contains('ua-relation-apercue')).toBe(true);
    }
    expect(strokeOf(element, line).width).toBe(2);
    expect(outlineOf(element, labels[ 0 ]).visibility).toBe('visible');

    hover(element, labels[ 2 ], 'element.out');

    for (const shape of [ line, ...labels ]) {
      expect(gfxOf(element, shape).classList.contains('ua-relation-apercue')).toBe(false);
    }
    expect(strokeOf(element, line).width).toBe(1);
    expect(selectionOf(element).get()).toEqual([]);
  });

  it('rien n\'est enregistré : save() identique, pas de changed, rien à annuler', async () => {
    const element = await shown();
    const before = JSON.stringify(element.save());
    const changed = [];
    element.addEventListener('changed', (event) => changed.push(event));

    click(element, labelsOf(element, 'REL-AB')[ 1 ]);
    hover(element, labelsOf(element, 'REL-AB')[ 0 ]);
    selectionOf(element).select([ lineOf(element, 'REL-AB'), lineOf(element, 'REL-BC') ]);

    expect(JSON.stringify(element.save())).toBe(before);
    expect(changed).toEqual([]);
    expect(diagramOf(element).get('commandStack').canUndo()).toBe(false);
  });

  it('jamais dans l\'export SVG : identique avec ou sans relation sélectionnée', async () => {
    const element = await shown();

    // un élément posé après les étiquettes : l'ordre de dessin compte
    const node = gfxOf(element, nodeOf(element, 'EL-A')).parentNode;
    node.parentNode.appendChild(node);

    const plain = await element.exportDiagram({ format: 'svg' });

    click(element, labelsOf(element, 'REL-AB')[ 0 ]);
    hover(element, labelsOf(element, 'REL-AB')[ 1 ]);

    const selected = await element.exportDiagram({ format: 'svg' });

    expect(selected.content).toBe(plain.content);
    expect(selected.content).not.toContain('stroke-width="3"');

    // la mise en avant est toujours là après l'export
    expect(highlightedTexts(element)).toEqual([ 'Déclenche', 'REL-AB', 'à valider' ]);
  });

  it('une relation survolée puis sélectionnée suit toujours ses éléments déplacés (régression 0.9.0)', async () => {
    const element = await shown();
    const diagram = diagramOf(element);
    const line = lineOf(element, 'REL-AB');
    const gfx = gfxOf(element, line);

    hover(element, labelsOf(element, 'REL-AB')[ 0 ]);
    hover(element, labelsOf(element, 'REL-AB')[ 0 ], 'element.out');
    click(element, labelsOf(element, 'REL-AB')[ 1 ]);

    // rien n'est ajouté devant le dessin du trait : diagram-js redessine
    // une connexion dans le PREMIER enfant de son groupe
    expect(gfx.firstChild.classList.contains('djs-visual')).toBe(true);

    diagram.get('modeling').moveShape(nodeOf(element, 'EL-B'), { x: 0, y: 200 });

    const last = line.waypoints.at(-1);
    expect(last.y).toBeGreaterThan(150);
    expect(strokeOf(element, line).d).toContain(`${ last.x },${ last.y }`);
  });

  it('le texte du dessin ne se sélectionne pas comme du texte de page', async () => {
    const element = await shown();
    const text = gfxOf(element, labelsOf(element, 'REL-AB')[ 0 ]).querySelector('text');

    expect(getComputedStyle(text).userSelect).toBe('none');
  });

  it('lecture seule : clic, surlignage et aperçu fonctionnent (critères 1, 2, 3)', async () => {
    const element = await shown({ readOnly: true });
    const events = selectionEvents(element);
    const labels = labelsOf(element, 'REL-AB');

    click(element, labels[ 1 ]);

    expect(selectionOf(element).get()).toEqual([ lineOf(element, 'REL-AB') ]);
    expect(events.at(-1)).toMatchObject({ cle: 'REL-AB', kind: 'connection' });
    expect(highlightedTexts(element)).toEqual([ 'Déclenche', 'REL-AB', 'à valider' ]);
    expect(outlineOf(element, labels[ 0 ]).visibility).toBe('visible');
    expect(strokeOf(element, lineOf(element, 'REL-AB')).width).toBe(3);

    click(element, nodeOf(element, 'EL-C'));
    hover(element, labels[ 0 ]);

    expect(gfxOf(element, lineOf(element, 'REL-AB')).classList.contains('ua-relation-apercue')).toBe(true);
    expect(highlightedTexts(element)).toEqual([]);
  });
});
