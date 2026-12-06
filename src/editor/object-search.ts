/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Search and selection of the objects placed in the views of the live
 * model (search(texte), select(cle) of the facade and the element).
 *
 * Read-only: nothing here changes the model or the drawing.
 */

import type { ModelView, ObjectKey, ObjectMatch } from '../contract/types.ts';

/** An object placed in at least one view of the live model. */
export interface PlacedObject extends ObjectMatch {

  /** Ids of the views that place it, in model order. */
  vueIds: string[];
}

/**
 * Every object (element or relationship) placed in the views of the
 * live model, by key, in model order (first view first, then the
 * order of the nodes and connections). Notes and group frames carry
 * no key and are left out.
 */
export function placedObjects(
    vues: ModelView[],
    viewsByVueId: Map<string, any>
): Map<ObjectKey, PlacedObject> {

  const objects = new Map<ObjectKey, PlacedObject>();

  const record = (cle: ObjectKey | undefined, name: unknown, vueId: string) => {
    if (!cle) {
      return;
    }

    let object = objects.get(cle);

    if (!object) {
      const libelle = typeof name === 'string' ? name.trim() : '';

      object = { cle, libelle: libelle || cle, vueIds: [] };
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

/**
 * The objects whose label contains the text, ignoring case and accents.
 * Labels that start with the text come first, then the others; each
 * group in alphabetical order of the label, then of the key. An empty
 * text matches every object.
 */
export function searchObjects(
    objects: Iterable<ObjectMatch>,
    texte: string
): ObjectMatch[] {

  const wanted = searchForm(texte);

  const matches: { match: ObjectMatch, rank: number }[] = [];

  for (const { cle, libelle } of objects) {
    const position = searchForm(libelle).indexOf(wanted);

    if (position !== -1) {
      matches.push({ match: { cle, libelle }, rank: position === 0 ? 0 : 1 });
    }
  }

  matches.sort((a, b) =>
    a.rank - b.rank ||
    collator.compare(a.match.libelle, b.match.libelle) ||
    (a.match.cle < b.match.cle ? -1 : a.match.cle > b.match.cle ? 1 : 0));

  return matches.map(({ match }) => match);
}
