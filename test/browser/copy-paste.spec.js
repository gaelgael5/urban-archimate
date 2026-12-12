import { describe, it, expect, afterEach } from 'vitest';

import '../../src/index.ts';
import { clearClip } from '../../src/editor/clipboard.ts';

/**
 * The ticket's example (d68d1b73), plus nesting:
 * - VUE-1: EL-A, EL-B, EL-C, REL-AB (with a bendpoint), REL-BC, and a
 *   note « À revoir »;
 * - VUE-2: EL-C alone;
 * - VUE-3: empty;
 * - VUE-4: EL-P with EL-Q drawn in it;
 * - VUE-5: EL-P alone.
 */
const objet = (cle, nom) => ({
  chemin: `objets/${ cle }.yaml`,
  data: { cle, type: 'processus', nom }
});
const relation = (cle, source, cible) => ({
  chemin: `objets/${ cle }.yaml`,
  data: { cle, type: 'declenchement', source, cible, nom: 'Déclenche' }
});

const TYPES = [
  { chemin: 'types/processus.schema.yaml',
    data: { title: 'Processus', 'x-archimate': 'BusinessProcess' } },
  { chemin: 'types/declenchement.schema.yaml',
    data: { title: 'Déclenchement', 'x-archimate': 'Triggering' } }
];

const DOCUMENTS = {
  'EL-A': objet('EL-A', 'Commande'),
  'EL-B': objet('EL-B', 'Paiement'),
  'EL-C': objet('EL-C', 'Livraison'),
  'EL-P': objet('EL-P', 'Plateforme'),
  'EL-Q': objet('EL-Q', 'Service'),
  'REL-AB': relation('REL-AB', 'EL-A', 'EL-B'),
  'REL-BC': relation('REL-BC', 'EL-B', 'EL-C')
};

/** The data the host holds today (a copy). */
const hostDocument = (cle) => structuredClone(DOCUMENTS[ cle ]);

function exampleModel() {
  return {
    id: 'MOD-COPIE',
    nom: 'Copier coller',
    regles: { chemin: 'regles.yaml', data: { lang: 'fr', defaut: { name: '$.nom' } } },
    graphique: {
      chemin: 'graphique.yaml',
      data: {
        vues: {
          'VUE-1': {
            noeuds: {
              NA: { x: 0, y: 0, l: 150, h: 60 },
              NB: { x: 300, y: 0, l: 160, h: 70 },
              NC: { x: 600, y: 0, l: 150, h: 60 },
              NNOTE: { x: 0, y: 200, l: 180, h: 80 }
            },
            connexions: {
              C1: { points: [ { x: 225, y: -80 } ] }
            }
          },
          'VUE-2': {
            noeuds: { NC2: { x: 100, y: 400, l: 150, h: 60 } }
          },
          'VUE-4': {
            noeuds: {
              NP: { x: 0, y: 0, l: 400, h: 300 },
              NQ: { x: 50, y: 60, l: 150, h: 60 }
            }
          },
          'VUE-5': {
            noeuds: { NP5: { x: 1000, y: 1000, l: 400, h: 300 } }
          }
        }
      }
    },
    types: structuredClone(TYPES),
    documents: Object.keys(DOCUMENTS).map(hostDocument),
    elements: [ 'EL-A', 'EL-B', 'EL-C', 'EL-P', 'EL-Q' ],
    relationships: [ 'REL-AB', 'REL-BC' ],
    vues: [
      {
        id: 'VUE-1', nom: 'Vue 1',
        noeuds: [
          { id: 'NA', element: 'EL-A' },
          { id: 'NB', element: 'EL-B' },
          { id: 'NC', element: 'EL-C' },
          { id: 'NNOTE', note: 'À revoir' }
        ],
        connexions: [
          { id: 'C1', relationship: 'REL-AB', de: 'NA', vers: 'NB' },
          { id: 'C2', relationship: 'REL-BC', de: 'NB', vers: 'NC' }
        ]
      },
      { id: 'VUE-2', nom: 'Vue 2', noeuds: [ { id: 'NC2', element: 'EL-C' } ] },
      { id: 'VUE-3', nom: 'Vue 3' },
      {
        id: 'VUE-4', nom: 'Vue 4',
        noeuds: [
          { id: 'NP', element: 'EL-P', enfants: [ { id: 'NQ', element: 'EL-Q' } ] }
        ]
      },
      { id: 'VUE-5', nom: 'Vue 5', noeuds: [ { id: 'NP5', element: 'EL-P' } ] }
    ]
  };
}

/** Another model: one empty view, and none of the copied objects. */
function otherModel() {
  return {
    id: 'MOD-AUTRE',
    nom: 'Autre',
    regles: { chemin: 'regles.yaml', data: { lang: 'fr', defaut: { name: '$.nom' } } },
    graphique: { chemin: 'graphique.yaml', data: { vues: {} } },
    types: [],
    documents: [],
    elements: [],
    relationships: [],
    vues: [ { id: 'VUE-X', nom: 'Vue X' } ]
  };
}

