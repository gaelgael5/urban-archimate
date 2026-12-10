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

/**
 * Le geste de la souris, tel que diagram-js l'exécute au relâchement :
 * la règle `elements.move` est évaluée avec la CIBLE, et un verdict
 * « attach » déclenche element.updateAttachment vers cette cible.
 */
function dragLikeTheMouse(diagram, shapes, delta, target) {
  const rules = diagram.get('rules');
  const modeling = diagram.get('modeling');

  shapes = Array.isArray(shapes) ? shapes : [ shapes ];

  const verdict = rules.allowed('elements.move', {
    shapes,
    target,
    position: { x: shapes[ 0 ].x + delta.x, y: shapes[ 0 ].y + delta.y }
  });

  // comme diagram-js : un verdict refusé NE déplace PAS (c'est le
  // refus silencieux qui a gelé le glisser en 0.2.2), « attach »
  // attache, et déposer ailleurs un shape attaché le détache
  if (verdict === false) {
    return verdict;
  }

  const hints = verdict === 'attach'
    ? { attach: true }
    : (shapes[ 0 ].host ? { attach: false } : {});

  modeling.moveElements(shapes, delta, target, hints);

  return verdict;
}

describe('déplacer à la souris ne duplique jamais un nœud (bug 57cb505b)', () => {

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

  function idsOf(noeuds) {
    return (noeuds || []).map((noeud) => noeud.id);
  }

  it('glisser un objet seul sur le fond de la vue, même dix fois (critères 1 et 2)', () => {
    const diagram = editor.getDiagram();
    const registry = diagram.get('elementRegistry');
    const racine = diagram.get('canvas').getRootElement();
    const shape = registry.get('n-VUE-COOPERATION-N1');

    const avant = idsOf(editor.save().modele.vues[ 0 ].noeuds);
    const position = { x: shape.x, y: shape.y };

    // la règle ne répond plus « attach » vers le fond de la vue,
    // mais le déplacement reste permis — et il DÉPLACE
    const verdict = dragLikeTheMouse(diagram, shape, { x: 7, y: 5 }, racine);
    expect(verdict).not.toBe('attach');
    expect(verdict).toBeTruthy();
    expect({ x: shape.x, y: shape.y })
      .toEqual({ x: position.x + 7, y: position.y + 5 });

    for (let i = 0; i < 9; i++) {
      dragLikeTheMouse(diagram, shape, { x: 3, y: 2 }, racine);
    }

    // il a bougé à chaque fois…
    expect(shape.x).toBe(position.x + 7 + 9 * 3);
    expect(shape.y).toBe(position.y + 5 + 9 * 2);

    // …et la position vit aussi dans le graphique enregistré
    const graphique = editor.save().graphique.vues[ 'VUE-COOPERATION' ];
    expect(graphique.noeuds.N1.x).toBe(shape.x);

    const apres = idsOf(editor.save().modele.vues[ 0 ].noeuds);
    expect(apres.sort()).toEqual([ ...avant ].sort());
    expect(new Set(apres).size).toBe(apres.length);
  });

  it('une sélection de plusieurs objets se déplace d\'un seul geste (critère 3)', () => {
    const diagram = editor.getDiagram();
    const registry = diagram.get('elementRegistry');
    const racine = diagram.get('canvas').getRootElement();

    const n1 = registry.get('n-VUE-COOPERATION-N1');
    const n2 = registry.get('n-VUE-COOPERATION-N2');
    const avant = { n1x: n1.x, n1y: n1.y, n2x: n2.x, n2y: n2.y };

    const verdict = dragLikeTheMouse(
      diagram, [ n1, n2 ], { x: 25, y: 15 }, racine);

    expect(verdict).toBeTruthy();
    expect(n1.x).toBe(avant.n1x + 25);
    expect(n1.y).toBe(avant.n1y + 15);
    expect(n2.x).toBe(avant.n2x + 25);
    expect(n2.y).toBe(avant.n2y + 15);
  });

  it('annuler puis refaire un déplacement rend la position et save() exacts (critère 5)', () => {
    const diagram = editor.getDiagram();
    const registry = diagram.get('elementRegistry');
    const commandStack = diagram.get('commandStack');
    const racine = diagram.get('canvas').getRootElement();
    const shape = registry.get('n-VUE-COOPERATION-N1');

    const avant = { x: shape.x, y: shape.y, save: editor.save() };

    dragLikeTheMouse(diagram, shape, { x: 40, y: 0 }, racine);
    const apres = { x: shape.x, y: shape.y, save: editor.save() };
    expect(apres.x).toBe(avant.x + 40);

    commandStack.undo();
    expect({ x: shape.x, y: shape.y }).toEqual({ x: avant.x, y: avant.y });
    expect(editor.save()).toEqual(avant.save);

    commandStack.redo();
    expect({ x: shape.x, y: shape.y }).toEqual({ x: apres.x, y: apres.y });
    expect(editor.save()).toEqual(apres.save);
  });

  it('les flèches du clavier déplacent toujours (critère 6)', () => {
    const diagram = editor.getDiagram();
    const registry = diagram.get('elementRegistry');
    const selection = diagram.get('selection');
    const keyboardMove = diagram.get('keyboardMoveSelection');
    const shape = registry.get('n-VUE-COOPERATION-N1');

    const avant = { x: shape.x, y: shape.y };

    selection.select(shape);
    keyboardMove.moveSelection('right', false);
    keyboardMove.moveSelection('down', true);

    expect(shape.x).toBe(avant.x + 1);
    expect(shape.y).toBe(avant.y + 10);
  });

  it('même un attach forcé vers la vue ne crée pas de doublon (ceinture)', () => {
    const diagram = editor.getDiagram();
    const registry = diagram.get('elementRegistry');
    const modeling = diagram.get('modeling');
    const racine = diagram.get('canvas').getRootElement();
    const shape = registry.get('n-VUE-COOPERATION-N1');

    const avant = idsOf(editor.save().modele.vues[ 0 ].noeuds);

    modeling.updateAttachment(shape, racine);

    const apres = idsOf(editor.save().modele.vues[ 0 ].noeuds);
    expect(apres.sort()).toEqual([ ...avant ].sort());
  });

  it('dans un conteneur puis dehors : une seule place à chaque étape, undo/redo cohérents (critères 3 et 4)', () => {
    const diagram = editor.getDiagram();
    const registry = diagram.get('elementRegistry');
    const commandStack = diagram.get('commandStack');
    const racine = diagram.get('canvas').getRootElement();

    const n3 = registry.get('n-VUE-COOPERATION-N3');
    const n1 = registry.get('n-VUE-COOPERATION-N1');

    const compte = () => {
      const vue = editor.save().modele.vues[ 0 ];
      const dansVue = idsOf(vue.noeuds).filter((id) => id === 'N3').length;
      const n1Doc = vue.noeuds.find((noeud) => noeud.id === 'N1');
      const dansN1 = idsOf(n1Doc && n1Doc.enfants).filter(
        (id) => id === 'N3').length;
      return { dansVue, dansN1 };
    };

    // dans le conteneur : enfants de N1 seulement
    const verdict = dragLikeTheMouse(diagram, n3, { x: 2, y: 2 }, n1);
    expect(verdict).toBe('attach');
    expect(compte()).toEqual({ dansVue: 0, dansN1: 1 });

    // dehors : noeuds de la vue seulement
    dragLikeTheMouse(diagram, n3, { x: 200, y: 200 }, racine);
    expect(compte()).toEqual({ dansVue: 1, dansN1: 0 });

    // tout annuler puis tout rétablir : à chaque pas, le nœud est
    // exactement à une place (jamais dupliqué, jamais perdu)
    const coherent = () => {
      const { dansVue, dansN1 } = compte();
      expect(dansVue + dansN1, 'N3 à une seule place').toBe(1);
    };

    while (commandStack.canUndo()) {
      commandStack.undo();
      coherent();
    }
    expect(compte()).toEqual({ dansVue: 1, dansN1: 0 });

    while (commandStack.canRedo()) {
      commandStack.redo();
      coherent();
    }
    expect(compte()).toEqual({ dansVue: 1, dansN1: 0 });
  });

  it('glisser puis « Retirer de la vue » retire bien le nœud (critère 5)', () => {
    const diagram = editor.getDiagram();
    const registry = diagram.get('elementRegistry');
    const modeling = diagram.get('modeling');
    const racine = diagram.get('canvas').getRootElement();
    const shape = registry.get('n-VUE-COOPERATION-N1');

    dragLikeTheMouse(diagram, shape, { x: 10, y: 10 }, racine);
    modeling.removeShape(shape);

    const noeuds = idsOf(editor.save().modele.vues[ 0 ].noeuds);
    expect(noeuds).not.toContain('N1');
  });
});
