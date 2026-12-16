import { describe, it, expect, afterEach } from 'vitest';

import { UrbanArchimateEditor } from '../../src/editor/UrbanArchimateEditor.ts';
import { model } from './library-model.js';
import '../../assets/urban-archimate-ui.css';

function createContainer() {
  const container = document.createElement('div');
  container.style.width = '1200px';
  container.style.height = '800px';
  document.body.appendChild(container);
  return container;
}

/**
 * La bibliothèque inventée, avec deux notes : N1 (« À relire ») et N2
 * (« Acme »), sans couleur.
 */
function library({ couleurN1 } = {}) {
  const input = model({ cultures: false });

  input.vues[ 0 ].noeuds.push(
    { id: 'N1', note: 'À relire' },
    { id: 'N2', note: 'Acme' });

  Object.assign(input.graphique.data.vues[ 'VUE-1' ].noeuds, {
    N1: { x: 700, y: 40, l: 150, h: 70 },
    N2: { x: 700, y: 260, l: 150, h: 70 }
  });

  if (couleurN1 !== undefined) {
    input.graphique.data.vues[ 'VUE-1' ].noeuds.N1.couleur = couleurN1;
  }

  return input;
}

const BLUE = '#D6E8FA';
const BLUE_RGB = 'rgb(214, 232, 250)';
const NOTE_N1 = 'n-VUE-1-N1';

/** Le fond et la couleur du texte d'une note dessinée. */
function noteOf(container, id = NOTE_N1) {
  const visual = container.querySelector(`[data-element-id="${ id }"] > .djs-visual`);

  return {
    fill: visual.querySelector('path').style.fill,
    text: visual.querySelector('text').style.fill
  };
}