const elements = [];
let restorePlatform = null;

afterEach(() => {
  while (elements.length) {
    elements.pop().remove();
  }

  restorePlatform?.();
  restorePlatform = null;

  clearClip();
});

async function shown({ readOnly = false, delegates = null, model = exampleModel() } = {}) {
  const element = document.createElement('urban-archimate');
  element.setAttribute('style', 'display:block;width:1200px;height:800px');

  if (readOnly) {
    element.setAttribute('read-only', '');
  }

  if (delegates) {
    element.delegates = delegates;
  }

  document.body.appendChild(element);
  elements.push(element);

  await element.loadModel(model);

  return element;
}

function onMac() {
  Object.defineProperty(navigator, 'platform', { configurable: true, get: () => 'MacIntel' });
  restorePlatform = () => delete navigator.platform;
}

const diagramOf = (element) => element.editor.getDiagram();
const svgOf = (element) => diagramOf(element).get('canvas')._svg;
const registryOf = (element) => diagramOf(element).get('elementRegistry');
const selectionOf = (element) => diagramOf(element).get('selection');
const menuOf = (element) => element.shadowRoot.querySelector('.ua-context-menu');
const entryOf = (element, id) => menuOf(element)?.querySelector(`[data-entry="${ id }"]`);
const noticeOf = (element) => [ ...element.shadowRoot.querySelectorAll('.ua-notice-line') ]
  .map((line) => line.textContent);

/** A shortcut on the drawing, focused as after a click. */
function press(element, key, modifiers = { ctrlKey: true }) {
  diagramOf(element).get('canvas').focus();

  const event = new KeyboardEvent('keydown', {
    key, bubbles: true, cancelable: true, ...modifiers
  });
  svgOf(element).dispatchEvent(event);

  return event;
}

function rightClick(element, target = null, at = { clientX: 300, clientY: 300 }) {
  const node = target ? registryOf(element).getGraphics(target) : svgOf(element);

  const event = new MouseEvent('contextmenu', {
    bubbles: true, cancelable: true, composed: true, button: 2, ...at
  });
  node.dispatchEvent(event);

  return event;
}

/** Drawn nodes (no label, no line) of the displayed view placing a key. */
const nodesOf = (element, cle) => registryOf(element).filter((shape) =>
  !shape.waypoints && !shape.labelTarget && shape.businessObject &&
  shape.businessObject.hostNodeId && shape.businessObject.hostKey === cle);

const linesOf = (element, cle) => registryOf(element).filter((shape) =>
  shape.waypoints && shape.businessObject && shape.businessObject.hostKey === cle);

const notesOf = (element) => registryOf(element).filter((shape) =>
  !shape.labelTarget && shape.businessObject &&
  shape.businessObject.hostNodeId && shape.businessObject.type === 'Label');

/** Element events of the given type. */
function eventsOf(element, type) {
  const events = [];
  element.addEventListener(type, (event) => events.push(event.detail));
  return events;
}

/** Selects the shapes of the given keys in the displayed view. */
function selectKeys(element, cles) {
  selectionOf(element).select(cles.flatMap((cle) => [
    ...nodesOf(element, cle), ...linesOf(element, cle)
  ]));
}

/** Waits for the paste started by a gesture (the `paste` event). */
function nextPaste(element) {
  return new Promise((resolve) => {
    element.addEventListener('paste', (event) => resolve(event.detail), { once: true });
  });
}

/** Ctrl + A, Ctrl + C in VUE-1, open the view, Ctrl + V. */
async function copyVue1PasteInto(element, vueId, modifiers = { ctrlKey: true }) {
  press(element, 'a', modifiers);
  press(element, 'c', modifiers);

  await element.setCurrentVue(vueId);

  const pasted = nextPaste(element);
  press(element, 'v', modifiers);

  return pasted;
}

