import { describe, it, expect, afterEach, vi } from 'vitest';

import { UrbanArchimateEditor } from '../../src/editor/UrbanArchimateEditor.ts';
import { register } from '../../src/web-component/UrbanArchimateElement.ts';
import { model } from './library-model.js';
import '../../assets/urban-archimate-ui.css';

register();

function createContainer() {
  const container = document.createElement('div');
  container.style.width = '1200px';
  container.style.height = '800px';
  document.body.appendChild(container);
  return container;
}

/**
 * The library model without cultures: REL-FLX is a `flux` (Flow, dashed
 * in the notation), REL-SRV a `service` (Serving, plain); plus a link
 * drawn only, of type `flux` too (C3, from the loans to the lending).
 */
function library() {
  const input = model({ cultures: false });

  input.vues[ 0 ].connexions.push({
    id: 'C3', de: 'NC', vers: 'NA',
    generique: { type: 'flux', archimate: 'Flow', nom: 'maquette' }
  });

  return input;
}

const RED = '#c0392b';
const RED_RGB = 'rgb(192, 57, 43)';
const BLUE_RGB = 'rgb(0, 0, 255)';

/**
 * The drawn line of a connection: what the notation or the host set
 * (the renderer writes it as inline style).
 */
function lineOf(container, id) {
  const path = container.querySelector(`[data-element-id="${ id }"] > .djs-visual > path`);

  return {
    path,
    stroke: path.style.stroke,
    width: path.style.strokeWidth,
    dash: path.style.strokeDasharray || null,
    markerEnd: path.style.markerEnd
  };
}

