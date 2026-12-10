import { describe, it, expect, afterEach } from 'vitest';

import '../../src/index.ts';

/**
 * Two views. VUE-1 places three elements (EL-A, EL-B, EL-C), two
 * relations (REL-AB, REL-BC, both named: each has a drawn label) and
 * a note: six objects. VUE-2 places two other elements (EL-D, EL-E).
 */
function twoViewModel() {
  const objet = (cle, nom) => ({
    chemin: `objets/${ cle }.yaml`,
    data: { cle, type: 'processus', nom }
  });
  const relation = (cle, source, cible) => ({
    chemin: `objets/${ cle }.yaml`,
    data: { cle, type: 'declenchement', source, cible, nom: 'Déclenche' }
  });

  return {
    id: 'MOD-TOUT',
    nom: 'Tout sélectionner',
    regles: { chemin: 'regles.yaml', data: { lang: 'fr', defaut: { name: '$.nom' } } },
    graphique: {
      chemin: 'graphique.yaml',
      data: {
        vues: {
          'VUE-1': {
            noeuds: {
              NA: { x: 0, y: 0, l: 150, h: 60 },
              NB: { x: 300, y: 0, l: 150, h: 60 },
              NC: { x: 600, y: 0, l: 150, h: 60 },
              NNOTE: { x: 0, y: 200, l: 150, h: 60 }
            }
          },
          'VUE-2': {
            noeuds: {
              ND: { x: 0, y: 0, l: 150, h: 60 },
              NE: { x: 300, y: 0, l: 150, h: 60 }
            }
          }
        }
      }
    },
    types: [
      { chemin: 'types/processus.schema.yaml',
        data: { title: 'Processus', 'x-archimate': 'BusinessProcess' } },
      { chemin: 'types/declenchement.schema.yaml',
        data: { title: 'Déclenchement', 'x-archimate': 'Triggering' } }
    ],
    documents: [
      objet('EL-A', 'Commande'),
      objet('EL-B', 'Paiement'),
      objet('EL-C', 'Livraison'),
      objet('EL-D', 'Retour'),
      objet('EL-E', 'Avoir'),
      relation('REL-AB', 'EL-A', 'EL-B'),
      relation('REL-BC', 'EL-B', 'EL-C')
    ],
    elements: [ 'EL-A', 'EL-B', 'EL-C', 'EL-D', 'EL-E' ],
    relationships: [ 'REL-AB', 'REL-BC' ],
    vues: [
      {
        id: 'VUE-1', nom: 'Vue 1',
        noeuds: [
          { id: 'NA', element: 'EL-A' },
          { id: 'NB', element: 'EL-B' },
          { id: 'NC', element: 'EL-C' },
          { id: 'NNOTE', note: 'À vérifier' }
        ],
        connexions: [
          { id: 'C1', relationship: 'REL-AB', de: 'NA', vers: 'NB' },
          { id: 'C2', relationship: 'REL-BC', de: 'NB', vers: 'NC' }
        ]
      },
      {
        id: 'VUE-2', nom: 'Vue 2',
        noeuds: [
          { id: 'ND', element: 'EL-D' },
          { id: 'NE', element: 'EL-E' }
        ]
      }
    ]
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
});

async function shown({ readOnly = false } = {}) {
  const element = document.createElement('urban-archimate');
  element.setAttribute('style', 'display:block;width:1200px;height:800px');

  if (readOnly) {
    element.setAttribute('read-only', '');
  }

  document.body.appendChild(element);
  elements.push(element);

  await element.loadModel(twoViewModel());

  return element;
}

/** macOS as diagram-js detects it (navigator.platform). */
function onMac() {
  Object.defineProperty(navigator, 'platform', { configurable: true, get: () => 'MacIntel' });
  restorePlatform = () => delete navigator.platform;
}

const diagramOf = (element) => element.editor.getDiagram();
const svgOf = (element) => diagramOf(element).get('canvas')._svg;
const registryOf = (element) => diagramOf(element).get('elementRegistry');
const selectedOf = (element) => diagramOf(element).get('selection').get();
const menuOf = (element) => element.shadowRoot.querySelector('.ua-context-menu');
const entryOf = (element, id) => menuOf(element)?.querySelector(`[data-entry="${ id }"]`);

