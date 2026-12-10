import { describe, it, expect, afterEach } from 'vitest';
import { load as loadYaml } from 'js-yaml';

import '../../src/index.ts';

import exampleYaml from '../../examples/boutique/modele-hydrate.yaml?raw';

/** The example model, with a second view (other objects, other places). */
function twoViewModel() {
  const model = loadYaml(exampleYaml);

  model.vues.push({
    id: 'VUE-OBJETS',
    nom: 'Objets manipulés',
    noeuds: [
      { id: 'M1', element: 'OBJ-COMMANDE' },
      { id: 'M2', element: 'API-CATALOGUE' }
    ]
  });

  model.graphique.data.vues[ 'VUE-OBJETS' ] = {
    noeuds: {
      M1: { x: 100, y: 100, l: 160, h: 70 },
      M2: { x: 500, y: 320, l: 140, h: 60 }
    }
  };

  return model;
}

const containers = [];

afterEach(() => {
  while (containers.length) {
    containers.pop().remove();
  }
});

/** An attached <urban-archimate>, styled by `style` (visible by default). */
async function attachedElement(style = 'width:1200px;height:800px') {
  const element = document.createElement('urban-archimate');
  element.setAttribute('style', style);
  document.body.appendChild(element);
  containers.push(element);
  await element.loadModel(twoViewModel());
  return element;
}

function parse(svg) {
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
  return doc;
}

/**
 * The text drawn in an SVG, lines joined by a space: a label wraps
 * into several <tspan> depending on the font metrics of the machine
 * (the CI fallback font is wider than the local one).
 */
function drawnText(svg) {
  const lines = Array.from(parse(svg).querySelectorAll('text')).flatMap((text) => {
    const spans = text.querySelectorAll('tspan');
    return spans.length ? Array.from(spans, (span) => span.textContent) : [ text.textContent ];
  });

  return lines.join(' ').replace(/\s+/g, ' ');
}