describe('copier puis coller dans une autre vue (critères 1, 2, 8)', () => {

  it('critère 1 : A et B posés, C pas une seconde fois, les deux relations et la note ; « 1 objet déjà dans la vue »', async () => {
    const element = await shown();

    const report = await copyVue1PasteInto(element, 'VUE-2');

    expect(nodesOf(element, 'EL-A')).toHaveLength(1);
    expect(nodesOf(element, 'EL-B')).toHaveLength(1);
    expect(nodesOf(element, 'EL-C')).toHaveLength(1);
    expect(linesOf(element, 'REL-AB')).toHaveLength(1);
    expect(linesOf(element, 'REL-BC')).toHaveLength(1);

    // B → C se branche sur le C déjà présent
    const [ bc ] = linesOf(element, 'REL-BC');
    expect(bc.target).toBe(registryOf(element).get('n-VUE-2-NC2'));

    const notes = notesOf(element);
    expect(notes).toHaveLength(1);
    expect(notes[ 0 ].businessObject.label).toBe('À revoir');

    expect(report).toMatchObject({
      vueId: 'VUE-2',
      placed: [ 'EL-A', 'EL-B', 'REL-AB', 'REL-BC' ],
      notes: 1,
      frames: 0,
      alreadyInView: [ 'EL-C' ],
      refused: [],
      skipped: []
    });

    expect(noticeOf(element)).toContain('1 objet déjà dans la vue');
  });

  it('les objets collés sont les mêmes objets : mêmes clés, mêmes concepts, aucune nouvelle relation', async () => {
    const element = await shown();
    await copyVue1PasteInto(element, 'VUE-2');

    const [ a ] = nodesOf(element, 'EL-A');
    expect(a.businessObject.elementRef.id).toBe('id-el-a');
    expect(a.businessObject.elementRef.name).toBe('Commande');

    const saved = element.save();
    expect(saved.nouvellesRelations).toEqual([]);
    expect(saved.modele.documents).toHaveLength(7);
  });

  it('critère 2 : positions relatives et tailles de A, B et de la note gardées', async () => {
    const element = await shown();
    await copyVue1PasteInto(element, 'VUE-2');

    const [ a ] = nodesOf(element, 'EL-A');
    const [ b ] = nodesOf(element, 'EL-B');
    const [ note ] = notesOf(element);

    expect([ b.x - a.x, b.y - a.y ]).toEqual([ 300, 0 ]);
    expect([ note.x - a.x, note.y - a.y ]).toEqual([ 0, 200 ]);

    expect([ a.width, a.height ]).toEqual([ 150, 60 ]);
    expect([ b.width, b.height ]).toEqual([ 160, 70 ]);
    expect([ note.width, note.height ]).toEqual([ 180, 80 ]);
  });

  it('le coude de A → B (collée avec ses deux extrémités) suit le groupe ; son étiquette existe', async () => {
    const element = await shown();
    await copyVue1PasteInto(element, 'VUE-2');

    const [ a ] = nodesOf(element, 'EL-A');
    const [ ab ] = linesOf(element, 'REL-AB');

    const bends = ab.waypoints.slice(1, -1).map((point) => [ point.x - a.x, point.y - a.y ]);
    expect(bends).toEqual([ [ 225, -80 ] ]);

    // les extrémités sont rognées sur le bord des blocs
    expect(ab.waypoints[ 0 ].y).toBeLessThan(a.y + 30);

    expect(registryOf(element).get(`${ ab.id }_label_0`)?.businessObject)
      .toBe(ab.businessObject);
  });

  it('critère 8 : save() rend les nouveaux nœuds dans la vue 2, sans identifiant en double, nouvellesRelations vide', async () => {
    const element = await shown();
    await copyVue1PasteInto(element, 'VUE-2');

    const { modele, graphique, nouvellesRelations } = element.save();

    expect(nouvellesRelations).toEqual([]);

    const vue2 = modele.vues.find((vue) => vue.id === 'VUE-2');
    const ids = vue2.noeuds.map((noeud) => noeud.id);

    expect(new Set(ids).size).toBe(ids.length);
    expect(vue2.noeuds.map((noeud) => noeud.element || `note:${ noeud.note }`).sort())
      .toEqual([ 'EL-A', 'EL-B', 'EL-C', 'note:À revoir' ]);
    expect(vue2.connexions.map((connexion) => connexion.relationship).sort())
      .toEqual([ 'REL-AB', 'REL-BC' ]);

    const connexionIds = vue2.connexions.map((connexion) => connexion.id);
    expect(new Set([ ...ids, ...connexionIds ]).size).toBe(ids.length + connexionIds.length);

    for (const id of ids) {
      expect(graphique.data?.vues?.[ 'VUE-2' ]?.noeuds?.[ id ] ||
        graphique.vues[ 'VUE-2' ].noeuds[ id ]).toBeTruthy();
    }

    // la vue 1 n'a pas bougé
    expect(modele.vues.find((vue) => vue.id === 'VUE-1').noeuds.map((noeud) => noeud.id))
      .toEqual([ 'NA', 'NB', 'NC', 'NNOTE' ]);
  });

  it('une seule opération : changed part une fois ; ce qui est collé devient la sélection', async () => {
    const element = await shown();

    press(element, 'a');
    press(element, 'c');
    await element.setCurrentVue('VUE-2');

    const changed = eventsOf(element, 'changed');
    const selections = eventsOf(element, 'selection');

    const pasted = nextPaste(element);
    press(element, 'v');
    await pasted;

    expect(changed).toEqual([ { scope: 'graphics' } ]);
    expect(selections.at(-1).count).toBe(5); // A, B, la note, A → B, B → C
  });

  it('copy() rend le nombre d\'objets copiés et émet copy', async () => {
    const element = await shown();
    const copies = eventsOf(element, 'copy');

    element.selectAll();

    expect(element.copy()).toBe(6);
    expect(copies).toEqual([ { count: 6 } ]);
  });
});

