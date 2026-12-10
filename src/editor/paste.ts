/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Paste: what the `paste` delegate must answer, what its answer adds
 * to the hydrated model, and the message that reports a paste.
 *
 * Placing itself (one command, one undo) lives in the editor: it
 * reuses the placement of the drop delegate.
 */

import type {
  HydratedModel,
  PasteReport,
  PasteResult
} from '../contract/types.ts';

const isString = (value: unknown): value is string => typeof value === 'string';

/**
 * Checks the answer of the `paste` delegate; a wrong shape throws a
 * TypeError naming what is wrong (nothing is placed).
 */
export function checkPasteResult(result: unknown): PasteResult {
  const answer = result as any;

  if (!answer || typeof answer !== 'object' || !Array.isArray(answer.objects)) {
    throw new TypeError(
      'paste : le délégué paste doit rendre un objet { objects, refused? }');
  }

  answer.objects.forEach((ref: any, index: number) => {
    if (!ref || !isString(ref.chemin) || !ref.chemin || !ref.data ||
        !isString(ref.data.cle) || !isString(ref.data.type)) {
      throw new TypeError(
        `paste : l'objet n° ${ index + 1 } rendu par le délégué paste ` +
        'doit porter un chemin et des données avec une clé et un type');
    }
  });

  if (answer.refused !== undefined) {
    if (!Array.isArray(answer.refused)) {
      throw new TypeError('paste : refused doit être un tableau');
    }

    answer.refused.forEach((refusal: any, index: number) => {
      if (!refusal || !isString(refusal.key) || !isString(refusal.reason)) {
        throw new TypeError(
          `paste : le refus n° ${ index + 1 } doit porter une clé (key) ` +
          'et une raison (reason)');
      }
    });
  }

  if (answer.schemas !== undefined && !Array.isArray(answer.schemas)) {
    throw new TypeError('paste : schemas doit être un tableau');
  }

  if (answer.rules !== undefined && (typeof answer.rules !== 'object' ||
      (answer.rules.elements !== undefined && !Array.isArray(answer.rules.elements)) ||
      (answer.rules.relationships !== undefined &&
        !Array.isArray(answer.rules.relationships)))) {
    throw new TypeError(
      'paste : rules doit être un objet { elements?, relationships? } de tableaux');
  }

  return answer as PasteResult;
}

/**
 * Adds to the hydrated model the type schemas and rule blocks it does
 * not know yet (same merge as the drop delegate).
 */
export function absorbPasteTypes(hydrated: HydratedModel, result: PasteResult): void {
  for (const schema of result.schemas || []) {
    const types = hydrated.types || (hydrated.types = []);

    if (schema && schema.chemin && !types.some((type) => type.chemin === schema.chemin)) {
      types.push(schema);
    }
  }

  const rules = hydrated.regles.data;

  for (const [ kind, blocs ] of [
    [ 'elements', result.rules?.elements ],
    [ 'relationships', result.rules?.relationships ]
  ] as const) {
    for (const bloc of blocs || []) {
      const known = rules[ kind ] || (rules[ kind ] = []);

      if (bloc && bloc.type && !known.some((autre) => autre.type === bloc.type)) {
        known.push(bloc);
      }
    }
  }
}

const plural = (count: number, one: string, many: string) =>
  `${ count } ${ count > 1 ? many : one }`;

/** The lines of the message that reports a paste. */
export function reportLines(report: PasteReport): string[] {
  const lines: string[] = [];

  const parts: string[] = [];

  if (report.placed.length) {
    parts.push(plural(report.placed.length, 'objet', 'objets'));
  }

  if (report.notes) {
    parts.push(plural(report.notes, 'note', 'notes'));
  }

  if (report.frames) {
    parts.push(plural(report.frames, 'cadre', 'cadres'));
  }

  if (report.generics) {
    parts.push(plural(report.generics, 'élément de maquette', 'éléments de maquette'));
  }

  lines.push(parts.length ? `Collé : ${ parts.join(', ') }` : 'Rien n\'a été collé');

  if (report.alreadyInView.length) {
    lines.push(
      `${ plural(report.alreadyInView.length, 'objet', 'objets') } déjà dans la vue`);
  }

  for (const issue of report.refused) {
    lines.push(`« ${ issue.label } » refusé : ${ issue.reason }`);
  }

  for (const issue of report.skipped) {
    lines.push(`« ${ issue.label } » laissé de côté : ${ issue.reason }`);
  }

  return lines;
}
