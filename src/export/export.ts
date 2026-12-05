/**
 * `exportDiagram` of the urban-* export standard: one call produces
 * the file, its proposed name and the count of what was exported.
 *
 * No side effect: neither the document, the selection, the current
 * view nor the zoom change, and no modification event is emitted.
 * Two identical calls on the same document return the same content.
 */

import type { HydratedModel, ModelView } from '../contract/types.ts';

import { exportCapabilities } from './capabilities.ts';
import { ExportError } from './errors.ts';
import { embeddedFontFaces, rasterize, withFontFaces } from './png.ts';
import { resolveRequest, slug } from './request.ts';
import { serializeDiagramSvg } from './svg.ts';
import { exportMermaid, exportPlantUml } from './text.ts';
import { withRenderTwin, type TwinFactory } from './twin.ts';

import type { ExportRequest, ExportResult, ExportWarning } from './types.ts';

/** What an export needs from the component. */
export interface ExportContext {

  /** The live state of the model; null when nothing is loaded. */
  model: HydratedModel | null;

  /** The view the user sees (default of the 'view' scope). */
  currentVueId: string | null;

  /** Where the theme tokens are read (the element, when attached). */
  tokenSource: Element | null;

  /** Builds the read-only editor of the render twin. */
  createEditor: TwinFactory;

  /** The Open Group exchange file, as exportExchange() returns it. */
  exchange(): string;
}

const viewLabel = (vue: ModelView) => ({ id: vue.id, label: vue.nom || vue.id });

function fileName(model: HydratedModel, extension: string, vue?: ModelView): string {
  const base = slug(model.nom) || slug(model.id) || 'modele';
  const views = model.vues || [];
  const suffix = vue && views.length > 1 ? slug(vue.nom) || slug(vue.id) : '';

  return `${ suffix ? `${ base }-${ suffix }` : base }.${ extension }`;
}

const empty = (): ExportWarning => ({
  code: 'EXPORT_EMPTY',
  message: 'la vue ne contient rien : le fichier est valide mais vide'
});

export async function exportDiagram(
    context: ExportContext,
    request: ExportRequest
): Promise<ExportResult> {

  const resolved = resolveRequest(exportCapabilities(), request);
  const { format } = resolved;

  const model = context.model;

  if (!model) {
    throw new ExportError('EXPORT_NO_DOCUMENT', 'aucun modèle chargé');
  }

  const base = {
    format: format.id,
    genre: resolved.genre,
    version: resolved.version,
    mediaType: format.mediaType
  };

  try {
    if (format.id === 'archimate-exchange') {
      return {
        ...base,
        filename: fileName(model, format.extension),
        content: context.exchange(),
        counts: {
          exported: {
            element: (model.elements || []).length,
            relation: (model.relationships || []).length,
            vue: (model.vues || []).length
          },
          skipped: {}
        },
        warnings: []
      };
    }

    // 'view' scope: svg, png, mermaid, plantuml
    const vues = model.vues || [];
    const vueId = resolved.view ?? context.currentVueId ?? (vues[ 0 ] && vues[ 0 ].id);
    const vue = vues.find((candidate) => candidate.id === vueId);

    if (resolved.view !== undefined && !vue) {
      throw new ExportError('EXPORT_VIEW_UNKNOWN', `vue inconnue : ${ resolved.view }`,
        { requested: resolved.view, accepted: vues.map((candidate) => candidate.id) });
    }

    // text formats: from the live model, no drawing involved
    if (format.id === 'mermaid' || format.id === 'plantuml') {
      const text = vue
        ? (format.id === 'mermaid'
          ? exportMermaid(model, vue, resolved.version)
          : exportPlantUml(model, vue))
        : null;

      const warnings = text ? [ ...text.warnings ] : [];
      const exported = text ? Object.values(text.counts.exported).reduce((a, b) => a + b, 0) : 0;

      if (!exported) {
        warnings.unshift(empty());
      }

      return {
        ...base,
        filename: fileName(model, format.extension, vue),
        content: text ? text.content
          : (format.id === 'mermaid' ? 'flowchart LR\n' : '@startuml\n@enduml\n'),
        view: vue ? viewLabel(vue) : undefined,
        views: vues.map(viewLabel),
        counts: text ? text.counts : { exported: {}, skipped: {} },
        warnings
      };
    }

    const margin = resolved.options.margin as number;
    const background = resolved.options.background as string;

    const serialized = vue
      ? await withRenderTwin(model, vue.id, context.tokenSource, context.createEditor,
        (viewer) => serializeDiagramSvg(viewer, { margin, background }))
      : null;

    const warnings: ExportWarning[] = [];

    if (!serialized || serialized.empty) {
      warnings.push(empty());
    }

    const svg = serialized
      ? serialized.svg
      : emptySvg(margin, background);
    const width = serialized ? serialized.width : Math.max(2 * margin, 1);
    const height = serialized ? serialized.height : Math.max(2 * margin, 1);

    const result = {
      ...base,
      filename: fileName(model, format.extension, vue),
      view: vue ? viewLabel(vue) : undefined,
      views: vues.map(viewLabel),
      counts: serialized ? serialized.counts : { exported: {}, skipped: {} },
      warnings
    };

    if (format.id === 'svg') {
      return { ...result, content: svg };
    }

    // png: the same drawing, rasterised
    const fonts = serialized
      ? await embeddedFontFaces(serialized.fontFamilies, serialized.texts)
      : { css: '', missing: [] };

    if (fonts.missing.length) {
      warnings.push({
        code: 'EXPORT_FONT_FALLBACK',
        message: `police non embarquée dans le PNG (${ fonts.missing.join(', ') }) : ` +
          'le texte est rendu avec la famille de repli'
      });
    }

    const content = await rasterize(
      withFontFaces(svg, fonts.css), width, height, resolved.options.scale as number);

    return { ...result, content };
  } catch (error) {
    if (error instanceof ExportError) {
      throw error;
    }

    throw new ExportError('EXPORT_FAILED',
      `échec de l'export ${ format.id } : ${ (error as Error)?.message || error }`,
      undefined, error);
  }
}

/** A valid, empty standalone SVG (a model without any view). */
function emptySvg(margin: number, background: string): string {
  const side = Math.max(2 * margin, 1);
  const fill = background.replace(/[&<>"]/g, (char) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ char ]!);
  const rect = background === 'transparent'
    ? ''
    : `<rect x="0" y="0" width="${ side }" height="${ side }" fill="${ fill }"/>`;

  return '<?xml version="1.0" encoding="UTF-8"?>\n' +
    `<svg xmlns="http://www.w3.org/2000/svg" version="1.1" width="${ side }" height="${ side }" viewBox="0 0 ${ side } ${ side }"><defs/>${ rect }</svg>\n`;
}
