import { describe, it, expect, afterEach } from 'vitest';

import { UrbanArchimateEditor } from '../../src/editor/UrbanArchimateEditor.ts';
import { model } from './library-model.js';
import { boundsOf, viewElementsOf } from '../../src/editor/drawing-bounds.ts';
import '../../assets/urban-archimate-ui.css';

function createContainer() {
  const container = document.createElement('div');
  container.style.width = '1200px';
  container.style.height = '800px';
  document.body.appendChild(container);
  return container;
}

/**
 * La bibliothèque inventée, avec un élément générique (NG, « Futur
 * outil Acme ») et une deuxième vue où le catalogue est aussi dessiné.
 */
function library() {
  const input = model({ cultures: false });

  input.vues[ 0 ].noeuds.push({ id: 'NG',
    generique: { type: 'application', archimate: 'ApplicationComponent', nom: 'Futur outil Acme' } });

  input.graphique.data.vues[ 'VUE-1' ].noeuds.NG = { x: 460, y: 260, l: 160, h: 70 };

  input.vues.push({
    id: 'VUE-2', nom: 'Catalogue',
    noeuds: [ { id: 'NX', element: 'APP-CAT' } ]
  });

  input.graphique.data.vues[ 'VUE-2' ] = { noeuds: { NX: { x: 100, y: 100, l: 160, h: 70 } } };

  return input;
}

/** The model to reload from what `save()` returned. */
function reloaded(saved, base = library()) {
  const input = { ...base, vues: saved.modele.vues };

  delete input.legende;

  if (saved.modele.legende) {
    input.legende = saved.modele.legende;
  }

  input.graphique = { ...base.graphique, data: saved.graphique };

  return input;
}

const GREEN = '#2e7d32';
const GREEN_RGB = 'rgb(46, 125, 50)';
const ITEM_A = { id: 'a', libelle: 'Groupe applicatif', couleur: GREEN };
const ITEM_ACME = { id: 'acme', libelle: 'Périmètre Acme', couleur: '#1565c0' };

/** The legend dots drawn on a block (circle: color, tooltip, rim). */
function dotsOf(container, id) {
  const group = container.querySelector(`[data-element-id="${ id }"] .ua-legende-pastilles`);

  if (!group) {
    return [];
  }

  return [ ...group.querySelectorAll('circle') ].map((dot) => ({
    fill: dot.style.fill,
    title: dot.querySelector('title').textContent,
    stroke: dot.style.stroke
  }));
}

