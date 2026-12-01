import { describe, it, expect, beforeEach, afterEach } from 'vitest';

import { UrbanArchimateEditor } from '../../src/editor/UrbanArchimateEditor.ts';

import exampleYaml from '../../examples/boutique/modele-hydrate.yaml?raw';

function createContainer() {
  const container = document.createElement('div');
  container.style.width = '1200px';
  container.style.height = '800px';
  document.body.appendChild(container);
  return container;
}

describe('Ctrl + clic ajoute ou retire de la sélection (ticket 75da8b36)', () => {

  let container, editor;

  beforeEach(async () => {
    container = createContainer();
    editor = new UrbanArchimateEditor({ container });
    await editor.load(exampleYaml);
  });

  afterEach(() => {
    editor?.destroy();
    editor = null;
    container.remove();
  });

  /** Le clic tel que diagram-js le publie (élément + événement DOM). */
  function clic(element, modifiers = {}) {
    const diagram = editor.getDiagram();
    const eventBus = diagram.get('eventBus');
    const registry = diagram.get('elementRegistry');

    eventBus.fire('element.click', {
      element,
      gfx: registry.getGraphics(element),
      originalEvent: {
        button: 0,
        ctrlKey: false,
        metaKey: false,
        shiftKey: false,
        ...modifiers
      }
    });
  }

  function ids() {
    return editor.getDiagram().get('selection').get()
      .map((element) => element.id).sort();
  }

  it('Ctrl + clic successif sélectionne plusieurs éléments, re-cliquer en retire un (critère 1)', () => {
    const registry = editor.getDiagram().get('elementRegistry');
    const n1 = registry.get('n-VUE-COOPERATION-N1');
    const n2 = registry.get('n-VUE-COOPERATION-N2');
    const n3 = registry.get('n-VUE-COOPERATION-N3');

    clic(n1, { ctrlKey: true });
    clic(n2, { ctrlKey: true });
    clic(n3, { ctrlKey: true });
    expect(ids()).toEqual([ n1.id, n2.id, n3.id ].sort());

    clic(n2, { ctrlKey: true });
    expect(ids()).toEqual([ n1.id, n3.id ].sort());
  });

  it('Maj + clic garde exactement son comportement (critère 2)', () => {
    const registry = editor.getDiagram().get('elementRegistry');
    const n1 = registry.get('n-VUE-COOPERATION-N1');
    const n2 = registry.get('n-VUE-COOPERATION-N2');

    clic(n1, {});
    clic(n2, { shiftKey: true });
    expect(ids()).toEqual([ n1.id, n2.id ].sort());

    clic(n2, { shiftKey: true });
    expect(ids()).toEqual([ n1.id ]);
  });

  it('un clic simple remplace la sélection ; Ctrl + clic sur le fond la vide', () => {
    const diagram = editor.getDiagram();
    const registry = diagram.get('elementRegistry');
    const racine = diagram.get('canvas').getRootElement();
    const n1 = registry.get('n-VUE-COOPERATION-N1');
    const n2 = registry.get('n-VUE-COOPERATION-N2');

    clic(n1, { ctrlKey: true });
    clic(n2, { ctrlKey: true });
    expect(ids()).toHaveLength(2);

    clic(n1, {});
    expect(ids()).toEqual([ n1.id ]);

    clic(n1, { ctrlKey: true });
    clic(racine, { ctrlKey: true });
    expect(ids()).toEqual([]);
  });

  it('glisser une sélection obtenue au Ctrl + clic déplace tous les éléments (critère « gestes »)', () => {
    const diagram = editor.getDiagram();
    const registry = diagram.get('elementRegistry');
    const modeling = diagram.get('modeling');
    const racine = diagram.get('canvas').getRootElement();
    const n1 = registry.get('n-VUE-COOPERATION-N1');
    const n2 = registry.get('n-VUE-COOPERATION-N2');

    clic(n1, { ctrlKey: true });
    clic(n2, { ctrlKey: true });

    const avant = { n1x: n1.x, n2x: n2.x };
    const selection = diagram.get('selection').get();
    modeling.moveElements(selection, { x: 30, y: 10 }, racine);

    expect(n1.x).toBe(avant.n1x + 30);
    expect(n2.x).toBe(avant.n2x + 30);
  });
});