/** The mark (arrowhead) a line points to, in the SVG that holds it. */
function markerOf(root, url) {
  const id = /url\(["']?#([^"')]+)/.exec(url)[ 1 ];
  return root.querySelector(`marker[id="${ id }"] > *`);
}

describe('style des relations imposé par l\'hôte (ticket 6c568034)', () => {

  let container, editor, warn;

  afterEach(() => {
    editor?.destroy();
    editor = null;
    container?.remove();
    warn?.mockRestore();
    document.querySelectorAll('urban-archimate').forEach((element) => element.remove());
  });

  async function build(input = library(), options = {}) {
    container = createContainer();
    editor = new UrbanArchimateEditor({ container, ...options });

    const events = [];
    for (const type of [ 'changed', 'selection', 'vue.changed' ]) {
      editor.on(type, (detail) => events.push({ type, detail }));
    }

    await editor.load(input);
    events.length = 0;

    return { registry: editor.getDiagram().get('elementRegistry'), events };
  }

  const C1 = 'c-VUE-1-C1';
  const C2 = 'c-VUE-1-C2';
  const C3 = 'c-VUE-1-C3';

  it('sans style : le trait de la notation, et l\'export redevient le même après {} (critère 3)', async () => {
    await build();

    const flux = lineOf(container, C1);
    expect(flux.dash).toBe('6, 3');
    expect(lineOf(container, C2).dash).toBeNull();

    const svg = (await editor.exportDiagram({ format: 'svg' })).content;
    const lines = [ C1, C2, C3 ].map((id) => lineOf(container, id).path.outerHTML);

    editor.setRelationStyles({ flux: { motif: 'plein', couleur: RED, epaisseur: 3 } });
    expect(lineOf(container, C1).dash).toBeNull();

    // retour à la notation, sans rechargement
    editor.setRelationStyles({});

    expect([ C1, C2, C3 ].map((id) => lineOf(container, id).path.outerHTML)).toEqual(lines);
    expect((await editor.exportDiagram({ format: 'svg' })).content).toBe(svg);
    expect(editor.getRelationStyles()).toEqual({});
  });

  it('{ flux: { motif: \'plein\' } } : les flux en trait plein, les autres types inchangés (critère 1)', async () => {
    await build();

    const avant = lineOf(container, C1);
    const service = lineOf(container, C2).path.outerHTML;

    editor.setRelationStyles({ flux: { motif: 'plein' } });

    const apres = lineOf(container, C1);
    expect(apres.dash).toBeNull();
    expect(apres.stroke).toBe(avant.stroke);
    expect(apres.width).toBe(avant.width);
    expect(apres.markerEnd).toBe(avant.markerEnd);

    // le lien générique de type flux suit la même règle
    expect(lineOf(container, C3).dash).toBeNull();

    // le service ne change pas
    expect(lineOf(container, C2).path.outerHTML).toBe(service);
  });

  it('couleur et épaisseur : le trait, et la pointe de la même couleur sans changer de forme (critère 2)', async () => {
    const { registry } = await build();

    const root = editor.getDiagram().get('canvas')._svg;
    const pointe = markerOf(root, lineOf(container, C1).markerEnd);
    const forme = pointe.getAttribute('d');

    editor.setRelationStyles({ flux: { couleur: RED, epaisseur: 4 } });

    const flux = lineOf(container, C1);
    expect(flux.stroke).toBe(RED_RGB);
    expect(flux.width).toBe('4px');

    // le motif absent garde celui de la notation, ses tirets à l'échelle
    expect(flux.dash).toBe('24, 12');

    const rouge = markerOf(root, flux.markerEnd);
    expect(rouge).not.toBe(pointe);
    expect(getComputedStyle(rouge).fill).toBe(RED_RGB);
    expect(rouge.getAttribute('d')).toBe(forme);

    // la pointe grandit avec le trait : deux fois sa taille à 4 px
    const taille = (mark) => Number(mark.parentNode.getAttribute('markerWidth'));
    expect(taille(rouge)).toBe(2 * taille(pointe));

    // le trait s'arrête dans la pointe (4 px avant le bout), et la pointe
    // touche toujours le bout de la connexion
    const [ avant, bout ] = registry.get(C1).waypoints.slice(-2);
    const fin = drawnEnd(flux.path);
    expect(distance(fin, bout)).toBeCloseTo(4, 1);
    expect(distance(fin, avant)).toBeCloseTo(distance(bout, avant) - 4, 1);

    const box = rouge.getBBox();
    const depassement = (box.x + box.width - Number(rouge.parentNode.getAttribute('refX'))) *
      taille(rouge) / 20;
    expect(depassement).toBeCloseTo(4, 1);

    // les motifs de l'hôte suivent l'épaisseur
    editor.setRelationStyles({ flux: { motif: 'tirets', epaisseur: 2 }, service: { motif: 'pointilles' } });
    expect(lineOf(container, C1).dash).toBe('12, 6');
    expect(lineOf(container, C2).dash).toBe('2, 2');
  });

  it('valeurs invalides : ignorées champ par champ, avec un avertissement, sans exception (critère 4)', async () => {
    await build();
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    const avant = lineOf(container, C1).path.outerHTML;

    editor.setRelationStyles({
      flux: { motif: 'zigzag', epaisseur: 9, couleur: '' },
      service: { epaisseur: '3', couleur: '#0000ff', motif: 'tirets' },
      autre: 'plein'
    });

    expect(warn).toHaveBeenCalledTimes(5);
    expect(editor.getRelationStyles()).toEqual({ service: { couleur: '#0000ff', motif: 'tirets' } });

    // flux : rien de valide, la notation
    expect(lineOf(container, C1).path.outerHTML).toBe(avant);

    // service : la couleur et le motif, l'épaisseur de la notation
    expect(lineOf(container, C2)).toMatchObject({ stroke: BLUE_RGB, dash: '6, 3', width: '1px' });

    // une couleur illisible, une épaisseur hors bornes
    warn.mockClear();
    editor.setRelationStyles({ flux: { couleur: 'pas une couleur', epaisseur: 0.5 } });
    expect(warn).toHaveBeenCalledTimes(2);
    expect(editor.getRelationStyles()).toEqual({});

    // seul un argument qui n'est pas un objet est refusé
    expect(() => editor.setRelationStyles(null)).toThrow(TypeError);
    expect(() => editor.setRelationStyles([ 'flux' ])).toThrow(TypeError);
  });

  it('jamais enregistré, aucun événement, rien dans l\'historique (critère 6)', async () => {
    const { events } = await build();

    const saved = JSON.stringify(editor.save());
    editor.setRelationStyles({ flux: { motif: 'plein', couleur: RED, epaisseur: 5 } });

    expect(JSON.stringify(editor.save())).toBe(saved);
    expect(events).toEqual([]);
    expect(editor.getDiagram().get('commandStack').canUndo()).toBe(false);
  });

  it('avant le chargement, en lecture seule, et gardé au rechargement (critère 5)', async () => {
    container = createContainer();
    editor = new UrbanArchimateEditor({ container, readOnly: true });

    editor.setRelationStyles({ service: { couleur: RED } });
    await editor.load(library());

    expect(lineOf(container, C2).stroke).toBe(RED_RGB);

    await editor.load(library());
    expect(lineOf(container, C2).stroke).toBe(RED_RGB);
  });

  it('sélectionnée ou en erreur, la relation garde son style ; la sélection épaissit son trait (critère 8)', async () => {
    const { registry } = await build();

    editor.setRelationStyles({ flux: { motif: 'pointilles', couleur: RED, epaisseur: 4 } });
    editor.setObjectsInError([ 'REL-FLX' ]);

    const style = lineOf(container, C1);
    editor.getDiagram().get('selection').select(registry.get(C1));

    const selected = lineOf(container, C1);
    expect(selected).toMatchObject({ stroke: RED_RGB, dash: style.dash, width: '4px' });
    expect(getComputedStyle(selected.path).strokeWidth).toBe('6px');
    expect(getComputedStyle(selected.path).stroke).toBe('rgb(192, 57, 43)');

    // l'erreur colore le nom, pas le trait
    const nom = registry.getGraphics(`${ C1 }_label_0`).querySelector('text');
    expect(getComputedStyle(nom).fill).toBe('rgb(180, 35, 24)');

    // une relation de la notation sélectionnée : 3 px, comme avant
    editor.getDiagram().get('selection').select(registry.get(C2));
    expect(getComputedStyle(lineOf(container, C2).path).strokeWidth).toBe('3px');
  });

  it('une relation reposée (annuler une suppression, coller dans une autre vue) prend le style', async () => {
    const { registry } = await build();
    editor.setRelationStyles({ flux: { couleur: RED } });

    const modeling = editor.getDiagram().get('modeling');
    const commandStack = editor.getDiagram().get('commandStack');

    modeling.removeElements([ registry.get(C1) ]);
    commandStack.undo();
    expect(lineOf(container, C1).stroke).toBe(RED_RGB);

    // copier le catalogue, les prêts et leur flux, coller dans une vue neuve
    editor.getDiagram().get('selection').select(
      [ 'n-VUE-1-NB', 'n-VUE-1-NC' ].map((id) => registry.get(id)));
    editor.copy();

    await editor.addVue('Vue 2');
    const report = await editor.paste();
    expect(report.placed).toContain('REL-FLX');

    const pasted = registry.getAll()
      .find((element) => element.waypoints && element.businessObject.hostKey === 'REL-FLX');
    expect(lineOf(container, pasted.id).stroke).toBe(RED_RGB);
  });

  it('exports SVG et PNG : le style appliqué (critère 7)', async () => {
    await build();

    editor.setRelationStyles({ flux: { motif: 'plein', couleur: RED, epaisseur: 4 } });

    const svg = (await editor.exportDiagram({ format: 'svg' })).content;
    const document = new DOMParser().parseFromString(svg, 'image/svg+xml');
    const flux = document.querySelector(`[data-element-id="${ C1 }"] path`);

    // the export writes the computed values as attributes
    expect(flux.getAttribute('stroke')).toBe(RED_RGB);
    expect(flux.getAttribute('stroke-width')).toBe('4');
    expect([ null, 'none' ]).toContain(flux.getAttribute('stroke-dasharray'));
    expect(markerOf(document, flux.getAttribute('marker-end')).getAttribute('fill'))
      .toBe(RED_RGB);

    const png = await editor.exportDiagram({ format: 'png' });
    expect(await countPixels(png.content, [ 192, 57, 43 ])).toBeGreaterThan(100);

    editor.setRelationStyles({});
    expect(await countPixels(
      (await editor.exportDiagram({ format: 'png' })).content, [ 192, 57, 43 ])).toBe(0);
  });

  it('<urban-archimate> : avant l\'ajout au document, export non attaché, reconstruction', async () => {
    const element = document.createElement('urban-archimate');
    element.setAttribute('style', 'display:block;width:1200px;height:800px');

    element.setRelationStyles({ flux: { couleur: RED } });
    expect(element.getRelationStyles()).toEqual({ flux: { couleur: RED } });

    await element.loadModel(library());

    // jamais attaché : l'export a le style
    const unattached = (await element.exportDiagram({ format: 'svg' })).content;
    expect(unattached).toContain(`stroke="${ RED_RGB }"`);

    document.body.appendChild(element);
    await element.loadModel(library());
    expect(lineOf(element.shadowRoot, C1).stroke).toBe(RED_RGB);

    // l'éditeur reconstruit (attribut) garde le style
    const done = new Promise((resolve) =>
      element.addEventListener('import-done', resolve, { once: true }));
    element.readOnly = true;
    await done;

    expect(element.editor.getRelationStyles()).toEqual({ flux: { couleur: RED } });
    expect(lineOf(element.shadowRoot, C1).stroke).toBe(RED_RGB);
    expect(JSON.stringify(element.save())).not.toContain(RED);
  });
});

/** The last point of a drawn line. */
function drawnEnd(path) {
  const [ , x, y ] = /(-?[\d.]+)[ ,](-?[\d.]+)\s*$/.exec(path.getAttribute('d'));
  return { x: Number(x), y: Number(y) };
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** How many pixels of a PNG (its bytes) have a color. */
async function countPixels(bytes, [ r, g, b ]) {
  const bitmap = await createImageBitmap(new Blob([ bytes ], { type: 'image/png' }));
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const context = canvas.getContext('2d');
  context.drawImage(bitmap, 0, 0);

  const { data } = context.getImageData(0, 0, bitmap.width, bitmap.height);
  let count = 0;

  for (let index = 0; index < data.length; index += 4) {
    if (Math.abs(data[ index ] - r) < 10 && Math.abs(data[ index + 1 ] - g) < 10 &&
        Math.abs(data[ index + 2 ] - b) < 10) {
      count++;
    }
  }

  return count;
}
