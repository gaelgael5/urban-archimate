import { describe, it, expect, afterEach } from 'vitest';

import { UrbanArchimateEditor } from '../../src/editor/UrbanArchimateEditor.ts';
import { register } from '../../src/web-component/UrbanArchimateElement.ts';
import { model } from './library-model.js';

register();

function createContainer() {
  const container = document.createElement('div');
  container.style.width = '1200px';
  container.style.height = '800px';
  document.body.appendChild(container);
  return container;
}

/** The library model without cultures; the mode label of the flux is blue. */
function library(extra = {}) {
  const input = model({ cultures: false, ...extra });
  input.types[ 2 ].data[ 'x-etiquettes' ][ 1 ].couleur = '#1F6FEB';
  return input;
}

const RED = 'rgb(180, 35, 24)';
const BLUE = 'rgb(31, 111, 235)';

const flat = (text) => (text || '').replace(/\s+/g, '');

/** Changes an attribute that rebuilds the editor, then waits for the reload. */
function rebuilt(element, change) {
  const done = new Promise((resolve) =>
    element.addEventListener('import-done', resolve, { once: true }));
  change();
  return done;
}

describe('objets en erreur (ticket 71254f85)', () => {

  let container, editor;

  afterEach(() => {
    editor?.destroy();
    editor = null;
    container?.remove();
    document.querySelectorAll('urban-archimate').forEach((element) => element.remove());
  });

  async function build(input = library(), options = {}, before = () => {}) {
    container = createContainer();
    editor = new UrbanArchimateEditor({ container, ...options });

    const events = [];
    for (const type of [ 'changed', 'culture-change', 'selection', 'vue.changed' ]) {
      editor.on(type, (detail) => events.push({ type, detail }));
    }

    before(editor);
    await editor.load(input);
    events.length = 0;

    return { registry: editor.getDiagram().get('elementRegistry'), events };
  }

  /** The drawn text of an element: its color, class and the ring. */
  function text(registry, id) {
    const gfx = registry.getGraphics(id);
    const node = gfx.querySelector('text');
    const ring = gfx.querySelector('.ua-non-traduit');

    return {
      fill: getComputedStyle(node).fill,
      enErreur: node.classList.contains('ua-en-erreur'),
      italic: getComputedStyle(node).fontStyle === 'italic',
      ring: ring ? getComputedStyle(ring).stroke : null
    };
  }

  /** The box of an element block: what must not change. */
  function box(registry, id) {
    const shape = registry.getGraphics(id).querySelector('.djs-visual > :first-child');
    const style = getComputedStyle(shape);
    return [ shape.outerHTML, style.fill, style.stroke, style.strokeWidth ].join('|');
  }

  const errorTexts = () => editor.getDiagram().get('canvas')._svg
    .querySelectorAll('.ua-en-erreur').length;

  it('aucun objet en erreur : dessin et export SVG identiques (non-régression)', async () => {
    const { registry } = await build();

    expect(editor.getObjectsInError()).toEqual([]);
    expect(errorTexts()).toBe(0);
    expect(text(registry, 'n-VUE-1-NB').fill).not.toBe(RED);
    expect(text(registry, 'c-VUE-1-C1_label_1').fill).toBe(BLUE);

    const svg = (await editor.exportDiagram({ format: 'svg' })).content;
    expect(svg).not.toContain('ua-en-erreur');

    // mis puis retiré : l'export redevient le même, au caractère près
    editor.setObjectsInError([ 'APP-CAT', 'REL-FLX' ]);
    editor.setObjectsInError([]);
    expect((await editor.exportDiagram({ format: 'svg' })).content).toBe(svg);
  });

  it('relation en erreur : l\'étiquette $.nom en rouge, l\'autre garde sa couleur', async () => {
    const { registry } = await build();

    const trait = registry.getGraphics('c-VUE-1-C1').innerHTML;
    editor.setObjectsInError([ 'REL-FLX' ]);

    expect(text(registry, 'c-VUE-1-C1_label_0')).toMatchObject({ fill: RED, enErreur: true });
    expect(text(registry, 'c-VUE-1-C1_label_1')).toMatchObject({ fill: BLUE, enErreur: false });

    // le trait ne change pas, ni les autres objets
    expect(registry.getGraphics('c-VUE-1-C1').innerHTML).toBe(trait);
    expect(text(registry, 'c-VUE-1-C2_label_0').enErreur).toBe(false);
    expect(errorTexts()).toBe(1);
  });

  it('relation en erreur sans x-etiquettes : son étiquette par défaut en rouge', async () => {
    const { registry } = await build();

    editor.setObjectsInError([ 'REL-SRV' ]);

    expect(text(registry, 'c-VUE-1-C2_label_0')).toMatchObject({ fill: RED, enErreur: true });
  });

  it('élément en erreur : le nom en rouge, le bloc inchangé', async () => {
    const { registry } = await build();

    const before = box(registry, 'n-VUE-1-NB');
    const bounds = JSON.stringify(registry.get('n-VUE-1-NB'), [ 'x', 'y', 'width', 'height' ]);

    editor.setObjectsInError([ 'APP-CAT' ]);

    expect(text(registry, 'n-VUE-1-NB')).toMatchObject({ fill: RED, enErreur: true });
    expect(box(registry, 'n-VUE-1-NB')).toBe(before);
    expect(JSON.stringify(registry.get('n-VUE-1-NB'), [ 'x', 'y', 'width', 'height' ]))
      .toBe(bounds);
    expect(text(registry, 'n-VUE-1-NC').enErreur).toBe(false);
  });

  it('retirer la clé rend la couleur normale, sans rechargement', async () => {
    const { registry } = await build();

    const normal = text(registry, 'n-VUE-1-NB').fill;
    const canvas = editor.getDiagram().get('canvas')._svg;

    editor.setObjectsInError([ 'APP-CAT', 'REL-FLX' ]);
    expect(errorTexts()).toBe(2);

    editor.setObjectsInError([ 'REL-FLX' ]);

    // le même dessin (pas de rechargement), le nom revenu à sa couleur
    expect(editor.getDiagram().get('canvas')._svg).toBe(canvas);
    expect(text(registry, 'n-VUE-1-NB')).toMatchObject({ fill: normal, enErreur: false });
    expect(text(registry, 'c-VUE-1-C1_label_0').fill).toBe(RED);

    editor.setObjectsInError([]);
    expect(errorTexts()).toBe(0);
  });

  it('jamais sauvé, aucun événement, rien dans l\'historique', async () => {
    const { events } = await build();

    const saved = JSON.stringify(editor.save());
    editor.setObjectsInError([ 'APP-CAT', 'REL-FLX' ]);

    expect(JSON.stringify(editor.save())).toBe(saved);
    expect(JSON.stringify(editor.save())).not.toMatch(/erreur/i);
    expect(events).toEqual([]);
    expect(editor.getDiagram().get('commandStack').canUndo()).toBe(false);
  });

  it('clé inconnue ignorée, liste invalide refusée', async () => {
    const { registry } = await build();

    editor.setObjectsInError([ 'INCONNU', 'APP-CAT' ]);

    expect(editor.getObjectsInError()).toEqual([ 'INCONNU', 'APP-CAT' ]);
    expect(text(registry, 'n-VUE-1-NB').enErreur).toBe(true);
    expect(errorTexts()).toBe(1);

    expect(() => editor.setObjectsInError('APP-CAT')).toThrow(TypeError);
    expect(() => editor.setObjectsInError([ 1 ])).toThrow(TypeError);
    expect(editor.getObjectsInError()).toEqual([ 'INCONNU', 'APP-CAT' ]);
  });

  it('posé avant le chargement, gardé d\'un chargement à l\'autre, en lecture seule', async () => {
    const { registry } = await build(library(), { readOnly: true },
      (created) => created.setObjectsInError([ 'APP-SIGB' ]));

    expect(text(registry, 'n-VUE-1-NC')).toMatchObject({ fill: RED, enErreur: true });

    await editor.load(library());
    expect(text(editor.getDiagram().get('elementRegistry'), 'n-VUE-1-NC').fill).toBe(RED);
  });

  it('en édition : le rouge suit les changements de l\'objet et l\'annulation', async () => {
    const { registry } = await build();

    editor.setObjectsInError([ 'APP-CAT' ]);

    editor.updateObject({ cle: 'APP-CAT', type: 'application', nom: 'Catalogue' });
    expect(registry.get('n-VUE-1-NB').name).toBe('Catalogue');
    expect(text(registry, 'n-VUE-1-NB').fill).toBe(RED);

    // retiré puis rétabli par l'annulation : toujours en erreur
    editor.getDiagram().get('modeling').removeElements([ registry.get('n-VUE-1-NB') ]);
    editor.getDiagram().get('commandStack').undo();
    expect(text(registry, 'n-VUE-1-NB').fill).toBe(RED);
  });

  it('avec une culture : en erreur et non traduit garde le rouge, l\'italique et le cercle', async () => {
    const { registry } = await build(model());

    editor.setObjectsInError([ 'PRC-PRET', 'REL-FLX' ]);

    // non traduit : rouge, italique, le cercle en rouge
    expect(text(registry, 'n-VUE-1-NA')).toEqual(
      { fill: RED, enErreur: true, italic: true, ring: RED });

    // traduit : rouge, sans marque
    expect(registry.get('c-VUE-1-C1_label_0').name).toBe('sends bookings');
    expect(text(registry, 'c-VUE-1-C1_label_0')).toEqual(
      { fill: RED, enErreur: true, italic: false, ring: null });

    // changer de culture garde le rouge
    editor.setDisplayedCulture(null);
    expect(text(registry, 'n-VUE-1-NA')).toEqual(
      { fill: RED, enErreur: true, italic: false, ring: null });
  });

  it('export SVG et PNG : le nom en rouge', async () => {
    await build();

    editor.setObjectsInError([ 'REL-FLX', 'APP-CAT' ]);

    const svg = (await editor.exportDiagram({ format: 'svg' })).content;
    const document = new DOMParser().parseFromString(svg, 'image/svg+xml');
    // the export writes the computed colors
    const red = [ ...document.querySelectorAll('text') ]
      .filter((node) => node.getAttribute('fill') === RED)
      .map((node) => flat(node.textContent))
      .sort();

    expect(red).toEqual([ flat('Catalogue des ouvrages'), flat('envoie les réservations') ]);

    // l'étiquette du mode garde son bleu
    const mode = [ ...document.querySelectorAll('text') ]
      .find((node) => flat(node.textContent) === flat('temps réel'));
    expect(mode.getAttribute('fill')).toBe(BLUE);

    // le PNG est rendu depuis le même dessin : il contient le rouge
    const png = await editor.exportDiagram({ format: 'png' });
    const pixels = await redPixels(png.content);
    expect(pixels).toBeGreaterThan(20);

    editor.setObjectsInError([]);
    expect(await redPixels((await editor.exportDiagram({ format: 'png' })).content)).toBe(0);
  });

  it('le thème de l\'hôte : --ua-erreur ou --ua-notation-erreur donnent le rouge', async () => {
    const element = document.createElement('urban-archimate');
    element.setAttribute('style',
      'display:block;width:1200px;height:800px;--ua-erreur:#FF8A80');
    document.body.appendChild(element);

    await element.loadModel(library());
    element.setObjectsInError([ 'APP-CAT' ]);

    const registry = element.editor.getDiagram().get('elementRegistry');
    expect(text(registry, 'n-VUE-1-NB').fill).toBe('rgb(255, 138, 128)');

    element.style.setProperty('--ua-notation-erreur', '#D00000');
    await rebuilt(element, () => { element.readOnly = true; });

    expect(text(element.editor.getDiagram().get('elementRegistry'), 'n-VUE-1-NB').fill)
      .toBe('rgb(208, 0, 0)');
  });

  it('<urban-archimate> : la liste vit sur l\'élément (reconstruction, export non attaché)', async () => {
    const element = document.createElement('urban-archimate');
    element.setAttribute('style', 'display:block;width:1200px;height:800px');

    const changed = [];
    element.addEventListener('changed', (event) => changed.push(event.detail));

    // avant d'être attaché, avant le chargement
    element.setObjectsInError([ 'REL-FLX' ]);
    expect(element.getObjectsInError()).toEqual([ 'REL-FLX' ]);
    expect(() => element.setObjectsInError(null)).toThrow(TypeError);

    await element.loadModel(library());

    // jamais attaché : l'export a le rouge
    const unattached = (await element.exportDiagram({ format: 'svg' })).content;
    expect(unattached).toContain(`fill="${ RED }"`);

    document.body.appendChild(element);
    await element.loadModel(library());

    let registry = element.editor.getDiagram().get('elementRegistry');
    expect(text(registry, 'c-VUE-1-C1_label_0').fill).toBe(RED);

    // l'éditeur reconstruit (attribut) garde la liste
    await rebuilt(element, () => { element.readOnly = true; });
    registry = element.editor.getDiagram().get('elementRegistry');
    expect(element.editor.getObjectsInError()).toEqual([ 'REL-FLX' ]);
    expect(text(registry, 'c-VUE-1-C1_label_0').fill).toBe(RED);

    element.setObjectsInError([]);
    expect(text(registry, 'c-VUE-1-C1_label_0').enErreur).toBe(false);
    expect(changed).toEqual([]);
    expect(JSON.stringify(element.save())).not.toMatch(/erreur/i);
  });
});

/** How many pixels of a PNG (its bytes) are the error red. */
async function redPixels(bytes) {
  const bitmap = await createImageBitmap(new Blob([ bytes ], { type: 'image/png' }));
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const context = canvas.getContext('2d');
  context.drawImage(bitmap, 0, 0);

  const { data } = context.getImageData(0, 0, bitmap.width, bitmap.height);
  let count = 0;

  for (let index = 0; index < data.length; index += 4) {
    const [ r, g, b ] = [ data[ index ], data[ index + 1 ], data[ index + 2 ] ];

    if (Math.abs(r - 180) < 12 && Math.abs(g - 35) < 12 && Math.abs(b - 24) < 12) {
      count++;
    }
  }

  return count;
}
