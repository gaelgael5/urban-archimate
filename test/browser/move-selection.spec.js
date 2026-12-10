import { describe, it, expect, afterEach } from 'vitest';

import '../../src/index.ts';

/**
 * Moving a selection that holds a relationship: diagram-js draws the
 * preview of the dragged line with a copy of its arrow, looked up
 * with `marker#<id>`. An id holding a color ('#4f626e') made that
 * lookup throw: no such selection could be moved.
 */
const TYPES = [
  { chemin: 'types/processus.schema.yaml',
    data: { title: 'Processus', 'x-archimate': 'BusinessProcess' } },
  { chemin: 'types/declenchement.schema.yaml',
    data: { title: 'Déclenchement', 'x-archimate': 'Triggering' } }
];

function model() {
  return {
    id: 'MOD-DEPLACER',
    nom: 'Déplacer',
    regles: { chemin: 'regles.yaml', data: { lang: 'fr', defaut: { name: '$.nom' } } },
    graphique: {
      chemin: 'graphique.yaml',
      data: {
        vues: {
          'VUE-1': {
            noeuds: {
              NA: { x: 0, y: 0, l: 150, h: 60 },
              NB: { x: 300, y: 0, l: 150, h: 60 }
            }
          }
        }
      }
    },
    types: structuredClone(TYPES),
    documents: [
      { chemin: 'objets/EL-A.yaml', data: { cle: 'EL-A', type: 'processus', nom: 'Commande' } },
      { chemin: 'objets/EL-B.yaml', data: { cle: 'EL-B', type: 'processus', nom: 'Paiement' } },
      { chemin: 'objets/REL-AB.yaml',
        data: { cle: 'REL-AB', type: 'declenchement', source: 'EL-A', cible: 'EL-B', nom: 'Déclenche' } }
    ],
    elements: [ 'EL-A', 'EL-B' ],
    relationships: [ 'REL-AB' ],
    vues: [ {
      id: 'VUE-1', nom: 'Vue 1',
      noeuds: [ { id: 'NA', element: 'EL-A' }, { id: 'NB', element: 'EL-B' } ],
      connexions: [ { id: 'C1', relationship: 'REL-AB', de: 'NA', vers: 'NB' } ]
    } ]
  };
}

const elements = [];

afterEach(() => {
  while (elements.length) {
    elements.pop().remove();
  }
});

async function shown() {
  const element = document.createElement('urban-archimate');
  element.setAttribute('style', 'display:block;width:1200px;height:800px');
  document.body.appendChild(element);
  elements.push(element);

  await element.loadModel(model());

  return element;
}

const diagramOf = (element) => element.editor.getDiagram();

function lineOf(element) {
  return diagramOf(element).get('elementRegistry')
    .filter((shape) => shape.waypoints && shape.businessObject?.hostKey === 'REL-AB')[ 0 ];
}

function nodesOf(element) {
  return diagramOf(element).get('elementRegistry').filter((shape) =>
    !shape.waypoints && !shape.labelTarget && shape.businessObject?.hostNodeId);
}

describe('déplacer une sélection qui contient une relation', () => {

  it('la flèche de chaque relation se retrouve par un sélecteur CSS', async () => {
    const element = await shown();
    const registry = diagramOf(element).get('elementRegistry');
    const path = registry.getGraphics(lineOf(element)).querySelector('.djs-visual path');
    const id = path.style.markerEnd.match(/url\(["']?#([^"')]+)/)[ 1 ];

    expect(id).toMatch(/^[0-9a-zA-Z_-]+$/);
    expect(element.shadowRoot.querySelector(`marker#${ id }`)).toBeTruthy();
  });

  it('tout sélectionner puis glisser un élément : tout suit, la relation aussi', async () => {
    const element = await shown();
    const diagram = diagramOf(element);
    const dragging = diagram.get('dragging');
    const registry = diagram.get('elementRegistry');

    dragging.setOptions({ manual: true });
    element.selectAll();

    const [ a ] = nodesOf(element).filter((node) => node.businessObject.hostKey === 'EL-A');
    const before = nodesOf(element).map((node) => ({ id: node.id, x: node.x, y: node.y }));
    const waypoints = lineOf(element).waypoints.map((point) => ({ x: point.x, y: point.y }));

    const box = registry.getGraphics(a).getBoundingClientRect();
    const at = (dx, dy, type = 'mousemove') => new MouseEvent(type, {
      clientX: box.left + box.width / 2 + dx,
      clientY: box.top + box.height / 2 + dy,
      button: 0, bubbles: true, composed: true
    });

    // a press on the element starts the move, as with the mouse
    registry.getGraphics(a).dispatchEvent(at(0, 0, 'mousedown'));
    dragging.move(at(40, 30));
    dragging.move(at(80, 60));
    dragging.end();

    const scale = diagram.get('canvas').viewbox().scale;
    const dx = Math.round(80 / scale);
    const dy = Math.round(60 / scale);

    for (const node of before) {
      const after = registry.get(node.id);
      expect(Math.abs(after.x - node.x - dx)).toBeLessThanOrEqual(1);
      expect(Math.abs(after.y - node.y - dy)).toBeLessThanOrEqual(1);
    }

    lineOf(element).waypoints.forEach((point, index) => {
      expect(Math.abs(point.x - waypoints[ index ].x - dx)).toBeLessThanOrEqual(1);
      expect(Math.abs(point.y - waypoints[ index ].y - dy)).toBeLessThanOrEqual(1);
    });
  });
});
