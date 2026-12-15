/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Search and selection of the objects placed in the views of the live
 * model (search(texte), select(cle) of the facade and the element),
 * and what the `search` delegate receives and returns.
 *
 * Read-only: nothing here changes the model or the drawing.
 */

import type {
  CartographyObject,
  ModelView,
  ObjectKey,
  ObjectMatch,
  SearchCandidate
} from '../contract/types.ts';

/** An object placed in at least one view of the live model. */
export interface PlacedObject extends ObjectMatch {

  /** Ids of the views that place it, in model order. */
  vueIds: string[];

  /**
   * Its original name, when the label is its name in the displayed
   * culture: the search finds the object by either.
   */
  original?: string;
}

/** What the search may match an object on: its label, and its original name. */
interface Searchable extends ObjectMatch {
  original?: string;
}

/**
 * Every object (element or relationship) placed in the views of the
 * live model, by key, in model order (first view first, then the
 * order of the nodes and connections). Notes and group frames carry
 * no key and are left out.
 */
export function placedObjects(
    vues: ModelView[],
    viewsByVueId: Map<string, any>,
    translated: (cle: ObjectKey) => string | undefined = () => undefined
): Map<ObjectKey, PlacedObject> {

  const objects = new Map<ObjectKey, PlacedObject>();

  const record = (cle: ObjectKey | undefined, name: unknown, vueId: string) => {
    if (!cle) {
      return;
    }

    let object = objects.get(cle);

    if (!object) {
      const original = typeof name === 'string' ? name.trim() : '';

      // the label is the name as drawn: in the displayed culture when
      // the object has one there, without the « non traduit » mark
      const traduit = translated(cle)?.trim();

      object = { cle, libelle: traduit || original || cle, vueIds: [] };

      if (traduit && original && traduit !== original) {
        object.original = original;
      }

      objects.set(cle, object);
    }

    if (!object.vueIds.includes(vueId)) {
      object.vueIds.push(vueId);
    }
  };

  const walk = (viewElements: any[], vueId: string) => {
    for (const bo of viewElements || []) {
      if (bo.hostConnexionId !== undefined) {
        record(bo.hostKey, bo.relationshipRef && bo.relationshipRef.name, vueId);
        continue;
      }

      record(bo.hostKey, bo.elementRef && bo.elementRef.name, vueId);
      walk(bo.nodes, vueId);
    }
  };

  for (const vue of vues) {
    const view = viewsByVueId.get(vue.id);

    if (view) {
      walk(view.viewElements, vue.id);
    }
  }

  return objects;
}

/**
 * Comparable form of a text: no accents, lower case, single spaces,
 * no leading or trailing space.
 */
export function searchForm(texte: string): string {
  return texte
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLocaleLowerCase('fr')
    .replace(/\s+/g, ' ')
    .trim();
}

const collator = new Intl.Collator('fr', { sensitivity: 'base', numeric: true });

/** Rank of an object for a text: starts with it, contains it, or not. */
const STARTS = 0;
const CONTAINS = 1;
const MISSING = 2;

/**
 * Every object with its rank for the text, sorted: labels that start
 * with the text first, then those that contain it, then the others;
 * each group in alphabetical order of the label, then of the key. An
 * empty text starts every label.
 */
function ranked<T extends Searchable>(
    objects: Iterable<T>,
    texte: string
): { object: T, rank: number }[] {

  const wanted = searchForm(texte);

  const rankIn = (label: string) => {
    const position = searchForm(label).indexOf(wanted);

    return position === 0 ? STARTS : position > 0 ? CONTAINS : MISSING;
  };

  const entries: { object: T, rank: number }[] = [];

  for (const object of objects) {
    // the label as drawn, or the original name (a culture is displayed)
    entries.push({
      object,
      rank: Math.min(
        rankIn(object.libelle),
        object.original !== undefined ? rankIn(object.original) : MISSING)
    });
  }

  entries.sort((a, b) =>
    a.rank - b.rank ||
    collator.compare(a.object.libelle, b.object.libelle) ||
    (a.object.cle < b.object.cle ? -1 : a.object.cle > b.object.cle ? 1 : 0));

  return entries;
}

/**
 * The objects whose label contains the text, ignoring case and accents.
 * Labels that start with the text come first, then the others; each
 * group in alphabetical order of the label, then of the key. An empty
 * text matches every object.
 */
export function searchObjects(
    objects: Iterable<Searchable>,
    texte: string
): ObjectMatch[] {

  return ranked(objects, texte)
    .filter(({ rank }) => rank !== MISSING)
    .map(({ object: { cle, libelle } }) => ({ cle, libelle }));
}

/**
 * The candidates handed to the `search` delegate: every object, with
 * the verdict of `searchObjects` (`trouve`) — found ones first, in the
 * order `searchObjects` gives, then the others in alphabetical order.
 */
export function searchCandidates(
    objects: Iterable<Searchable & { objet: CartographyObject }>,
    texte: string
): SearchCandidate[] {

  return ranked(objects, texte).map(({ object: { cle, libelle, objet }, rank }) => ({
    cle,
    libelle,
    trouve: rank !== MISSING,
    objet
  }));
}

/**
 * The result of a search from the keys the `search` delegate
 * returned: in their order, with the labels of the placed objects.
 * Keys of no placed object are ignored, a repeated key counts once.
 * Anything but an array of strings is refused: the component does not
 * guess what the delegate meant.
 */
export function delegatedMatches(
    cles: unknown,
    placed: Map<ObjectKey, ObjectMatch>
): ObjectMatch[] {

  if (!Array.isArray(cles) || cles.some((cle) => typeof cle !== 'string')) {
    throw new TypeError(
      'search : le délégué search doit rendre un tableau de clés (chaînes)');
  }

  const matches: ObjectMatch[] = [];
  const seen = new Set<ObjectKey>();

  for (const cle of cles as ObjectKey[]) {
    const object = placed.get(cle);

    if (object && !seen.has(cle)) {
      seen.add(cle);
      matches.push({ cle, libelle: object.libelle });
    }
  }

  return matches;
}