describe('annuler (critère 3)', () => {

  it('Ctrl + Z juste après : tout le collage disparaît d\'un coup, la vue 2 redevient C seul', async () => {
    const element = await shown();
    await copyVue1PasteInto(element, 'VUE-2');

    press(element, 'z');

    expect(nodesOf(element, 'EL-A')).toEqual([]);
    expect(nodesOf(element, 'EL-B')).toEqual([]);
    expect(linesOf(element, 'REL-AB')).toEqual([]);
    expect(linesOf(element, 'REL-BC')).toEqual([]);
    expect(notesOf(element)).toEqual([]);
    expect(nodesOf(element, 'EL-C')).toHaveLength(1);

    const vue2 = element.save().modele.vues.find((vue) => vue.id === 'VUE-2');
    expect(vue2.noeuds).toEqual([ { id: 'NC2', element: 'EL-C' } ]);
    expect(vue2.connexions).toBeUndefined();

    // et rétablir remet tout
    diagramOf(element).get('commandStack').redo();
    expect(nodesOf(element, 'EL-A')).toHaveLength(1);
    expect(linesOf(element, 'REL-BC')).toHaveLength(1);
    expect(notesOf(element)).toHaveLength(1);
  });
});

describe('les relations collées (critères 4, 5)', () => {

  it('critère 4 : A et B seuls copiés : A, B et A → B posés dans une vue vide, pas B → C', async () => {
    const element = await shown();

    selectKeys(element, [ 'EL-A', 'EL-B' ]);
    expect(element.copy()).toBe(3);

    await element.setCurrentVue('VUE-3');
    const report = await element.paste();

    expect(nodesOf(element, 'EL-A')).toHaveLength(1);
    expect(nodesOf(element, 'EL-B')).toHaveLength(1);
    expect(linesOf(element, 'REL-AB')).toHaveLength(1);
    expect(linesOf(element, 'REL-BC')).toEqual([]);
    expect(report.placed).toEqual([ 'EL-A', 'EL-B', 'REL-AB' ]);
  });

  it('critère 5 : la relation B → C seule dans une vue vide : rien n\'est posé, la relation est laissée de côté', async () => {
    const element = await shown();

    selectKeys(element, [ 'REL-BC' ]);
    expect(element.copy()).toBe(1);

    await element.setCurrentVue('VUE-3');
    const changed = eventsOf(element, 'changed');
    const stack = diagramOf(element).get('commandStack');

    const report = await element.paste();

    expect(registryOf(element).getAll().filter((shape) => shape.businessObject?.hostKey))
      .toEqual([]);
    expect(report.placed).toEqual([]);
    expect(report.skipped).toEqual([ {
      key: 'REL-BC',
      label: 'Déclenche',
      reason: 'ses extrémités « Paiement » et « Livraison » ne sont pas dans la vue'
    } ]);

    // rien à annuler, aucun événement changed
    expect(stack.canUndo()).toBe(false);
    expect(changed).toEqual([]);

    expect(noticeOf(element)).toEqual([
      'Rien n\'a été collé',
      '« Déclenche » laissé de côté : ses extrémités « Paiement » et « Livraison » ne sont pas dans la vue'
    ]);
  });

  it('une relation dont une extrémité est déjà dans la vue s\'y branche', async () => {
    const element = await shown();

    selectKeys(element, [ 'EL-B', 'REL-BC' ]);
    element.copy();

    await element.setCurrentVue('VUE-2');
    const report = await element.paste();

    expect(report.placed).toEqual([ 'EL-B', 'REL-BC' ]);
    expect(linesOf(element, 'REL-BC')[ 0 ].target)
      .toBe(registryOf(element).get('n-VUE-2-NC2'));
  });

  it('coller deux fois dans la même vue ne double rien des objets (seules les notes sont nouvelles)', async () => {
    const element = await shown();

    element.selectAll();
    element.copy();

    const report = await element.paste();

    expect(report.placed).toEqual([]);
    expect(report.alreadyInView.sort()).toEqual([ 'EL-A', 'EL-B', 'EL-C', 'REL-AB', 'REL-BC' ]);
    expect(report.notes).toBe(1);
    expect(nodesOf(element, 'EL-A')).toHaveLength(1);
    expect(linesOf(element, 'REL-AB')).toHaveLength(1);
    expect(noticeOf(element)).toContain('5 objets déjà dans la vue');
  });
});