/** Keys (or 'note') of the selected objects, sorted. */
const selectedKeys = (element) => selectedOf(element)
  .map((selected) => selected.businessObject.hostKey || 'note')
  .sort();

/** Selection events dispatched by the element. */
function selectionEvents(element) {
  const events = [];
  element.addEventListener('selection', (event) => events.push(event.detail));
  return events;
}

/** Ctrl + A (or Cmd + A) on the drawing, focused as after a click. */
function pressSelectAll(element, modifiers = { ctrlKey: true }) {
  diagramOf(element).get('canvas').focus();

  const event = new KeyboardEvent('keydown', {
    key: 'a', bubbles: true, cancelable: true, ...modifiers
  });
  svgOf(element).dispatchEvent(event);

  return event;
}

/** Right click on a diagram element (its graphics), or on the background. */
function rightClick(element, target = null, at = { clientX: 300, clientY: 300 }, modifiers = {}) {
  const node = target ? registryOf(element).getGraphics(target) : svgOf(element);

  const event = new MouseEvent('contextmenu', {
    bubbles: true, cancelable: true, composed: true, button: 2, ...at, ...modifiers
  });
  node.dispatchEvent(event);

  return event;
}

const ALL_OF_VUE_1 = [ 'EL-A', 'EL-B', 'EL-C', 'REL-AB', 'REL-BC', 'note' ].sort();

describe('Ctrl + A (Cmd + A sur Mac) — tout sélectionner (ticket 01b1fba0)', () => {

  it('sélectionne les six objets de la vue affichée, relations et note comprises, sans les étiquettes', async () => {
    const element = await shown();
    const events = selectionEvents(element);

    const event = pressSelectAll(element);

    expect(event.defaultPrevented).toBe(true);
    expect(selectedKeys(element)).toEqual(ALL_OF_VUE_1);
    expect(selectedOf(element).some((selected) => selected.labelTarget)).toBe(false);

    // les étiquettes des relations existent mais ne comptent pas
    expect(registryOf(element).getAll().some((shape) => shape.labelTarget)).toBe(true);

    expect(events).toHaveLength(1);
    expect(events[ 0 ].count).toBe(6);
    expect(events[ 0 ].elements.map((entry) => entry.kind).sort())
      .toEqual([ 'connection', 'connection', 'node', 'node', 'node', 'note' ]);
  });

  it('ne prend rien des autres vues', async () => {
    const element = await shown();

    pressSelectAll(element);
    expect(selectedKeys(element)).not.toContain('EL-D');

    await element.setCurrentVue('VUE-2');
    pressSelectAll(element);
    expect(selectedKeys(element)).toEqual([ 'EL-D', 'EL-E' ]);
  });

  it('Cmd + A fait de même', async () => {
    const element = await shown();

    pressSelectAll(element, { metaKey: true });

    expect(selectedKeys(element)).toEqual(ALL_OF_VUE_1);
  });

  it('dans l\'édition d\'un libellé, Ctrl + A garde son effet sur le texte', async () => {
    const element = await shown();
    const directEditing = diagramOf(element).get('directEditing');

    directEditing.activate(registryOf(element).get('n-VUE-1-NA'));
    expect(directEditing.isActive()).toBe(true);

    const events = selectionEvents(element);
    const field = element.shadowRoot.querySelector('.djs-direct-editing-content');
    const event = new KeyboardEvent('keydown', {
      key: 'a', ctrlKey: true, bubbles: true, cancelable: true
    });
    field.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(false);
    expect(events).toEqual([]);
    expect(selectedKeys(element)).not.toEqual(ALL_OF_VUE_1);

    directEditing.cancel();
  });

  it('vue vide : rien n\'est sélectionné, aucun événement', async () => {
    const element = await shown();
    await element.editor.addVue('Vide');

    const events = selectionEvents(element);

    pressSelectAll(element);

    expect(selectedOf(element)).toEqual([]);
    expect(events).toEqual([]);
    expect(element.selectAll()).toBe(0);
    expect(events).toEqual([]);
  });

  it('marche en lecture seule', async () => {
    const element = await shown({ readOnly: true });
    const events = selectionEvents(element);

    pressSelectAll(element);

    expect(selectedKeys(element)).toEqual(ALL_OF_VUE_1);
    expect(events.at(-1).count).toBe(6);
  });
});