describe('saveSVG() et export svg (bug fda46e4d, standard urban-* §5)', () => {

  it('saveSVG() rend le dessin de la vue courante, pas un SVG vide', async () => {
    const element = await attachedElement();
    await element.setCurrentVue('VUE-OBJETS');

    const { svg } = await element.editor.getDiagram().saveSVG();
    const root = parse(svg).documentElement;

    expect(Number(root.getAttribute('width'))).toBeGreaterThan(100);
    expect(Number(root.getAttribute('height'))).toBeGreaterThan(100);

    // the drawing of view 2: its two objects, not the four of view 1
    const text = drawnText(svg);
    expect(text).toContain('Commande');
    expect(text).toContain('API Catalogue');
    expect(text).not.toContain('Boutique');
  });

  it('SVG autonome : XML strict, ids valides, aucune var(--), aucun artefact, aucun lien externe', async () => {
    const element = await attachedElement();
    const result = await element.exportDiagram({ format: 'svg' });
    const svg = result.content;

    const doc = parse(svg);
    expect(doc.querySelector('parsererror')).toBeNull();
    expect(svg.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);

    for (const node of doc.querySelectorAll('[id]')) {
      expect(node.getAttribute('id')).toMatch(/^[A-Za-z_][\w.-]*$/);
    }

    expect(svg).not.toContain('var(--');
    expect(svg).not.toMatch(/djs-hit|djs-outline/);
    expect(svg).not.toMatch(/href="https?:/);

    // the relation arrowheads are in the file's own defs
    const markerRefs = [ ...svg.matchAll(/marker-(?:start|end)="url\(#([^)]+)\)"/g) ]
      .map((match) => match[ 1 ]);
    expect(markerRefs.length).toBeGreaterThan(0);
    for (const id of markerRefs) {
      expect(doc.querySelector(`defs [id="${ id }"]`)).not.toBeNull();
    }

    // every font-family ends with a generic family
    for (const node of doc.querySelectorAll('[font-family]')) {
      expect(node.getAttribute('font-family')).toMatch(/(serif|sans-serif|monospace)$/);
    }

    // white background by default, the drawing framed with a margin
    const root = doc.documentElement;
    const [ , , width, height ] = root.getAttribute('viewBox').split(' ').map(Number);
    expect(width).toBe(Number(root.getAttribute('width')));
    expect(height).toBe(Number(root.getAttribute('height')));
    expect(doc.querySelector('svg > rect').getAttribute('fill')).toBe('#ffffff');
  });

  it('saveSVG() et le format svg rendent le même dessin ; deux appels, le même contenu', async () => {
    const element = await attachedElement();

    const first = await element.exportDiagram({ format: 'svg' });
    const second = await element.exportDiagram({ format: 'svg' });
    const { svg } = await element.editor.getDiagram().saveSVG();

    expect(second.content).toBe(first.content);
    expect(svg).toBe(first.content);
  });

  it('exporter une vue non affichée : son dessin, la vue affichée ne bouge pas, aucun événement', async () => {
    const element = await attachedElement();

    const events = [];
    for (const type of [ 'changed', 'selection', 'vue-changed', 'import-done' ]) {
      element.addEventListener(type, () => events.push(type));
    }

    const v1 = await element.exportDiagram({ format: 'svg' });
    const v2 = await element.exportDiagram({ format: 'svg', view: 'VUE-OBJETS' });

    expect(v2.content).not.toBe(v1.content);
    expect(v2.view).toEqual({ id: 'VUE-OBJETS', label: 'Objets manipulés' });
    expect(v2.views.map((vue) => vue.id)).toEqual([ 'VUE-COOPERATION', 'VUE-OBJETS' ]);
    expect(element.editor.currentVue.id).toBe('VUE-COOPERATION');
    expect(events).toEqual([]);
  });

  it('même contenu visible, visibility:hidden, display:none, hors écran et jamais attaché', async () => {
    const reference = (await (await attachedElement())
      .exportDiagram({ format: 'svg', view: 'VUE-OBJETS' })).content;

    for (const style of [
      'width:1200px;height:800px;visibility:hidden',
      'width:1200px;height:800px;display:none',
      'width:1200px;height:800px;position:fixed;left:-20000px',
      'width:0;height:0'
    ]) {
      const element = await attachedElement(style);
      const result = await element.exportDiagram({ format: 'svg', view: 'VUE-OBJETS' });
      expect(result.content, style).toBe(reference);
    }

    const detached = document.createElement('urban-archimate');
    await detached.loadModel(twoViewModel());
    const result = await detached.exportDiagram({ format: 'svg', view: 'VUE-OBJETS' });
    expect(result.content).toBe(reference);
    expect(detached.isConnected).toBe(false);
  });

  it('une vue vide rend un SVG valide avec EXPORT_EMPTY ; les compteurs disent ce qui est exporté', async () => {
    const element = await attachedElement();

    const full = await element.exportDiagram({ format: 'svg' });
    expect(full.counts.exported).toEqual({ element: 3, relation: 1, note: 1 });
    expect(full.counts.skipped).toEqual({});
    expect(full.warnings).toEqual([]);

    await element.editor.addVue('Vue vide');
    const vide = element.editor.currentVue.id;

    const result = await element.exportDiagram({ format: 'svg', view: vide });
    expect(parse(result.content).querySelector('parsererror')).toBeNull();
    expect(result.warnings.map((warning) => warning.code)).toEqual([ 'EXPORT_EMPTY' ]);
    expect(result.counts.exported).toEqual({});
  });

  it('nom de fichier : slug du modèle, suffixé de la vue quand il y en a plusieurs', async () => {
    const element = await attachedElement();

    const result = await element.exportDiagram({ format: 'svg', view: 'VUE-OBJETS' });
    expect(result.filename).toBe('boutique-vue-applicative-objets-manipules.svg');

    const single = document.createElement('urban-archimate');
    await single.loadModel(exampleYaml);
    const one = await single.exportDiagram({ format: 'svg' });
    expect(one.filename).toBe('boutique-vue-applicative.svg');
  });

  it('le dessin suit l\'état vivant : un objet déplacé est exporté à sa nouvelle place', async () => {
    const element = await attachedElement();
    const diagram = element.editor.getDiagram();
    const registry = diagram.get('elementRegistry');

    const before = await element.exportDiagram({ format: 'svg' });
    diagram.get('modeling').moveElements(
      [ registry.get('n-VUE-COOPERATION-N3') ], { x: 300, y: 0 },
      diagram.get('canvas').getRootElement());
    const after = await element.exportDiagram({ format: 'svg' });

    const widthOf = (svg) => Number(parse(svg).documentElement.getAttribute('width'));
    expect(widthOf(after.content)).toBe(widthOf(before.content) + 300);
  });
});
