import { describe, it, expect, afterEach } from 'vitest';
import { load as loadYaml } from 'js-yaml';

import '../../src/index.ts';
import { drawingBounds } from '../../src/editor/drawing-bounds.ts';

import exampleYaml from '../../examples/boutique/modele-hydrate.yaml?raw';

/** Two processes `ecart` px apart (the drawing is ecart + 150 wide). */
function spreadModel(ecart) {
  return {
    id: 'MOD-FIT',
    nom: 'Cadrage',
    regles: { chemin: 'regles.yaml', data: { lang: 'fr', defaut: { name: '$.nom' } } },
    graphique: {
      chemin: 'graphique.yaml',
      data: {
        vues: {
          'VUE-1': {
            noeuds: {
              NA: { x: 0, y: 0, l: 150, h: 60 },
              NB: { x: ecart, y: 300, l: 150, h: 60 }
            }
          }
        }
      }
    },
    types: [ { chemin: 'types/processus.schema.yaml',
      data: { title: 'Processus', 'x-archimate': 'BusinessProcess' } } ],
    documents: [
      { chemin: 'objets/a.yaml', data: { cle: 'EL-A', type: 'processus', nom: 'Début' } },
      { chemin: 'objets/b.yaml', data: { cle: 'EL-B', type: 'processus', nom: 'Fin' } }
    ],
    elements: [ 'EL-A', 'EL-B' ],
    vues: [ {
      id: 'VUE-1', nom: 'Vue',
      noeuds: [ { id: 'NA', element: 'EL-A' }, { id: 'NB', element: 'EL-B' } ]
    } ]
  };
}

const elements = [];

afterEach(() => {
  while (elements.length) {
    elements.pop().remove();
  }
});

async function shown(model, { style = 'width:1200px;height:800px', readOnly = false } = {}) {
  const element = document.createElement('urban-archimate');
  element.setAttribute('style', `display:block;${ style }`);

  if (readOnly) {
    element.setAttribute('read-only', '');
  }

  document.body.appendChild(element);
  elements.push(element);
  await element.loadModel(model);
  return element;
}

/** Viewbox and drawing bounds, in diagram coordinates. */
function framing(element) {
  const diagram = element.editor.getDiagram();
  const viewbox = diagram.get('canvas').viewbox();
  const bounds = drawingBounds(diagram);

  return {
    viewbox,
    bounds,
    viewCenter: { x: viewbox.x + viewbox.width / 2, y: viewbox.y + viewbox.height / 2 },
    drawingCenter: { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 }
  };
}

function expectCentered(element) {
  const { viewCenter, drawingCenter } = framing(element);
  expect(Math.abs(viewCenter.x - drawingCenter.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(viewCenter.y - drawingCenter.y)).toBeLessThanOrEqual(1);
}

const frames = (count) => new Promise((resolve) => {
  const step = (left) => left ? requestAnimationFrame(() => step(left - 1)) : resolve();
  step(count);
});

describe('fit() : centrer le diagramme à un zoom lisible', () => {

  it('petit diagramme : centré, à sa taille naturelle (100 %), pas agrandi', async () => {
    const element = await shown(loadYaml(exampleYaml));

    expect(element.fit()).toBe(1);
    expect(framing(element).viewbox.scale).toBeCloseTo(1, 5);
    expectCentered(element);
  });

  it('grand diagramme : centré au zoom minimal lisible (60 %), il déborde autour de son centre', async () => {
    const element = await shown(spreadModel(6000));

    expect(element.fit()).toBe(0.6);
    expect(framing(element).viewbox.scale).toBeCloseTo(0.6, 5);
    expectCentered(element);
  });

  it('taille intermédiaire : le plus grand zoom qui fait tout tenir avec la marge', async () => {
    const element = await shown(spreadModel(1350), { style: 'width:2000px;height:800px' });

    // 1500 × 360 px de dessin ; la place est celle du canevas (la boîte
    // à outils et les propriétés en prennent une part), moins 2 × 40 px
    const container = element.editor.getDiagram().get('canvas').getContainer();
    const expected = Math.min(
      (container.clientWidth - 80) / 1500, (container.clientHeight - 80) / 360);

    const zoom = element.fit();
    expect(zoom).toBeGreaterThan(0.6);
    expect(zoom).toBeLessThan(1);
    expect(zoom).toBeCloseTo(expected, 3);

    const { viewbox, bounds } = framing(element);
    expect(bounds.x).toBeGreaterThanOrEqual(viewbox.x);
    expect(bounds.y).toBeGreaterThanOrEqual(viewbox.y);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(viewbox.x + viewbox.width);
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(viewbox.y + viewbox.height);
    expectCentered(element);
  });

  it('les bornes et la marge se règlent ; des valeurs incohérentes sont refusées', async () => {
    const element = await shown(loadYaml(exampleYaml));

    expect(element.fit({ maxZoom: 2 })).toBeGreaterThan(1);
    expectCentered(element);

    expect(element.fit({ minZoom: 0.3, maxZoom: 0.5 })).toBe(0.5);

    expect(() => element.fit({ minZoom: 2, maxZoom: 1 })).toThrow(/minZoom/);
    expect(() => element.fit({ padding: -1 })).toThrow(/padding/);
  });

  it('composant masqué : rien n\'est cadré, puis le cadrage s\'applique dès qu\'il est montré', async () => {
    const element = await shown(spreadModel(6000), { style: 'width:1200px;height:800px' });
    element.style.display = 'none';
    await frames(2);

    expect(element.fit()).toBeNull();

    element.style.display = 'block';
    await frames(4);

    expect(framing(element).viewbox.scale).toBeCloseTo(0.6, 5);
    expectCentered(element);
  });

  it('aucun événement de modification ; marche en lecture seule ; sans modèle : null', async () => {
    const element = await shown(loadYaml(exampleYaml), { readOnly: true });

    const events = [];
    element.addEventListener('changed', () => events.push('changed'));

    expect(element.fit()).toBe(1);
    expectCentered(element);
    expect(events).toEqual([]);

    const vide = document.createElement('urban-archimate');
    vide.setAttribute('style', 'display:block;width:800px;height:600px');
    document.body.appendChild(vide);
    elements.push(vide);
    expect(vide.fit()).toBeNull();

    expect(document.createElement('urban-archimate').fit()).toBeNull();
  });

  it('le bouton ⤢ de la barre de zoom fait le même cadrage', async () => {
    const element = await shown(spreadModel(6000));
    const canvas = element.editor.getDiagram().get('canvas');
    canvas.zoom(2);

    const bouton = Array.from(element.shadowRoot.querySelectorAll('.ua-zoom-bouton'))
      .find((button) => button.textContent === '⤢');
    bouton.click();

    expect(canvas.viewbox().scale).toBeCloseTo(0.6, 5);
    expectCentered(element);
  });
});
