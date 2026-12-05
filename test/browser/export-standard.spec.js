import { describe, it, expect, afterEach } from 'vitest';
import { load as loadYaml } from 'js-yaml';

import '../../src/index.ts';

import packageJson from '../../package.json';
import capabilitiesFile from '../../schema/export-capabilities.json';
import exampleYaml from '../../examples/boutique/modele-hydrate.yaml?raw';

const elements = [];

afterEach(() => {
  while (elements.length) {
    elements.pop().remove();
  }
});

async function loaded({ attach = true } = {}) {
  const element = document.createElement('urban-archimate');
  element.setAttribute('style', 'width:1200px;height:800px');

  if (attach) {
    document.body.appendChild(element);
    elements.push(element);
  }

  await element.loadModel(loadYaml(exampleYaml));
  return element;
}

/** Width and height read from the PNG header (IHDR). */
function pngSize(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

/** Alpha of the top-left pixel of a PNG. */
async function cornerAlpha(bytes) {
  const bitmap = await createImageBitmap(new Blob([ bytes ], { type: 'image/png' }));
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const context = canvas.getContext('2d');
  context.drawImage(bitmap, 0, 0);
  return context.getImageData(0, 0, 1, 1).data[ 3 ];
}

async function rejection(promise) {
  try {
    await promise;
  } catch (error) {
    return error;
  }

  throw new Error('la promesse aurait dû être rejetée');
}

describe('getExportCapabilities() (standard urban-* §1.1)', () => {

  it('cinq formats, version du paquet ; même réponse avant, après le chargement et hors page', async () => {
    const detached = document.createElement('urban-archimate');
    const before = await detached.getExportCapabilities();

    expect(before.standard).toBe('1');
    expect(before.component).toEqual({ name: 'urban-archimate', version: packageJson.version });
    expect(before.formats.map((format) => format.id))
      .toEqual([ 'svg', 'png', 'archimate-exchange', 'mermaid', 'plantuml' ]);

    const element = await loaded();
    expect(await element.getExportCapabilities()).toEqual(before);
  });

  it('identique au fichier jumeau publié dans le paquet Python', async () => {
    const element = document.createElement('urban-archimate');
    expect(await element.getExportCapabilities()).toEqual(capabilitiesFile);
  });

  it('options réservées : margin et background pour svg et png, scale de 1 à 4 pour png', async () => {
    const { formats } = await document.createElement('urban-archimate').getExportCapabilities();
    const png = formats.find((format) => format.id === 'png');

    expect(png.options.map((option) => option.id)).toEqual([ 'margin', 'background', 'scale' ]);
    const scale = png.options.find((option) => option.id === 'scale');
    expect([ scale.default, scale.min, scale.max ]).toEqual([ 2, 1, 4 ]);
  });
});

describe('exportDiagram() : PNG (standard urban-* §5 bis)', () => {

  it('PNG valide, dimensions = dessin × scale, même cadre que le SVG, octets identiques d\'un appel à l\'autre', async () => {
    const element = await loaded();

    const svg = await element.exportDiagram({ format: 'svg' });
    const root = new DOMParser().parseFromString(svg.content, 'image/svg+xml').documentElement;
    const width = Number(root.getAttribute('width'));
    const height = Number(root.getAttribute('height'));

    const png = await element.exportDiagram({ format: 'png' });
    const again = await element.exportDiagram({ format: 'png' });

    expect(png.mediaType).toBe('image/png');
    expect(png.content).toBeInstanceOf(Uint8Array);
    expect(Array.from(png.content.slice(0, 8))).toEqual([ 137, 80, 78, 71, 13, 10, 26, 10 ]);
    expect(pngSize(png.content)).toEqual({ width: width * 2, height: height * 2 });
    expect(png.filename).toBe('boutique-vue-applicative.png');
    expect(Array.from(again.content)).toEqual(Array.from(png.content));

    const triple = await element.exportDiagram({ format: 'png', options: { scale: 3 } });
    expect(pngSize(triple.content)).toEqual({ width: width * 3, height: height * 3 });
  });

  it('fond blanc par défaut ; transparent donne un canal alpha', async () => {
    const element = await loaded();

    const plain = await element.exportDiagram({ format: 'png' });
    const clear = await element.exportDiagram({ format: 'png', options: { background: 'transparent' } });

    expect(await cornerAlpha(plain.content)).toBe(255);
    expect(await cornerAlpha(clear.content)).toBe(0);
  });

  it('même PNG sur un élément jamais attaché', async () => {
    const shown = await (await loaded()).exportDiagram({ format: 'png' });
    const detached = await (await loaded({ attach: false })).exportDiagram({ format: 'png' });

    expect(Array.from(detached.content)).toEqual(Array.from(shown.content));
  });

  it('police de la page absente : repli générique, et l\'avertissement le dit', async () => {
    // no IBM Plex stylesheet in the test page
    const png = await (await loaded()).exportDiagram({ format: 'png' });
    expect(png.warnings.map((warning) => warning.code)).toContain('EXPORT_FONT_FALLBACK');
  });
});

describe('exportDiagram() : échange ArchiMate et erreurs (standard urban-* §1.3)', () => {

  it('archimate-exchange rend ce que rend exportExchange()', async () => {
    const element = await loaded();
    const result = await element.exportDiagram({ format: 'archimate-exchange' });

    expect(result.content).toBe(element.exportExchange());
    expect(result.mediaType).toBe('application/xml');
    expect(result.filename).toBe('boutique-vue-applicative.xml');
    expect(result.version).toBe('3.1');
    expect(result.view).toBeUndefined();
  });

  it('valeurs inconnues refusées avec le bon code, jamais remplacées par le défaut', async () => {
    const element = await loaded();

    const format = await rejection(element.exportDiagram({ format: 'visio' }));
    expect(format.name).toBe('ExportError');
    expect(format.code).toBe('EXPORT_FORMAT_UNKNOWN');
    expect(format.detail.accepted).toEqual([ 'svg', 'png', 'archimate-exchange', 'mermaid', 'plantuml' ]);

    expect((await rejection(element.exportDiagram(
      { format: 'archimate-exchange', version: '3.0' }))).code).toBe('EXPORT_VERSION_UNKNOWN');
    expect((await rejection(element.exportDiagram(
      { format: 'svg', genre: 'sequenceDiagram' }))).code).toBe('EXPORT_GENRE_UNKNOWN');
    expect((await rejection(element.exportDiagram(
      { format: 'svg', view: 'VUE-ABSENTE' }))).code).toBe('EXPORT_VIEW_UNKNOWN');
    expect((await rejection(element.exportDiagram(
      { format: 'svg', options: { zoom: 2 } }))).code).toBe('EXPORT_OPTION_INVALID');
    expect((await rejection(element.exportDiagram(
      { format: 'png', options: { scale: 8 } }))).code).toBe('EXPORT_OPTION_INVALID');
    expect((await rejection(element.exportDiagram(
      { format: 'svg', options: { background: 'pas-une-couleur' } }))).code).toBe('EXPORT_OPTION_INVALID');
  });

  it('aucun modèle chargé : EXPORT_NO_DOCUMENT, attaché ou non', async () => {
    const detached = document.createElement('urban-archimate');
    expect((await rejection(detached.exportDiagram({ format: 'svg' }))).code)
      .toBe('EXPORT_NO_DOCUMENT');

    const attached = document.createElement('urban-archimate');
    document.body.appendChild(attached);
    elements.push(attached);
    expect((await rejection(attached.exportDiagram({ format: 'png' }))).code)
      .toBe('EXPORT_NO_DOCUMENT');
  });

  it('un élément chargé hors page est dessiné dès qu\'on l\'attache', async () => {
    const element = await loaded({ attach: false });
    expect(element.editor).toBeNull();

    document.body.appendChild(element);
    elements.push(element);
    await new Promise((resolve) => element.addEventListener('import-done', resolve, { once: true }));

    expect(element.editor.currentVue.id).toBe('VUE-COOPERATION');
    expect(element.save().modele.id).toBe('MOD-BOUTIQUE-APPLICATIF');
  });

  it('retiré puis remis dans la page : l\'éditeur est recréé avec le modèle', async () => {
    const element = await loaded();
    element.remove();
    expect(element.editor).toBeNull();

    document.body.appendChild(element);
    await new Promise((resolve) => element.addEventListener('import-done', resolve, { once: true }));
    expect(element.save().modele.id).toBe('MOD-BOUTIQUE-APPLICATIF');
  });
});