describe('selectAll() — le même geste pour l\'hôte', () => {

  it('même sélection et même événement que Ctrl + A ; rend le nombre d\'objets', async () => {
    const element = await shown();
    const events = selectionEvents(element);

    expect(element.selectAll()).toBe(6);

    expect(selectedKeys(element)).toEqual(ALL_OF_VUE_1);
    expect(events).toHaveLength(1);
    expect(events[ 0 ].count).toBe(6);

    expect(element.editor.selectAll()).toBe(6);
  });

  it('ne modifie pas le modèle', async () => {
    const element = await shown();
    const before = JSON.stringify(element.save());
    const changed = [];
    element.addEventListener('changed', (event) => changed.push(event));

    element.selectAll();

    expect(JSON.stringify(element.save())).toBe(before);
    expect(changed).toEqual([]);
  });

  it('sans modèle ou sur un élément jamais attaché : 0', async () => {
    const vide = document.createElement('urban-archimate');
    vide.setAttribute('style', 'display:block;width:800px;height:600px');
    document.body.appendChild(vide);
    elements.push(vide);
    expect(vide.selectAll()).toBe(0);

    const detache = document.createElement('urban-archimate');
    await detache.loadModel(twoViewModel());
    expect(detache.selectAll()).toBe(0);
  });
});

