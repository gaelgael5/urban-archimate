/**
 * The legend of a model (ticket 2095cf26): items `{ id, libelle,
 * couleur }`, in their order, and the elements they mark. The marks
 * live in the model (`legende.elements`, by key; `generique.legende` on
 * a generic element), never in the data of the objects.
 *
 * A mark that names an item or an element the model no longer has is
 * ignored when drawn and dropped at save, without any error.
 */

import type { LegendItem, LegendPlace, ModelLegend, ObjectKey } from '../contract/types.ts';

/** Why a legend call was refused (`LegendError.code`). */
export type LegendErrorCode =
  'aucun-modele' |
  'lecture-seule' |
  'legende-invalide' |
  'couleur-invalide' |
  'item-en-double' |
  'item-inconnu' |
  'element-inconnu';

/**
 * A refused legend call. Test `error.name === 'LegendError'` or
 * `error.code`, never the message (French, for people).
 */
export class LegendError extends Error {

  readonly code: LegendErrorCode;

  constructor(code: LegendErrorCode, message: string) {
    super(message);

    this.name = 'LegendError';
    this.code = code;
  }
}

/** A color as the legend takes it: '#rrggbb'. */
export const LEGEND_COLOR_PATTERN = /^#[0-9A-Fa-f]{6}$/;

const compareKeys = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** A copy of the items. */
export function copyItems(items: readonly LegendItem[]): LegendItem[] {
  return items.map(({ id, libelle, couleur }) => ({ id, libelle, couleur }));
}

/**
 * Checks the items given by the host (`setLegend`) and returns a copy,
 * in their order. Refused: not an array, an item without id or label
 * (non-empty texts), an id given twice, a color that is not '#rrggbb'.
 */
export function checkLegendItems(items: unknown): LegendItem[] {
  if (!Array.isArray(items)) {
    throw new LegendError('legende-invalide',
      'setLegend : la légende doit être un tableau d\'items { id, libelle, couleur }');
  }

  const ids = new Set<string>();

  return items.map((item: unknown, index: number) => {
    const rank = `l'item n° ${ index + 1 }`;

    if (typeof item !== 'object' || item === null || Array.isArray(item)) {
      throw new LegendError('legende-invalide',
        `setLegend : ${ rank } n'est pas un objet { id, libelle, couleur }`);
    }

    const { id, libelle, couleur } = item as Record<string, unknown>;

    if (typeof id !== 'string' || !id.trim()) {
      throw new LegendError('legende-invalide',
        `setLegend : ${ rank } n'a pas d'id (un texte non vide)`);
    }

    if (ids.has(id)) {
      throw new LegendError('item-en-double',
        `setLegend : l'id « ${ id } » est donné à deux items`);
    }

    ids.add(id);

    if (typeof libelle !== 'string' || !libelle.trim()) {
      throw new LegendError('legende-invalide',
        `setLegend : l'item « ${ id } » n'a pas de libellé (un texte non vide)`);
    }

    if (typeof couleur !== 'string' || !LEGEND_COLOR_PATTERN.test(couleur)) {
      throw new LegendError('couleur-invalide',
        `setLegend : la couleur « ${ String(couleur) } » de l'item « ${ id } » ` +
        'n\'est pas une couleur #rrggbb');
    }

    return { id, libelle, couleur };
  });
}

/**
 * The marks as drawn and saved: the ids of known items only, once
 * each, in the order of the items.
 */
export function orderedMarks(
    ids: readonly string[] | undefined,
    items: readonly LegendItem[]
): string[] {
  const wanted = new Set(Array.isArray(ids) ? ids : []);

  return items.filter((item) => wanted.has(item.id)).map((item) => item.id);
}

/**
 * Checks the ids given by the host for the marks of an element
 * (`setElementLegend`): an array of ids of the legend, refused
 * otherwise. Returned once each, in the order of the items.
 */
export function checkMarkIds(ids: unknown, items: readonly LegendItem[]): string[] {
  if (!Array.isArray(ids) || ids.some((id) => typeof id !== 'string')) {
    throw new LegendError('legende-invalide',
      'setElementLegend : les items doivent être un tableau d\'ids (textes)');
  }

  const unknown = ids.filter((id) => !items.some((item) => item.id === id));

  if (unknown.length) {
    throw new LegendError('item-inconnu',
      `setElementLegend : ${ unknown.map((id) => `« ${ id } »`).join(', ') } ` +
      `${ unknown.length > 1 ? 'ne sont pas des items' : 'n\'est pas un item' } de la légende`);
  }

  return orderedMarks(ids as string[], items);
}

/**
 * The legend as saved: none without items (so a model without legend
 * saves as before); the marks of the retained elements only, by key
 * in a stable order, each with the ids of known items.
 */
export function savedLegend(
    legend: ModelLegend | undefined,
    retained: Set<ObjectKey>
): ModelLegend | undefined {

  if (!legend || !legend.items.length) {
    return undefined;
  }

  const saved: ModelLegend = { items: copyItems(legend.items) };

  const entries = Object.keys(legend.elements || {})
    .filter((cle) => retained.has(cle))
    .sort(compareKeys)
    .map((cle) => [ cle, orderedMarks(legend.elements![ cle ], legend.items) ] as const)
    .filter(([ , ids ]) => ids.length);

  if (entries.length) {
    saved.elements = Object.fromEntries(entries) as Record<ObjectKey, string[]>;
  }

  return saved;
}

/**
 * The legend once the items are replaced: the marks of an item taken
 * out go with it (an element left without mark is dropped).
 */
export function withItems(
    legend: ModelLegend | undefined,
    items: LegendItem[]
): ModelLegend | undefined {

  if (!items.length) {
    return undefined;
  }

  const next: ModelLegend = { items };
  const elements: Record<ObjectKey, string[]> = {};

  for (const [ cle, ids ] of Object.entries((legend && legend.elements) || {})) {
    const kept = orderedMarks(ids, items);

    if (kept.length) {
      elements[ cle ] = kept;
    }
  }

  if (Object.keys(elements).length) {
    next.elements = elements;
  }

  return next;
}

/** The legend once the marks of an element are replaced. */
export function withMarks(
    legend: ModelLegend,
    cle: ObjectKey,
    ids: string[]
): ModelLegend {

  const elements = { ...(legend.elements || {}) };

  if (ids.length) {
    elements[ cle ] = ids;
  } else {
    delete elements[ cle ];
  }

  const next: ModelLegend = { items: legend.items };

  if (Object.keys(elements).length) {
    next.elements = elements;
  }

  return next;
}

/** Whether two lists of items are the same (ids, labels, colors, order). */
export function sameItems(a: readonly LegendItem[], b: readonly LegendItem[]): boolean {
  return a.length === b.length && a.every((item, index) =>
    item.id === b[ index ].id &&
    item.libelle === b[ index ].libelle &&
    item.couleur === b[ index ].couleur);
}

/**
 * A copy of the place of a legend box, in its saved form: `x`, `y`,
 * then `masquee: true` when hidden (any other value: shown).
 */
export function legendPlace(place: LegendPlace): LegendPlace {
  return place.masquee === true
    ? { x: place.x, y: place.y, masquee: true }
    : { x: place.x, y: place.y };
}