describe('légende du modèle (ticket 2095cf26)', () => {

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
    for (const type of [ 'changed', 'legend-change' ]) {
      editor.on(type, (detail) => events.push({ type, detail }));
    }

    await editor.load(input);

    const diagram = editor.getDiagram();

    return {
      events,
      registry: diagram.get('elementRegistry'),
      commandStack: diagram.get('commandStack'),
      selection: diagram.get('selection'),
      canvas: diagram.get('canvas'),
      legendBox: diagram.get('uaLegendBox')
    };
  }

  /** Drags the legend box by (dx, dy) screen pixels. */
  function dragBox(legendBox, dx, dy) {
    const group = legendBox.getGraphics();
    const at = { clientX: 300, clientY: 300 };

    group.dispatchEvent(new PointerEvent('pointerdown', {
      bubbles: true, cancelable: true, button: 0, ...at
    }));
    window.dispatchEvent(new PointerEvent('pointermove', {
      clientX: at.clientX + dx, clientY: at.clientY + dy
    }));
    window.dispatchEvent(new PointerEvent('pointerup', {
      clientX: at.clientX + dx, clientY: at.clientY + dy
    }));
  }

  it('une pastille verte sur l\'élément marqué, dans chaque vue ; save() puis relu donne le même dessin (critère 1)', async () => {
    const { events } = await build();
    events.length = 0;

    editor.setLegend([ ITEM_A ]);
    editor.setElementLegend('APP-CAT', [ 'a' ]);

    expect(editor.getLegend()).toEqual([ ITEM_A ]);
    expect(editor.getElementLegend('APP-CAT')).toEqual([ 'a' ]);

    expect(dotsOf(container, 'n-VUE-1-NB')).toEqual([
      { fill: GREEN_RGB, title: 'Groupe applicatif', stroke: 'rgb(79, 98, 110)' }
    ]);
    expect(dotsOf(container, 'n-VUE-1-NC')).toEqual([]);

    // les deux changements : portée modèle, et l'événement de la légende
    expect(events.map((event) => event.type === 'changed' ? event.detail.scope : event.type))
      .toEqual([ 'model', 'legend-change', 'model', 'legend-change' ]);
    expect(events[ 3 ].detail).toEqual({ items: [ ITEM_A ], affichee: false });

    const saved = editor.save();
    expect(saved.modele.legende).toEqual({ items: [ ITEM_A ], elements: { 'APP-CAT': [ 'a' ] } });

    const svg = (await editor.exportDiagram({ format: 'svg' })).content;

    // dans l'autre vue aussi
    await editor.setCurrentVue('VUE-2');
    expect(dotsOf(container, 'n-VUE-2-NX')).toHaveLength(1);

    // relu : le même dessin, et le même enregistrement
    await editor.load(reloaded(saved));
    expect(dotsOf(container, 'n-VUE-1-NB')).toHaveLength(1);
    expect((await editor.exportDiagram({ format: 'svg' })).content).toBe(svg);
    expect(JSON.stringify(editor.save())).toBe(JSON.stringify(saved));
  });

  it('le cartouche : montré, déplacé, caché puis remontré à sa place ; les autres vues intactes (critère 2)', async () => {
    const { events, legendBox, canvas, commandStack } = await build();

    editor.setLegend([ ITEM_A, ITEM_ACME ]);

    expect(editor.isLegendShown()).toBe(false);
    expect(legendBox.getGraphics()).toBeNull();

    events.length = 0;
    editor.setLegendShown(true);

    expect(editor.isLegendShown()).toBe(true);
    expect(events.map((event) => event.type === 'changed' ? event.detail.scope : event.type))
      .toEqual([ 'graphics', 'legend-change' ]);
    expect(events[ 1 ].detail.affichee).toBe(true);

    const group = legendBox.getGraphics();
    expect(group.parentNode).toBe(canvas.getActiveLayer());
    expect([ ...group.querySelectorAll('text') ].map((text) => text.textContent))
      .toEqual([ 'Légende', 'Groupe applicatif', 'Périmètre Acme' ]);

    // à droite du dessin, en haut : il ne couvre rien ; et visible
    const drawing = boundsOf(viewElementsOf(editor.getDiagram()));
    const shown = editor.save().graphique.vues[ 'VUE-1' ].legende;
    expect(shown).toEqual({ x: drawing.x + drawing.width + 40, y: drawing.y });

    const viewbox = canvas.viewbox();
    const box = legendBox.getBounds();
    expect(box.x + box.width).toBeLessThanOrEqual(viewbox.x + viewbox.width);
    expect(box.y).toBeGreaterThanOrEqual(viewbox.y);

    // déplacé à la souris : une étape, sa nouvelle place enregistrée
    events.length = 0;
    dragBox(legendBox, 100 * viewbox.scale, 50 * viewbox.scale);

    const moved = { x: shown.x + 100, y: shown.y + 50 };
    expect(editor.save().graphique.vues[ 'VUE-1' ].legende).toEqual(moved);
    expect(legendBox.getBounds()).toMatchObject(moved);
    expect(events.map((event) => event.type === 'changed' ? event.detail.scope : event.type))
      .toEqual([ 'graphics', 'legend-change' ]);

    // l'autre vue n'en a pas
    expect(editor.save().graphique.vues[ 'VUE-2' ].legende).toBeUndefined();
    await editor.setCurrentVue('VUE-2');
    expect(editor.isLegendShown()).toBe(false);
    expect(legendBox.getGraphics()).toBeNull();

    // relu : la place est gardée
    const saved = editor.save();
    await editor.load(reloaded(saved));
    expect(editor.isLegendShown()).toBe(true);
    expect(legendBox.getBounds()).toMatchObject(moved);

    // caché : sa place reste dans le graphique, marquée masquée
    events.length = 0;
    editor.setLegendShown(false);
    expect(editor.isLegendShown()).toBe(false);
    expect(legendBox.getGraphics()).toBeNull();
    expect(legendBox.getBounds()).toBeNull();
    expect(editor.save().graphique.vues[ 'VUE-1' ].legende).toEqual({ ...moved, masquee: true });
    expect(events.map((event) => event.type === 'changed' ? event.detail.scope : event.type))
      .toEqual([ 'graphics', 'legend-change' ]);
    expect(events[ 1 ].detail.affichee).toBe(false);

    // relu caché : toujours caché, la place gardée
    await editor.load(reloaded(editor.save()));
    expect(editor.isLegendShown()).toBe(false);
    expect(legendBox.getGraphics()).toBeNull();
    expect(editor.save().graphique.vues[ 'VUE-1' ].legende).toEqual({ ...moved, masquee: true });

    // réaffiché : il revient à sa place, sans la marque
    editor.setLegendShown(true);
    expect(editor.isLegendShown()).toBe(true);
    expect(legendBox.getBounds()).toMatchObject(moved);
    expect(editor.save().graphique.vues[ 'VUE-1' ].legende).toEqual(moved);

    // chaque bascule est une étape : annuler le réaffichage le recache,
    // annuler le masquage le remet à sa place
    editor.setLegendShown(false);
    commandStack.undo();
    expect(editor.isLegendShown()).toBe(true);
    expect(legendBox.getBounds()).toMatchObject(moved);
    commandStack.undo();
    expect(editor.isLegendShown()).toBe(false);
    expect(editor.save().graphique.vues[ 'VUE-1' ].legende).toEqual({ ...moved, masquee: true });
    commandStack.redo();
    expect(editor.save().graphique.vues[ 'VUE-1' ].legende).toEqual(moved);
  });

  it('retirer un item retire ses marquages, compte donné avant (critère 3, piège 2)', async () => {
    await build();

    editor.setLegend([ ITEM_A, ITEM_ACME ]);
    editor.setElementLegend('APP-CAT', [ 'acme', 'a' ]);
    editor.setElementLegend('APP-SIGB', [ 'a' ]);
    editor.setElementLegend({ viewElementId: 'NG' }, [ 'a' ]);

    // dans l'ordre de la légende, quel que soit l'ordre donné
    expect(editor.getElementLegend('APP-CAT')).toEqual([ 'a', 'acme' ]);

    expect(editor.countLegendMarks('a')).toBe(3);
    expect(editor.countLegendMarks('acme')).toBe(1);
    expect(editor.countLegendMarks('inconnu')).toBe(0);

    editor.setLegend([ ITEM_ACME ]);

    expect(editor.getElementLegend('APP-CAT')).toEqual([ 'acme' ]);
    expect(editor.getElementLegend('APP-SIGB')).toEqual([]);
    expect(editor.getElementLegend({ viewElementId: 'NG' })).toEqual([]);
    expect(editor.countLegendMarks('a')).toBe(0);

    const saved = editor.save();
    expect(saved.modele.legende).toEqual({ items: [ ITEM_ACME ], elements: { 'APP-CAT': [ 'acme' ] } });
    expect(saved.modele.vues[ 0 ].noeuds.find((noeud) => noeud.id === 'NG').generique.legende)
      .toBeUndefined();

    // plus d'item : plus de légende du tout
    editor.setLegend([]);
    expect(editor.save().modele.legende).toBeUndefined();
    expect(dotsOf(container, 'n-VUE-1-NB')).toEqual([]);
  });

  it('sans légende, save() rend les mêmes octets ; relu puis réenregistré aussi (critère 4, piège 1)', async () => {
    const plain = library();
    await build(plain);

    const first = editor.save();
    expect('legende' in first.modele).toBe(false);
    expect(Object.values(first.graphique.vues).some((vue) => 'legende' in vue)).toBe(false);

    // poser puis retirer une légende : rien ne reste
    editor.setLegend([ ITEM_A ]);
    editor.setElementLegend('APP-CAT', [ 'a' ]);
    editor.setLegend([]);

    expect(JSON.stringify(editor.save())).toBe(JSON.stringify(first));

    // une vue qui a montré le cartouche garde sa place, même caché ; les
    // vues qui ne l'ont jamais montré n'ont toujours pas de clé
    editor.setLegendShown(true);
    editor.setLegendShown(false);
    expect(editor.save().graphique.vues[ 'VUE-1' ].legende).toMatchObject({ masquee: true });
    expect(editor.save().graphique.vues[ 'VUE-2' ]).not.toHaveProperty('legende');

    // avec légende : load(save()) puis save() rend les mêmes octets
    editor.setLegend([ ITEM_A, ITEM_ACME ]);
    editor.setElementLegend('PRC-PRET', [ 'acme' ]);
    editor.setElementLegend({ viewElementId: 'NG' }, [ 'acme', 'a' ]);
    editor.setLegendShown(true);

    const saved = editor.save();
    expect(saved.modele.vues[ 0 ].noeuds.find((noeud) => noeud.id === 'NG').generique)
      .toEqual({ type: 'application', archimate: 'ApplicationComponent',
        nom: 'Futur outil Acme', legende: [ 'a', 'acme' ] });

    await editor.load(reloaded(saved));
    expect(JSON.stringify(editor.save())).toBe(JSON.stringify(saved));
  });

  it('l\'échange Open Group ne garde aucune trace de la légende (critère 5)', async () => {
    await build();
    const plain = editor.exportExchange();

    editor.setLegend([ ITEM_A ]);
    editor.setElementLegend('APP-CAT', [ 'a' ]);
    editor.setLegendShown(true);

    await editor.load(reloaded(editor.save()));

    const xml = editor.exportExchange();
    expect(xml).not.toContain('Groupe applicatif');
    expect(xml).not.toContain('Légende');
    expect(xml).toBe(plain);
  });

  it('un marquage vers une clé ou un item absent : ignoré à la lecture, retiré à l\'enregistrement, sans erreur (piège 3)', async () => {
    const input = library();
    input.legende = {
      items: [ ITEM_A ],
      elements: {
        'APP-CAT': [ 'a', 'disparu' ],
        'APP-DISPARUE': [ 'a' ],
        'REL-FLX': [ 'a' ]
      }
    };
    input.vues[ 0 ].noeuds.find((noeud) => noeud.id === 'NG').generique.legende = [ 'disparu', 'a' ];

    const { events } = await build(input);

    expect(events.find((event) => event.type === 'legend-change').detail)
      .toEqual({ items: [ ITEM_A ], affichee: false });

    expect(dotsOf(container, 'n-VUE-1-NB')).toHaveLength(1);
    expect(dotsOf(container, 'n-VUE-1-NG')).toHaveLength(1);
    expect(editor.getElementLegend('APP-CAT')).toEqual([ 'a' ]);

    const saved = editor.save();
    expect(saved.modele.legende).toEqual({ items: [ ITEM_A ], elements: { 'APP-CAT': [ 'a' ] } });
    expect(saved.modele.vues[ 0 ].noeuds.find((noeud) => noeud.id === 'NG').generique.legende)
      .toEqual([ 'a' ]);
  });

  it('beaucoup d\'items : trois pastilles puis « +n », chacune avec son liseré (piège 4)', async () => {
    await build();

    const items = [ 'un', 'deux', 'trois', 'quatre', 'cinq', 'six' ].map((id, index) => ({
      id, libelle: `Item ${ id }`, couleur: `#00${ index }0${ index }0`
    }));

    editor.setLegend(items);
    editor.setElementLegend('APP-SIGB', items.map((item) => item.id));

    const dots = dotsOf(container, 'n-VUE-1-NC');
    expect(dots.map((dot) => dot.title)).toEqual([ 'Item un', 'Item deux', 'Item trois' ]);
    expect(dots.every((dot) => dot.stroke && dot.stroke !== 'none')).toBe(true);

    const more = container.querySelector('[data-element-id="n-VUE-1-NC"] .ua-legende-pastilles text');
    expect(more.textContent).toBe('+3Item quatre, Item cinq, Item six');
    expect(more.querySelector('title').textContent).toBe('Item quatre, Item cinq, Item six');

    // quatre items : quatre pastilles, pas de « +n »
    editor.setElementLegend('APP-SIGB', [ 'un', 'deux', 'trois', 'quatre' ]);
    expect(dotsOf(container, 'n-VUE-1-NC')).toHaveLength(4);
    expect(container.querySelector('[data-element-id="n-VUE-1-NC"] .ua-legende-pastilles text'))
      .toBeNull();
  });

  it('refus clairs : couleur, id en double, item ou élément inconnu, lecture seule (piège 5)', async () => {
    await build();

    expect(() => editor.setLegend([ { id: 'a', libelle: 'Acme', couleur: '#2e7d3' } ]))
      .toThrow(expect.objectContaining({ name: 'LegendError', code: 'couleur-invalide' }));
    expect(() => editor.setLegend([ { id: 'a', libelle: 'Acme', couleur: 'green' } ]))
      .toThrow(/#rrggbb/);
    expect(() => editor.setLegend([ ITEM_A, { ...ITEM_ACME, id: 'a' } ]))
      .toThrow(expect.objectContaining({ code: 'item-en-double' }));
    expect(() => editor.setLegend([ { id: '', libelle: 'Acme', couleur: GREEN } ]))
      .toThrow(expect.objectContaining({ code: 'legende-invalide' }));
    expect(() => editor.setLegend('a'))
      .toThrow(expect.objectContaining({ code: 'legende-invalide' }));

    // un refus ne change rien
    expect(editor.getLegend()).toEqual([]);

    editor.setLegend([ ITEM_A ]);

    expect(() => editor.setElementLegend('APP-CAT', [ 'b' ]))
      .toThrow(expect.objectContaining({ code: 'item-inconnu' }));
    expect(() => editor.setElementLegend('REL-FLX', [ 'a' ]))
      .toThrow(expect.objectContaining({ code: 'element-inconnu' }));
    expect(() => editor.setElementLegend('APP-INCONNUE', [ 'a' ]))
      .toThrow(expect.objectContaining({ code: 'element-inconnu' }));
    expect(() => editor.setElementLegend({ viewElementId: 'NA' }, [ 'a' ]))
      .toThrow(expect.objectContaining({ code: 'element-inconnu' }));
  });

  it('Ctrl+Z défait chaque changement : items, marquage, cartouche montré, déplacé (piège 7)', async () => {
    const { commandStack, legendBox } = await build();

    editor.setLegend([ ITEM_A ]);
    editor.setElementLegend('APP-CAT', [ 'a' ]);
    editor.setLegendShown(true);

    const shown = legendBox.getBounds();
    dragBox(legendBox, 40, 0);
    expect(legendBox.getBounds().x).not.toBe(shown.x);

    commandStack.undo(); // déplacement
    expect(legendBox.getBounds()).toEqual(shown);

    commandStack.undo(); // montré
    expect(editor.isLegendShown()).toBe(false);
    expect(legendBox.getGraphics()).toBeNull();

    commandStack.undo(); // marquage
    expect(editor.getElementLegend('APP-CAT')).toEqual([]);
    expect(dotsOf(container, 'n-VUE-1-NB')).toEqual([]);

    commandStack.undo(); // items
    expect(editor.getLegend()).toEqual([]);

    commandStack.redo();
    commandStack.redo();
    expect(dotsOf(container, 'n-VUE-1-NB')).toHaveLength(1);

    // retirer l'item puis annuler : le marquage revient
    editor.setLegend([]);
    expect(editor.getElementLegend('APP-CAT')).toEqual([]);
    commandStack.undo();
    expect(editor.getElementLegend('APP-CAT')).toEqual([ 'a' ]);
  });

  it('pastilles et cartouche ne sont pas des éléments : ni sélection, ni lasso, ni copie, ni comptés (piège 6)', async () => {
    const { registry, selection, legendBox } = await build();

    const before = registry.getAll().length;
    const svgBefore = await editor.exportDiagram({ format: 'svg' });

    editor.setLegend([ ITEM_A ]);
    editor.setElementLegend('APP-CAT', [ 'a' ]);
    editor.setLegendShown(true);

    expect(registry.getAll()).toHaveLength(before);

    editor.selectAll();
    const selected = selection.get();
    expect(selected.every((element) => element.businessObject)).toBe(true);
    expect(editor.copy()).toBe(selected.filter((element) =>
      !element.labelTarget).length);

    // un clic sur le cartouche ne sélectionne rien et ne vide pas la sélection
    legendBox.getGraphics().dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(selection.get()).toEqual(selected);

    const svg = await editor.exportDiagram({ format: 'svg' });
    expect(svg.counts).toEqual(svgBefore.counts);
  });

  it('exports SVG : les pastilles et le cartouche montré, dans le cadre (piège 8)', async () => {
    const { legendBox } = await build();

    editor.setLegend([ ITEM_A ]);
    editor.setElementLegend('APP-CAT', [ 'a' ]);

    let svg = (await editor.exportDiagram({ format: 'svg' })).content;
    expect(svg).toContain(`fill="${ GREEN_RGB }"`);
    expect(svg).toContain('<title>Groupe applicatif</title>');
    expect(svg).not.toContain('Légende');

    editor.setLegendShown(true);

    // placé loin à droite : le cadre de l'export l'englobe
    const scale = editor.getDiagram().get('canvas').viewbox().scale;
    const shown = legendBox.getBounds();
    dragBox(legendBox, (900 - shown.x) * scale, (500 - shown.y) * scale);

    const bounds = legendBox.getBounds();
    expect(bounds).toMatchObject({ x: 900, y: 500 });

    svg = (await editor.exportDiagram({ format: 'svg' })).content;
    expect(svg).toContain('>Légende<');

    const [ x, y, width, height ] = /viewBox="([^"]+)"/.exec(svg)[ 1 ].split(' ').map(Number);
    expect(x + width).toBeGreaterThanOrEqual(bounds.x + bounds.width);
    expect(y + height).toBeGreaterThanOrEqual(bounds.y + bounds.height);

    // le cartouche est aussi dans la couche active du canvas (ce que
    // l'hôte peut prendre lui-même)
    const layer = editor.getDiagram().get('canvas').getActiveLayer();
    expect(layer.querySelector('.ua-legende')).toBe(legendBox.getGraphics());
  });

  it('lecture seule : pastilles et cartouche montrés, rien de modifiable ; afficher le cartouche reste un affichage', async () => {
    const input = library();
    input.legende = { items: [ ITEM_A ], elements: { 'APP-CAT': [ 'a' ] } };

    const { events, legendBox } = await build(input, { readOnly: true });

    expect(dotsOf(container, 'n-VUE-1-NB')).toHaveLength(1);
    expect(editor.getLegend()).toEqual([ ITEM_A ]);
    expect(editor.countLegendMarks('a')).toBe(1);

    expect(() => editor.setLegend([]))
      .toThrow(expect.objectContaining({ code: 'lecture-seule' }));
    expect(() => editor.setElementLegend('APP-CAT', []))
      .toThrow(expect.objectContaining({ code: 'lecture-seule' }));

    const saved = JSON.stringify(editor.save());
    events.length = 0;

    editor.setLegendShown(true);

    expect(editor.isLegendShown()).toBe(true);
    expect(legendBox.getGraphics()).toBeTruthy();
    expect(legendBox.getGraphics().getAttribute('style')).toBeNull(); // pas déplaçable
    expect(events.map((event) => event.type)).toEqual([ 'legend-change' ]);
    expect(JSON.stringify(editor.save())).toBe(saved);

    // l'export montre ce que l'écran montre
    expect((await editor.exportDiagram({ format: 'svg' })).content).toContain('>Légende<');

    // caché puis remontré : à la même place, toujours sans enregistrement
    const place = legendBox.getBounds();
    editor.setLegendShown(false);
    expect(editor.isLegendShown()).toBe(false);
    expect(legendBox.getGraphics()).toBeNull();
    expect((await editor.exportDiagram({ format: 'svg' })).content).not.toContain('>Légende<');
    editor.setLegendShown(true);
    expect(legendBox.getBounds()).toEqual(place);
    expect(JSON.stringify(editor.save())).toBe(saved);
  });

  it('un élément générique porte ses marquages, copiés avec lui', async () => {
    const { registry, selection } = await build();

    editor.setLegend([ ITEM_A, ITEM_ACME ]);
    editor.setElementLegend({ viewElementId: 'NG' }, [ 'acme' ]);

    expect(dotsOf(container, 'n-VUE-1-NG')).toEqual([
      { fill: 'rgb(21, 101, 192)', title: 'Périmètre Acme', stroke: 'rgb(79, 98, 110)' }
    ]);

    selection.select(registry.get('n-VUE-1-NG'));
    expect(editor.copy()).toBe(1);
    await editor.paste({ x: 700, y: 400 });

    const pasted = registry.filter((shape) => !shape.labelTarget && shape.businessObject &&
      shape.businessObject.hostGeneric && shape.businessObject.hostNodeId !== 'NG')[ 0 ];

    expect(editor.getElementLegend({ viewElementId: pasted.businessObject.hostNodeId }))
      .toEqual([ 'acme' ]);
    expect(dotsOf(container, pasted.id)).toHaveLength(1);
  });
});
