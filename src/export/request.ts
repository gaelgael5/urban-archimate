/**
 * Resolution of an export request against the capabilities: unknown
 * values are REFUSED with the matching code, never replaced by the
 * default (a host asking for Mermaid 9 must learn it).
 */

import { ExportError } from './errors.ts';

import type {
  ExportCapabilities,
  ExportFormat,
  ExportRequest
} from './types.ts';

export interface ResolvedRequest {
  format: ExportFormat;
  genre: string;
  version: string;
  view?: string;
  options: Record<string, boolean | number | string>;
}

/** A CSS color or 'transparent' (unchecked outside a browser). */
function isColor(value: string): boolean {
  if (value === 'transparent') {
    return true;
  }

  const css = (globalThis as { CSS?: { supports?(p: string, v: string): boolean } }).CSS;

  return css && css.supports ? css.supports('color', value) : value.trim() !== '';
}

export function resolveRequest(
    capabilities: ExportCapabilities,
    request: ExportRequest
): ResolvedRequest {

  const formats = capabilities.formats.map((format) => format.id);

  if (!request || typeof request !== 'object' || typeof request.format !== 'string') {
    throw new ExportError('EXPORT_FORMAT_UNKNOWN',
      'la requête doit nommer un format', { accepted: formats });
  }

  const format = capabilities.formats.find((candidate) => candidate.id === request.format);

  if (!format) {
    throw new ExportError('EXPORT_FORMAT_UNKNOWN',
      `format inconnu : ${ request.format }`,
      { requested: request.format, accepted: formats });
  }

  const genres = format.genres.map((genre) => genre.id);
  const genre = request.genre ?? genres[ 0 ];

  if (!genres.includes(genre)) {
    throw new ExportError('EXPORT_GENRE_UNKNOWN',
      `genre inconnu pour ${ format.id } : ${ genre }`,
      { requested: genre, accepted: genres });
  }

  const versions = format.versions.map((version) => version.id);
  const version = request.version ?? versions[ 0 ];

  if (!versions.includes(version)) {
    throw new ExportError('EXPORT_VERSION_UNKNOWN',
      `version inconnue pour ${ format.id } : ${ version }`,
      { requested: version, accepted: versions });
  }

  const options: Record<string, boolean | number | string> = {};

  for (const spec of format.options) {
    options[ spec.id ] = spec.default;
  }

  const accepted = format.options.map((spec) => spec.id);

  for (const [ id, value ] of Object.entries(request.options || {})) {
    const spec = format.options.find((candidate) => candidate.id === id);

    const invalid = (why: string) => new ExportError('EXPORT_OPTION_INVALID',
      `option ${ id } : ${ why }`, { requested: id, accepted });

    if (!spec) {
      throw invalid('inconnue pour ce format');
    }

    if (spec.type === 'number') {
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        throw invalid('un nombre est attendu');
      }

      if ((spec.min !== undefined && value < spec.min) ||
          (spec.max !== undefined && value > spec.max)) {
        throw invalid(`hors bornes (${ spec.min } à ${ spec.max })`);
      }
    } else if (spec.type === 'boolean') {
      if (typeof value !== 'boolean') {
        throw invalid('un booléen est attendu');
      }
    } else if (spec.type === 'enum') {
      if (!(spec.values || []).some((candidate) => candidate.id === value)) {
        throw invalid('valeur hors de la liste');
      }
    } else if (typeof value !== 'string') {
      throw invalid('un texte est attendu');
    }

    if (id === 'background' && !isColor(String(value))) {
      throw invalid('couleur CSS ou « transparent » attendue');
    }

    options[ id ] = value;
  }

  const resolved: ResolvedRequest = { format, genre, version, options };

  if (format.scope === 'view' && request.view !== undefined) {
    resolved.view = request.view;
  }

  return resolved;
}

/** Slug for file names: [a-z0-9-] only. */
export function slug(text: string | undefined): string {
  return (text || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
