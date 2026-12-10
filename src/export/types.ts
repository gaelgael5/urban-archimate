/**
 * Types of the urban-* export standard, version 1 (docflow globals,
 * « STANDARD — Export des composants web urban-* »). Every public
 * type carries the `Export` prefix and is exported from the package
 * entry point.
 */

/** What the component can export. Does not depend on the document. */
export interface ExportCapabilities {

  /** Major version of the standard implemented. */
  standard: '1';

  /** Package name and version of the component. */
  component: { name: string, version: string };

  /** At least one format; presentation order, the first is the default. */
  formats: ExportFormat[];
}

export interface ExportFormat {

  /** Stable identifier from the common vocabulary (svg, png, …). */
  id: string;
  label: string;

  /** Media type of the produced content. */
  mediaType: string;

  /** File extension, without the dot. */
  extension: string;

  /** 'text': content is a string; 'binary': a Uint8Array. */
  output: 'text' | 'binary';

  /** Diagram genres (the first is the default). */
  genres: { id: string, label: string }[];

  /** Versions of the target syntax (the first is the default). */
  versions: { id: string, label: string }[];

  /** 'view': one export per view; 'document': the whole document. */
  scope: 'view' | 'document';

  /** Options of the format, described so a host can display them. */
  options: ExportOptionSpec[];
}

export interface ExportOptionSpec {
  id: string;
  label: string;
  type: 'boolean' | 'number' | 'string' | 'enum';
  default: boolean | number | string;

  /** For 'enum': allowed values. */
  values?: { id: string, label: string }[];

  /** For 'number': accepted bounds. */
  min?: number;
  max?: number;
}

export interface ExportRequest {
  format: string;

  /** Absent: the first genre of the format. */
  genre?: string;

  /** Absent: the first version of the format. */
  version?: string;

  /** 'view' scope: id of the view; absent = current view. */
  view?: string;

  /** Option values; an absent option takes its default. */
  options?: Record<string, boolean | number | string>;
}

export interface ExportWarning {
  code: string;
  message: string;
  itemId?: string;
}

export interface ExportResult {

  /** What was really produced (defaults resolved). */
  format: string;
  genre: string;
  version: string;
  mediaType: string;

  /** Proposed file name: slug of the model (and view), with extension. */
  filename: string;

  /** string when output = 'text', Uint8Array when output = 'binary'. */
  content: string | Uint8Array;

  /** 'view' scope: the exported view, and every view of the document. */
  view?: { id: string, label: string };
  views?: { id: string, label: string }[];

  /** Exported and skipped items, by category ('element', 'relation', …). */
  counts: { exported: Record<string, number>, skipped: Record<string, number> };

  /** Losses and approximations, readable; hosts rely on the codes. */
  warnings: ExportWarning[];
}

export type ExportErrorCode =
  | 'EXPORT_FORMAT_UNKNOWN'
  | 'EXPORT_GENRE_UNKNOWN'
  | 'EXPORT_VERSION_UNKNOWN'
  | 'EXPORT_OPTION_INVALID'
  | 'EXPORT_VIEW_UNKNOWN'
  | 'EXPORT_NO_DOCUMENT'
  | 'EXPORT_FAILED';