describe('le délégué paste (critères 6, 7, 9)', () => {

  it('appelé une fois, avec les clés à poser et la vue cible', async () => {
    const calls = [];
    const element = await shown({
      delegates: {
        paste: (keys, context) => {
          calls.push({ keys, context });
          return { objects: keys.map(hostDocument) };
        }
      }
    });

    await copyVue1PasteInto(element, 'VUE-2');

    expect(calls).toHaveLength(1);
    expect(calls[ 0 ].keys).toEqual([ 'EL-A', 'EL-B', 'REL-AB', 'REL-BC' ]);
    expect(calls[ 0 ].context).toMatchObject({ vueId: 'VUE-2', elementsVue: [ 'EL-C' ] });
    expect(calls[ 0 ].context.elements).toContain('EL-A');
  });

  it('critère 6 : l\'hôte refuse B : A et la note posés, B non, A → B laissée de côté ; le refus nomme B et sa raison', async () => {
    const element = await shown({
      delegates: {
        paste: (keys) => ({
          objects: keys.filter((key) => key !== 'EL-B').map(hostDocument),
          refused: [ { key: 'EL-B', reason: 'type interdit par le point de vue' } ]
        })
      }
    });

    selectKeys(element, [ 'EL-A', 'EL-B' ]);
    selectionOf(element).select([ ...selectionOf(element).get(), ...notesOf(element) ]);
    element.copy();

    await element.setCurrentVue('VUE-3');
    const report = await element.paste();

    expect(nodesOf(element, 'EL-A')).toHaveLength(1);
    expect(notesOf(element)).toHaveLength(1);
    expect(nodesOf(element, 'EL-B')).toEqual([]);
    expect(linesOf(element, 'REL-AB')).toEqual([]);

    expect(report.refused).toEqual([
      { key: 'EL-B', label: 'Paiement', reason: 'type interdit par le point de vue' }
    ]);
    expect(report.skipped).toEqual([ {
      key: 'REL-AB',
      label: 'Déclenche',
      reason: 'son extrémité « Paiement » n\'est pas dans la vue'
    } ]);

    expect(noticeOf(element)).toContain('« Paiement » refusé : type interdit par le point de vue');
  });

  it('critère 7 : l\'hôte rend A avec un nom changé depuis la copie : le nouveau nom est dessiné', async () => {
    const element = await shown({
      delegates: {
        paste: (keys) => ({
          objects: keys.map((key) => {
            const ref = hostDocument(key);
            if (key === 'EL-A') {
              ref.data.nom = 'Commande client';
            }
            return ref;
          })
        })
      }
    });

    selectKeys(element, [ 'EL-A' ]);
    element.copy();

    await element.setCurrentVue('VUE-3');
    await element.paste();

    const [ a ] = nodesOf(element, 'EL-A');
    expect(a.businessObject.elementRef.name).toBe('Commande client');
    expect(registryOf(element).getGraphics(a).textContent).toContain('Commande client');

    // c'est le même objet : sa donnée suit partout
    expect(element.save().modele.documents).toContain('objets/EL-A.yaml');
    await element.setCurrentVue('VUE-1');
    expect(nodesOf(element, 'EL-A')[ 0 ].businessObject.elementRef.name).toBe('Commande client');
  });

  it('une clé ni acceptée ni refusée est laissée de côté', async () => {
    const element = await shown({
      delegates: {
        paste: (keys) => ({ objects: keys.filter((key) => key !== 'EL-B').map(hostDocument) })
      }
    });

    selectKeys(element, [ 'EL-A', 'EL-B' ]);
    element.copy();

    await element.setCurrentVue('VUE-3');
    const report = await element.paste();

    expect(report.placed).toEqual([ 'EL-A' ]);
    expect(report.skipped.map((issue) => [ issue.key, issue.reason ])).toEqual([
      [ 'EL-B', 'l\'hôte ne l\'a pas rendu' ],
      [ 'REL-AB', 'son extrémité « Paiement » n\'est pas dans la vue' ]
    ]);
  });

  it('une réponse mal formée rejette paste() : rien n\'est posé, le message le dit', async () => {
    const element = await shown({ delegates: { paste: () => [ 'EL-A' ] } });

    selectKeys(element, [ 'EL-A' ]);
    element.copy();

    await element.setCurrentVue('VUE-3');

    await expect(element.paste()).rejects.toThrow(TypeError);
    expect(nodesOf(element, 'EL-A')).toEqual([]);
    expect(element.shadowRoot.querySelector('.ua-notice-error')).not.toBeNull();
    expect(diagramOf(element).get('commandStack').canUndo()).toBe(false);
  });

  it('critère 9 : copier, l\'hôte recrée l\'élément et charge un autre modèle, coller : les objets arrivent par le délégué', async () => {
    const first = await shown();

    selectKeys(first, [ 'EL-A', 'EL-B' ]);
    expect(first.copy()).toBe(3);

    // l'hôte recrée l'élément (après « Enregistrer ») et ouvre un autre modèle
    first.remove();
    elements.length = 0;

    const calls = [];
    const second = await shown({
      model: otherModel(),
      delegates: {
        paste: (keys, context) => {
          calls.push({ keys, context });
          return {
            objects: keys.map(hostDocument),
            schemas: structuredClone(TYPES)
          };
        }
      }
    });

    expect(second.canPaste()).toBe(true);

    const report = await second.paste();

    expect(calls).toHaveLength(1);
    expect(calls[ 0 ].keys).toEqual([ 'EL-A', 'EL-B', 'REL-AB' ]);
    expect(calls[ 0 ].context.vueId).toBe('VUE-X');

    expect(report.placed).toEqual([ 'EL-A', 'EL-B', 'REL-AB' ]);
    expect(nodesOf(second, 'EL-A')[ 0 ].businessObject.elementRef.name).toBe('Commande');
    expect(linesOf(second, 'REL-AB')).toHaveLength(1);

    const saved = second.save();
    expect(saved.modele.documents.sort())
      .toEqual([ 'objets/EL-A.yaml', 'objets/EL-B.yaml', 'objets/REL-AB.yaml' ]);
    expect(saved.modele.elements).toEqual([ 'EL-A', 'EL-B' ]);
    expect(saved.modele.relationships).toEqual([ 'REL-AB' ]);
    expect(saved.nouvellesRelations).toEqual([]);
  });
});

