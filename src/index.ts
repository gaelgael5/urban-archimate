/**
 * Public entry of urban-archimate.
 *
 * Importing this module registers the `<urban-archimate>` custom
 * element and exposes the editor facade and the contract types.
 */

export * from './contract/types.ts';

export { UrbanArchimateEditor } from './editor/UrbanArchimateEditor.ts';
export type { EditorOptions, FitOptions } from './editor/UrbanArchimateEditor.ts';

export { exportExchange } from './exchange/export.ts';

export * from './export/types.ts';
export { ExportError } from './export/errors.ts';
export { exportCapabilities } from './export/capabilities.ts';
export { loadHydratedModel } from './model/load.ts';
export { validateHydratedModel } from './model/validate.ts';
export { ModelValidationError } from './model/errors.ts';
export { CultureError } from './model/cultures.ts';
export type { CultureErrorCode } from './model/cultures.ts';
export { LegendError } from './model/legend.ts';
export type { LegendErrorCode } from './model/legend.ts';
export { NoteColorError } from './model/note-colors.ts';
export type { NoteColorErrorCode } from './model/note-colors.ts';

export {
  UrbanArchimateElement,
  register
} from './web-component/UrbanArchimateElement.ts';

import { register } from './web-component/UrbanArchimateElement.ts';

register();
