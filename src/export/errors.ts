import type { ExportErrorCode } from './types.ts';

/**
 * Rejection of an export (standard urban-* §1.3). Hosts test
 * `error.name === 'ExportError'` or `error.code`, never the message
 * and never `instanceof` (the class may come from another package).
 */
export class ExportError extends Error {

  override readonly name = 'ExportError' as const;

  readonly code: ExportErrorCode;

  /** What was asked and, for unknown values, what was accepted. */
  readonly detail?: { requested?: string, accepted?: string[] };

  constructor(
      code: ExportErrorCode,
      message: string,
      detail?: { requested?: string, accepted?: string[] },
      cause?: unknown
  ) {
    super(message, cause === undefined ? undefined : { cause });
    this.code = code;

    if (detail) {
      this.detail = detail;
    }
  }
}