describe('menu du clic droit', () => {

  it('clic droit sur le fond : le menu du composant, pas celui du navigateur ; « Tout sélectionner » sélectionne tout', async () => {
    const element = await shown();

    const event = rightClick(element);

    expect(event.defaultPrevented).toBe(true);
    expect(menuOf(element)).not.toBeNull();

    const entry = entryOf(element, 'select-all');
    expect(entry.textContent).toContain('Tout sélectionner');
    expect(entry.querySelector('.ua-context-menu-shortcut').textContent).toBe('Ctrl + A');
    expect(entry.disabled).toBe(false);

    const events = selectionEvents(element);
    entry.click();

    expect(menuOf(element)).toBeNull();
    expect(selectedKeys(element)).toEqual(ALL_OF_VUE_1);
    expect(events).toHaveLength(1);
    expect(events[ 0 ].count).toBe(6);

    // le dessin retrouve le focus : Ctrl + A et les raccourcis suivent
    expect(element.shadowRoot.activeElement).toBe(svgOf(element));
  });

  it('s\'ouvre à l\'endroit du clic', async () => {
    const element = await shown();

    rightClick(element, null, { clientX: 120, clientY: 140 });

    const rect = menuOf(element).getBoundingClientRect();
    expect(Math.round(rect.left)).toBe(120);
    expect(Math.round(rect.top)).toBe(140);
  });

  it('clic droit sur un élément hors de la sélection : il devient la sélection ; sur un élément sélectionné : la sélection reste', async () => {
    const element = await shown();
    const registry = registryOf(element);
    const selection = diagramOf(element).get('selection');

    selection.select(registry.get('n-VUE-1-NA'));
    rightClick(element, registry.get('n-VUE-1-NB'));

    expect(selectedKeys(element)).toEqual([ 'EL-B' ]);
    expect(menuOf(element)).not.toBeNull();

    selection.select([
      registry.get('n-VUE-1-NA'), registry.get('n-VUE-1-NB'), registry.get('n-VUE-1-NC')
    ]);
    rightClick(element, registry.get('n-VUE-1-NB'));

    expect(selectedKeys(element)).toEqual([ 'EL-A', 'EL-B', 'EL-C' ]);
  });

  it('clic droit sur l\'étiquette d\'une relation : la relation devient la sélection', async () => {
    const element = await shown();
    const label = registryOf(element).getAll()
      .find((shape) => shape.labelTarget && shape.labelTarget.businessObject.hostKey === 'REL-AB');

    rightClick(element, label);

    expect(selectedKeys(element)).toEqual([ 'REL-AB' ]);
  });

  it('se ferme par Échap (le dessin reprend le focus), par un clic ailleurs et au changement de vue', async () => {
    const element = await shown();

    rightClick(element);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(menuOf(element)).toBeNull();
    expect(element.shadowRoot.activeElement).toBe(svgOf(element));

    rightClick(element);
    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true }));
    expect(menuOf(element)).toBeNull();

    rightClick(element);
    await element.setCurrentVue('VUE-2');
    expect(menuOf(element)).toBeNull();
  });

  it('un clic dans le menu ne le ferme pas', async () => {
    const element = await shown();

    rightClick(element);
    menuOf(element).dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true }));

    expect(menuOf(element)).not.toBeNull();
  });

  it('ouvert près d\'un bord, il reste entièrement visible', async () => {
    const element = await shown();

    rightClick(element, null, {
      clientX: window.innerWidth - 5, clientY: window.innerHeight - 5
    });

    const rect = menuOf(element).getBoundingClientRect();
    expect(rect.right).toBeLessThanOrEqual(window.innerWidth);
    expect(rect.bottom).toBeLessThanOrEqual(window.innerHeight);
    expect(rect.left).toBeGreaterThanOrEqual(0);
    expect(rect.top).toBeGreaterThanOrEqual(0);
  });

  it('vue vide : l\'entrée est grisée', async () => {
    const element = await shown();
    await element.editor.addVue('Vide');

    rightClick(element);

    expect(entryOf(element, 'select-all').disabled).toBe(true);
  });

  it('marche en lecture seule', async () => {
    const element = await shown({ readOnly: true });

    rightClick(element);
    entryOf(element, 'select-all').click();

    expect(selectedKeys(element)).toEqual(ALL_OF_VUE_1);
  });

  it('les flèches passent d\'une entrée à l\'autre', async () => {
    const element = await shown();

    rightClick(element);

    // une seule entrée : elle a le focus, les flèches y restent
    expect(element.shadowRoot.activeElement).toBe(entryOf(element, 'select-all'));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(element.shadowRoot.activeElement).toBe(entryOf(element, 'select-all'));
  });
});

describe('macOS', () => {

  it('le raccourci s\'écrit ⌘ A ; Ctrl + clic ouvre le menu ; Cmd + clic ajoute à la sélection', async () => {
    onMac();

    const element = await shown();
    const registry = registryOf(element);
    const eventBus = diagramOf(element).get('eventBus');
    const selection = diagramOf(element).get('selection');

    const click = (target, modifiers) => eventBus.fire('element.click', {
      element: target,
      gfx: registry.getGraphics(target),
      originalEvent: { button: 0, ctrlKey: false, metaKey: false, shiftKey: false, ...modifiers }
    });

    // Ctrl + clic : le navigateur envoie un clic droit (contextmenu)
    selection.select([ registry.get('n-VUE-1-NA'), registry.get('n-VUE-1-NB') ]);
    rightClick(element, registry.get('n-VUE-1-NB'), undefined, { ctrlKey: true, button: 0 });

    expect(entryOf(element, 'select-all')
      .querySelector('.ua-context-menu-shortcut').textContent).toBe('⌘ A');

    // certains navigateurs envoient aussi le clic : il ne réduit pas la sélection
    click(registry.get('n-VUE-1-NB'), { ctrlKey: true });
    expect(selectedKeys(element)).toEqual([ 'EL-A', 'EL-B' ]);

    // Cmd + clic ajoute toujours à la sélection
    click(registry.get('n-VUE-1-NC'), { metaKey: true });
    expect(selectedKeys(element)).toEqual([ 'EL-A', 'EL-B', 'EL-C' ]);
  });
});