describe('sans le délégué paste (critère 13)', () => {

  it('dans un autre modèle, les objets absents du modèle chargé sont laissés de côté', async () => {
    const first = await shown();
    selectKeys(first, [ 'EL-A' ]);
    first.copy();

    const second = await shown({ model: otherModel() });
    const report = await second.paste();

    expect(report.placed).toEqual([]);
    expect(report.skipped).toEqual([
      { key: 'EL-A', label: 'Commande', reason: 'absent du modèle chargé' }
    ]);
  });
});

describe('imbrication', () => {

  it('un élément copié avec ce qui est dessiné dedans : l\'enfant reste dedans, à la même place relative', async () => {
    const element = await shown();
    await element.setCurrentVue('VUE-4');

    selectKeys(element, [ 'EL-P' ]);
    expect(element.copy()).toBe(2); // P et Q, dessiné dans P

    await element.setCurrentVue('VUE-3');
    await element.paste({ x: 500, y: 400 });

    const [ p ] = nodesOf(element, 'EL-P');
    const [ q ] = nodesOf(element, 'EL-Q');

    expect([ p.x, p.y ]).toEqual([ 500, 400 ]);
    expect(q.host).toBe(p);
    expect([ q.x - p.x, q.y - p.y ]).toEqual([ 50, 60 ]);

    const vue3 = element.save().modele.vues.find((vue) => vue.id === 'VUE-3');
    expect(vue3.noeuds).toHaveLength(1);
    expect(vue3.noeuds[ 0 ].element).toBe('EL-P');
    expect(vue3.noeuds[ 0 ].enfants.map((enfant) => enfant.element)).toEqual([ 'EL-Q' ]);

    // une seule annulation retire le parent et l'enfant
    press(element, 'z');
    expect(nodesOf(element, 'EL-P')).toEqual([]);
    expect(nodesOf(element, 'EL-Q')).toEqual([]);
    expect(element.save().modele.vues.find((vue) => vue.id === 'VUE-3').noeuds).toBeUndefined();
  });

  it('l\'enfant seul, collé dans une vue où son parent est déjà : il s\'y range', async () => {
    const element = await shown();
    await element.setCurrentVue('VUE-4');

    selectKeys(element, [ 'EL-Q' ]);
    expect(element.copy()).toBe(1);

    await element.setCurrentVue('VUE-5');
    const report = await element.paste({ x: 0, y: 0 });

    const [ p ] = nodesOf(element, 'EL-P');
    const [ q ] = nodesOf(element, 'EL-Q');

    expect(report.placed).toEqual([ 'EL-Q' ]);
    expect(q.host).toBe(p);
    expect([ q.x - p.x, q.y - p.y ]).toEqual([ 50, 60 ]);
  });

  it('l\'enfant seul, dans une vue sans son parent : posé à la racine, au point visé', async () => {
    const element = await shown();
    await element.setCurrentVue('VUE-4');

    selectKeys(element, [ 'EL-Q' ]);
    element.copy();

    await element.setCurrentVue('VUE-3');
    await element.paste({ x: 10, y: 20 });

    const [ q ] = nodesOf(element, 'EL-Q');
    expect(q.host).toBeFalsy();
    expect([ q.x, q.y ]).toEqual([ 10, 20 ]);
  });
});