describe('couleur de fond des notes (ticket 9efd3582)', () => {

  let container, editor;

  afterEach(() => {
    editor?.destroy();
    editor = null;
    container?.remove();
  });

  async function build(input = library(), options = {}) {
    container = createContainer();
    editor = new UrbanArchimateEditor({ container, ...options });

    const events = [];
    for (const type of [ 'changed', 'selection' ]) {
      editor.on(type, (detail) => events.push({ type, detail }));
    }

    await editor.load(input);
    events.length = 0;

    const diagram = editor.getDiagram();

    return {
      events,
      registry: diagram.get('elementRegistry'),
      commandStack: diagram.get('commandStack'),
      selection: diagram.get('selection')
    };
  }

  it('la palette : 8 teintes claires nommées en français et en anglais, ids stables', async () => {
    await build();

    const palette = editor.getNoteColors();

    expect(palette.map((color) => color.id))
      .toEqual([ 'yellow', 'orange', 'red', 'pink', 'purple', 'blue', 'green', 'grey' ]);
    expect(palette.find((color) => color.id === 'blue'))
      .toEqual({ id: 'blue', libelle: { fr: 'Bleu', en: 'Blue' }, couleur: BLUE });

    // une copie : la changer ne change pas la palette
    palette[ 0 ].couleur = '#000000';
    expect(editor.getNoteColors()[ 0 ].couleur).toBe('#FFF4B3');
  });

  it('bleu : le fond change, texte sombre, enregistré puis relu (critère 1)', async () => {
    const { events } = await build();

    const before = noteOf(container);
    expect(editor.getNoteColor('N1')).toBeNull();

    editor.setNoteColor('N1', 'blue');

    expect(editor.getNoteColor('N1')).toBe('blue');
    expect(noteOf(container).fill).toBe(BLUE_RGB);
    expect(noteOf(container).text).toBe('rgb(13, 28, 38)');
    expect(noteOf(container).fill).not.toBe(before.fill);

    // la note d'à côté ne bouge pas
    expect(noteOf(container, 'n-VUE-1-N2').fill).toBe(before.fill);

    expect(events.filter((event) => event.type === 'changed').map((event) => event.detail))
      .toEqual([ { scope: 'graphics' } ]);

    const saved = editor.save();
    expect(saved.graphique.vues[ 'VUE-1' ].noeuds.N1)
      .toEqual({ x: 700, y: 40, l: 150, h: 70, couleur: 'blue' });
    expect(saved.graphique.vues[ 'VUE-1' ].noeuds.N2.couleur).toBeUndefined();

    // relu : la même note bleue
    const input = library();
    input.graphique.data = saved.graphique;
    await editor.load(input);

    expect(editor.getNoteColor('N1')).toBe('blue');
    expect(noteOf(container).fill).toBe(BLUE_RGB);
    expect(JSON.stringify(editor.save())).toBe(JSON.stringify(saved));
  });

  it('par défaut : enregistré comme une note jamais colorée (critère 2)', async () => {
    await build();

    const neverColored = JSON.stringify(editor.save());
    const drawn = noteOf(container);

    editor.setNoteColor('N1', 'green');
    editor.setNoteColor('N1', null);

    expect(editor.getNoteColor('N1')).toBeNull();
    expect(noteOf(container)).toEqual(drawn);
    expect(JSON.stringify(editor.save())).toBe(neverColored);
  });

  it('une valeur inconnue : dessinée par défaut, rendue telle quelle par save() (critère 3)', async () => {
    const plain = await build();
    const drawn = noteOf(container);
    plain.events.length = 0;

    editor.destroy();
    container.remove();

    await build(library({ couleurN1: 'turquoise' }));

    expect(noteOf(container)).toEqual(drawn);
    expect(editor.getNoteColor('N1')).toBe('turquoise');
    expect(editor.save().graphique.vues[ 'VUE-1' ].noeuds.N1.couleur).toBe('turquoise');

    // et l'échange Open Group n'en écrit pas de style
    expect(editor.exportExchange()).not.toContain('<style>');
  });

  it('Ctrl+Z défait la couleur, Ctrl+Y la remet (critère 4)', async () => {
    const { commandStack } = await build();

    editor.setNoteColor('N1', 'blue');
    editor.setNoteColor('N1', 'yellow');

    commandStack.undo();
    expect(editor.getNoteColor('N1')).toBe('blue');
    expect(noteOf(container).fill).toBe(BLUE_RGB);

    commandStack.undo();
    expect(editor.getNoteColor('N1')).toBeNull();
    expect(editor.save().graphique.vues[ 'VUE-1' ].noeuds.N1.couleur).toBeUndefined();

    commandStack.redo();
    expect(editor.getNoteColor('N1')).toBe('blue');

    // même couleur : pas de pas d'annulation de plus
    const depth = commandStack._stack.length;
    editor.setNoteColor('N1', 'blue');
    expect(commandStack._stack.length).toBe(depth);
  });

  it('l\'événement de sélection donne la couleur courante de la note', async () => {
    const { events, registry, selection } = await build(library({ couleurN1: 'pink' }));

    selection.select([ registry.get(NOTE_N1), registry.get('n-VUE-1-N2'), registry.get('n-VUE-1-NA') ]);

    const event = events.filter((entry) => entry.type === 'selection').pop().detail;

    expect(event.kind).toBe('note');
    expect(event.couleur).toBe('pink');
    expect(event.elements.map((entry) => entry.couleur)).toEqual([ 'pink', null, undefined ]);
  });

  it('copier-coller garde la couleur (piège 4)', async () => {
    const { registry, selection } = await build(library({ couleurN1: 'purple' }));

    selection.select(registry.get(NOTE_N1));
    expect(editor.copy()).toBe(1);

    await editor.paste({ x: 900, y: 500 });

    const notes = registry.filter((shape) => !shape.labelTarget &&
      shape.businessObject && shape.businessObject.type === 'Label');
    const pasted = notes.find((shape) => ![ 'N1', 'N2' ].includes(shape.businessObject.hostNodeId));

    expect(pasted).toBeTruthy();
    expect(editor.getNoteColor(pasted.businessObject.hostNodeId)).toBe('purple');
    expect(editor.save().graphique.vues[ 'VUE-1' ].noeuds[ pasted.businessObject.hostNodeId ].couleur)
      .toBe('purple');
  });

  it('exports : le SVG montre la teinte, l\'échange Open Group la garde en fillColor (piège 6)', async () => {
    await build();

    editor.setNoteColor('N1', 'blue');

    const svg = (await editor.exportDiagram({ format: 'svg' })).content;
    expect(svg).toContain('fill="rgb(214, 232, 250)"');

    // l'échange part du modèle chargé : on recharge ce qui est enregistré
    const input = library();
    input.graphique.data = editor.save().graphique;
    await editor.load(input);

    const xml = editor.exportExchange();
    expect(xml).toContain('<label xml:lang="fr">À relire</label>');
    expect(xml).toMatch(
      /<label xml:lang="fr">À relire<\/label>\s*<style>\s*<fillColor r="214" g="232" b="250" \/>\s*<\/style>/);

    // la note sans couleur n'a pas de style
    expect(xml.match(/<style>/g)).toHaveLength(1);
  });

  it('refus clairs : couleur hors palette, nœud qui n\'est pas une note, lecture seule', async () => {
    await build();

    expect(() => editor.setNoteColor('N1', '#ff0000')).toThrow(/palette/);
    expect(() => editor.setNoteColor('N1', 'turquoise'))
      .toThrow(expect.objectContaining({ name: 'NoteColorError', code: 'couleur-inconnue' }));
    expect(() => editor.setNoteColor('NA', 'blue'))
      .toThrow(expect.objectContaining({ code: 'note-inconnue' }));
    expect(() => editor.getNoteColor('N9'))
      .toThrow(expect.objectContaining({ code: 'note-inconnue' }));

    editor.destroy();
    container.remove();

    await build(library({ couleurN1: 'blue' }), { readOnly: true });

    // lecture seule : montrée, pas modifiable (piège 7)
    expect(noteOf(container).fill).toBe(BLUE_RGB);
    expect(editor.getNoteColor('N1')).toBe('blue');
    expect(() => editor.setNoteColor('N1', 'yellow'))
      .toThrow(expect.objectContaining({ code: 'lecture-seule' }));
  });

  it('clic droit sur des notes : « Couleur de la note » les colore en une fois', async () => {
    const { registry, selection, commandStack } = await build();

    selection.select([ registry.get(NOTE_N1), registry.get('n-VUE-1-N2') ]);

    const gfx = registry.getGraphics(registry.get(NOTE_N1));
    gfx.dispatchEvent(new MouseEvent('contextmenu', {
      bubbles: true, cancelable: true, composed: true, button: 2, clientX: 300, clientY: 300
    }));

    const menu = container.querySelector('.ua-context-menu');
    const parent = menu.querySelector('[data-entry="note-color"]');
    expect(parent).toBeTruthy();

    parent.dispatchEvent(new MouseEvent('mouseenter'));

    const submenu = container.querySelector('.ua-context-submenu');
    expect([ ...submenu.children ].map((child) => child.dataset.entry || '—')).toEqual([
      'note-color-default', '—',
      'note-color-yellow', 'note-color-orange', 'note-color-red', 'note-color-pink',
      'note-color-purple', 'note-color-blue', 'note-color-green', 'note-color-grey'
    ]);

    const entry = submenu.querySelector('[data-entry="note-color-green"]');

    entry.click();

    expect(editor.getNoteColor('N1')).toBe('green');
    expect(editor.getNoteColor('N2')).toBe('green');

    // un seul pas d'annulation pour les deux
    commandStack.undo();
    expect(editor.getNoteColor('N1')).toBeNull();
    expect(editor.getNoteColor('N2')).toBeNull();
  });
});