describe('où le groupe est collé', () => {

  it('paste({ x, y }) : le coin haut gauche du groupe va au point donné', async () => {
    const element = await shown();
    element.selectAll();
    element.copy();

    await element.setCurrentVue('VUE-3');
    await element.paste({ x: 1000, y: 500 });

    const [ a ] = nodesOf(element, 'EL-A');
    const [ b ] = nodesOf(element, 'EL-B');

    // le groupe commence à A (0, 0) dans la vue 1 : le coude monte à y = -80, il ne compte pas
    expect([ a.x, a.y ]).toEqual([ 1000, 500 ]);
    expect([ b.x, b.y ]).toEqual([ 1300, 500 ]);
  });

  it('par le menu : le coin haut gauche du groupe tombe au point du clic droit', async () => {
    const element = await shown();
    element.selectAll();
    element.copy();

    await element.setCurrentVue('VUE-3');

    const canvas = diagramOf(element).get('canvas');
    const viewbox = canvas.viewbox();
    const rect = element.shadowRoot.querySelector('.ua-canvas').getBoundingClientRect();
    const at = { clientX: rect.left + 200, clientY: rect.top + 150 };

    rightClick(element, null, at);
    expect(entryOf(element, 'paste').disabled).toBe(false);

    const pasted = nextPaste(element);
    entryOf(element, 'paste').click();
    await pasted;

    const [ a ] = nodesOf(element, 'EL-A');
    expect(a.x).toBe(Math.round(viewbox.x + 200 / viewbox.scale));
    expect(a.y).toBe(Math.round(viewbox.y + 150 / viewbox.scale));
  });

  it('au clavier : sous le pointeur s\'il est sur le dessin, sinon au centre de la partie visible', async () => {
    const element = await shown();
    selectKeys(element, [ 'EL-A' ]);
    element.copy();

    await element.setCurrentVue('VUE-3');

    const canvas = diagramOf(element).get('canvas');
    const host = element.shadowRoot.querySelector('.ua-canvas');
    const rect = host.getBoundingClientRect();

    // pointeur hors du dessin : centré
    let viewbox = canvas.viewbox();
    let pasted = nextPaste(element);
    press(element, 'v');
    await pasted;

    let [ a ] = nodesOf(element, 'EL-A');
    expect(Math.abs(a.x + 75 - (viewbox.x + viewbox.width / 2))).toBeLessThanOrEqual(1);
    expect(Math.abs(a.y + 30 - (viewbox.y + viewbox.height / 2))).toBeLessThanOrEqual(1);

    press(element, 'z');
    expect(nodesOf(element, 'EL-A')).toEqual([]);

    // pointeur sur le dessin : sous le pointeur
    host.dispatchEvent(new PointerEvent('pointermove', {
      bubbles: true, clientX: rect.left + 100, clientY: rect.top + 80
    }));

    viewbox = canvas.viewbox();
    pasted = nextPaste(element);
    press(element, 'v');
    await pasted;

    [ a ] = nodesOf(element, 'EL-A');
    expect(a.x).toBe(Math.round(viewbox.x + 100 / viewbox.scale));
    expect(a.y).toBe(Math.round(viewbox.y + 80 / viewbox.scale));
  });
});

describe('le menu du clic droit et la lecture seule (critères 10, 12)', () => {

  it('« Copier » grisée sans sélection ; « Coller » grisée tant que rien n\'est copié', async () => {
    const element = await shown();

    rightClick(element);

    expect(entryOf(element, 'copy').disabled).toBe(true);
    expect(entryOf(element, 'paste').disabled).toBe(true);
    expect(entryOf(element, 'select-all').disabled).toBe(false);

    expect([ ...menuOf(element).querySelectorAll('[data-entry]') ].map((entry) => entry.dataset.entry))
      .toEqual([ 'copy', 'paste', 'select-all', 'align' ]);
    expect(entryOf(element, 'align').disabled).toBe(true);
    expect(entryOf(element, 'copy').textContent).toContain('Ctrl + C');
  });

  it('« Copier » du menu copie la sélection ; « Coller » devient possible', async () => {
    const element = await shown();
    const [ a ] = nodesOf(element, 'EL-A');

    rightClick(element, a);
    expect(entryOf(element, 'copy').disabled).toBe(false);
    entryOf(element, 'copy').click();

    expect(element.canPaste()).toBe(true);

    rightClick(element);
    expect(entryOf(element, 'paste').disabled).toBe(false);
  });

  it('Ctrl + C sans sélection ne fait rien : la copie précédente reste', async () => {
    const element = await shown();
    const copies = eventsOf(element, 'copy');

    selectKeys(element, [ 'EL-A' ]);
    press(element, 'c');
    selectionOf(element).select([]);
    press(element, 'c');

    expect(copies).toEqual([ { count: 1 } ]);
    expect(element.copy()).toBe(0);
    expect(element.canPaste()).toBe(true);
  });

  it('critère 10 : en lecture seule, Copier marche, Coller grisée, Ctrl + V sans effet', async () => {
    const element = await shown({ readOnly: true });
    const copies = eventsOf(element, 'copy');

    press(element, 'a');
    press(element, 'c');
    expect(copies).toEqual([ { count: 6 } ]);

    await element.setCurrentVue('VUE-2');

    expect(element.canPaste()).toBe(false);
    rightClick(element);
    expect(entryOf(element, 'paste').disabled).toBe(true);

    const pastes = eventsOf(element, 'paste');
    press(element, 'v');
    expect(await element.paste()).toBeNull();
    expect(pastes).toEqual([]);
    expect(nodesOf(element, 'EL-A')).toEqual([]);
  });

  it('critère 12 : sur macOS, Cmd + C et Cmd + V donnent le même résultat ; le menu affiche ⌘', async () => {
    onMac();
    const element = await shown();

    const report = await copyVue1PasteInto(element, 'VUE-2', { metaKey: true });

    expect(report.placed).toEqual([ 'EL-A', 'EL-B', 'REL-AB', 'REL-BC' ]);
    expect(report.alreadyInView).toEqual([ 'EL-C' ]);

    rightClick(element);
    expect(entryOf(element, 'copy').textContent).toContain('⌘ C');
    expect(entryOf(element, 'paste').textContent).toContain('⌘ V');
  });

  it('critère 11 : dans l\'édition d\'un libellé, Ctrl + C et Ctrl + V restent au texte', async () => {
    const element = await shown();
    const directEditing = diagramOf(element).get('directEditing');

    selectKeys(element, [ 'EL-A' ]);
    element.copy();

    directEditing.activate(registryOf(element).get('n-VUE-1-NB'));

    const copies = eventsOf(element, 'copy');
    const pastes = eventsOf(element, 'paste');
    const field = element.shadowRoot.querySelector('.djs-direct-editing-content');

    for (const key of [ 'c', 'v' ]) {
      const event = new KeyboardEvent('keydown', {
        key, ctrlKey: true, bubbles: true, cancelable: true
      });
      field.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(false);
    }

    await Promise.resolve();
    expect(copies).toEqual([]);
    expect(pastes).toEqual([]);

    directEditing.cancel();
  });
});

describe('les raccourcis quand le focus n\'est pas sur le dessin', () => {

  const tabLabelOf = (element, vueId) => element.shadowRoot
    .querySelector(`.ua-vue-onglet[data-vue-id="${ vueId }"] .ua-vue-nom`);

  function keydownOn(target, key, modifiers = { ctrlKey: true }) {
    const event = new KeyboardEvent('keydown', {
      key, bubbles: true, cancelable: true, composed: true, ...modifiers
    });
    target.dispatchEvent(event);

    return event;
  }

  it('un clic sur un onglet donne le focus au dessin, sans anneau de focus : Ctrl + V y colle aussitôt', async () => {
    const element = await shown();
    press(element, 'a');
    press(element, 'c');

    // as after a click on something that takes no focus
    element.shadowRoot.activeElement?.blur();

    const label = tabLabelOf(element, 'VUE-2');
    const changed = new Promise((resolve) =>
      element.addEventListener('vue-changed', resolve, { once: true }));

    label.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true }));
    label.click();
    await changed;

    expect(element.shadowRoot.activeElement).toBe(svgOf(element));
    expect(element.shadowRoot.querySelector('.ua-canvas').classList
      .contains('ua-canvas-focus-souris')).toBe(true);

    const pasted = nextPaste(element);
    keydownOn(element.shadowRoot.activeElement, 'v');
    const report = await pasted;

    expect(report.vueId).toBe('VUE-2');
    expect(report.placed).toEqual([ 'EL-A', 'EL-B', 'REL-AB', 'REL-BC' ]);
  });

  it('focus sur un bouton du composant : Ctrl + V et Cmd + V collent, Ctrl + A sélectionne tout', async () => {
    const element = await shown();
    selectKeys(element, [ 'EL-A' ]);
    element.copy();

    await element.setCurrentVue('VUE-3');

    const zoom = element.shadowRoot.querySelector('.ua-zoom-bouton');
    zoom.focus();

    let pasted = nextPaste(element);
    expect(keydownOn(zoom, 'v').defaultPrevented).toBe(true);
    expect((await pasted).placed).toEqual([ 'EL-A' ]);

    pasted = nextPaste(element);
    expect(keydownOn(zoom, 'v', { metaKey: true }).defaultPrevented).toBe(true);
    expect((await pasted).alreadyInView).toEqual([ 'EL-A' ]);

    selectionOf(element).select([]);
    expect(keydownOn(zoom, 'a').defaultPrevented).toBe(true);
    expect(selectionOf(element).get().length).toBeGreaterThan(0);
  });

  it('dans un champ du composant, ou avec du texte sélectionné, les raccourcis restent au texte', async () => {
    const element = await shown();
    selectKeys(element, [ 'EL-A' ]);
    element.copy();

    const copies = eventsOf(element, 'copy');
    const pastes = eventsOf(element, 'paste');

    // the name field of a new view
    element.shadowRoot.querySelector('.ua-vue-ajouter').click();
    const field = element.shadowRoot.querySelector('.ua-vue-ajout-formulaire input');

    for (const key of [ 'a', 'c', 'v' ]) {
      expect(keydownOn(field, key).defaultPrevented).toBe(false);
    }

    // text selected on a tab, focus on a button: Ctrl + C copies the text
    const range = document.createRange();
    range.selectNodeContents(tabLabelOf(element, 'VUE-1'));
    document.getSelection().removeAllRanges();
    document.getSelection().addRange(range);

    const zoom = element.shadowRoot.querySelector('.ua-zoom-bouton');
    zoom.focus();
    expect(keydownOn(zoom, 'c').defaultPrevented).toBe(false);

    document.getSelection().removeAllRanges();

    await Promise.resolve();
    expect(copies).toEqual([]);
    expect(pastes).toEqual([]);
  });
});
