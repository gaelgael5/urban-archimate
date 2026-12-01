/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Connection labels.
 *
 * Without configuration, a connection whose relation has a name shows
 * that name at the middle of the line. A relation type schema can
 * instead carry `x-etiquettes`: an ordered list of labels, each with
 * a value (a `$.…` path into the host object, or a literal) and an
 * optional CSS color.
 *
 * The position of each label is stored on the moddle view connection
 * (`uaLabels`, by rank), loaded from the graphics file (`libelle` for
 * rank 0, `libelles` for the others) and written back at save time:
 * a label that was never moved and never positioned stores nothing.
 */

import type {
  CartographyObject,
  LabelGeometry,
  TypeSchema
} from '../contract/types.ts';

import { resolveRuleValue } from '../rules/paths.ts';

/** One resolved label, ready to draw. */
export interface ResolvedLabel {
  texte: string;
  couleur?: string;
  fond?: string;
}

/**
 * Fixed inset of the background rectangle around the text (the
 * renderer shifts the text by the same amount, so the rectangle is
 * the label bounds). Not configurable: the ticket leaves the inset
 * to the component.
 */
export const RETRAIT_FOND = { x: 4, y: 2 };

/**
 * Resolves the labels of a relation: the `x-etiquettes` of its type
 * schema, or the relation name alone. Entries resolving empty are
 * dropped (their rank is kept, so positions stay stable).
 */
export function resolveLabels(
    objet: CartographyObject | undefined,
    schema: TypeSchema | undefined,
    fallbackName: string | undefined
): (ResolvedLabel | null)[] {

  const configured = schema && schema[ 'x-etiquettes' ];

  if (configured && Array.isArray(configured) && configured.length) {
    return configured.map((etiquette) => {
      const raw = objet !== undefined
        ? resolveRuleValue(objet, etiquette.valeur)
        : undefined;

      const texte = raw === undefined || raw === null ? '' : String(raw);

      // an unreadable `fond` (empty, not a string) counts as absent
      const fond = typeof etiquette.fond === 'string' &&
        etiquette.fond.trim() ? etiquette.fond : undefined;

      return texte
        ? { texte, couleur: etiquette.couleur, fond }
        : null;
    });
  }

  return fallbackName ? [ { texte: fallbackName } ] : [];
}

/**
 * Sanitized margins (pixels ≥ 0) of every configured label of the
 * type, empty entries included: the default place of a label counts
 * the margins of all the entries before it, drawn or not. An
 * unreadable value (negative, not a number) counts as 0.
 */
export function labelMarges(
    schema: TypeSchema | undefined
): { haute: number, basse: number }[] {

  const configured = schema && schema[ 'x-etiquettes' ];

  if (!configured || !Array.isArray(configured)) {
    return [];
  }

  const lire = (valeur: unknown): number => {
    const nombre = Number(valeur);
    return Number.isFinite(nombre) && nombre > 0 ? Math.floor(nombre) : 0;
  };

  return configured.map((etiquette) => ({
    haute: lire(etiquette.marge_haute),
    basse: lire(etiquette.marge_basse)
  }));
}

/**
 * Default geometry of every rank, margins folded into the stack:
 * the first label sits above the line (its `marge_basse` pushes it
 * further up, its `marge_haute` has no effect); the others stack
 * below, each pushed down by its own `marge_haute` and the
 * `marge_basse` of the label above it. Without margins this is
 * exactly `defaultGeometry(rang)`.
 */
export function defaultGeometries(
    marges: { haute: number, basse: number }[],
    nombre: number
): Required<LabelGeometry>[] {

  const result: Required<LabelGeometry>[] = [];
  let dy = 0;

  for (let rang = 0; rang < nombre; rang++) {
    const marge = marges[ rang ] || { haute: 0, basse: 0 };

    if (rang === 0) {
      dy = -10 - marge.basse;
    } else if (rang === 1) {
      dy = 6 + marge.haute;
    } else {
      const precedente = marges[ rang - 1 ] || { haute: 0, basse: 0 };
      dy = dy + 16 + precedente.basse + marge.haute;
    }

    result.push({ position: 0.5, dx: 0, dy });
  }

  return result;
}

/** The point at ratio `t` (0..1) of the length of a polyline. */
export function midpointAt(
    waypoints: { x: number, y: number }[],
    t = 0.5
): { x: number, y: number } {

  if (!waypoints || waypoints.length < 2) {
    return waypoints && waypoints[ 0 ] || { x: 0, y: 0 };
  }

  const longueurs: number[] = [];
  let total = 0;

  for (let i = 1; i < waypoints.length; i++) {
    const longueur = Math.hypot(
      waypoints[ i ].x - waypoints[ i - 1 ].x,
      waypoints[ i ].y - waypoints[ i - 1 ].y);
    longueurs.push(longueur);
    total += longueur;
  }

  let restant = Math.min(Math.max(t, 0), 1) * total;

  for (let i = 0; i < longueurs.length; i++) {
    if (restant <= longueurs[ i ] || i === longueurs.length - 1) {
      const ratio = longueurs[ i ] ? restant / longueurs[ i ] : 0;

      return {
        x: waypoints[ i ].x + (waypoints[ i + 1 ].x - waypoints[ i ].x) * ratio,
        y: waypoints[ i ].y + (waypoints[ i + 1 ].y - waypoints[ i ].y) * ratio
      };
    }

    restant -= longueurs[ i ];
  }

  return waypoints[ waypoints.length - 1 ];
}

/** Default offset of a label: above the line, then stacked below. */
export function defaultGeometry(rang: number): Required<LabelGeometry> {
  return { position: 0.5, dx: 0, dy: -10 + rang * 16 };
}

/** The stored geometry of one label of a moddle view connection. */
export function storedGeometry(
    viewConnection: any,
    rang: number
): LabelGeometry | undefined {
  return viewConnection && viewConnection.uaLabels &&
    viewConnection.uaLabels[ String(rang) ];
}

/** Center of a label from its stored (or default) geometry. */
export function labelCenter(
    waypoints: { x: number, y: number }[],
    geometrie: LabelGeometry | undefined,
    rang: number,
    defaut?: Required<LabelGeometry>
): { x: number, y: number } {

  const reference = defaut || defaultGeometry(rang);
  const position = geometrie?.position ?? reference.position;
  const milieu = midpointAt(waypoints, position);

  return {
    x: milieu.x + (geometrie?.dx ?? reference.dx),
    y: milieu.y + (geometrie?.dy ?? reference.dy)
  };
}

/**
 * Writes the live position of a label back onto the moddle view
 * connection (`uaLabels[rang]`), relative to the stored `position`
 * along the line — the graphics file is derived from there.
 */
export function writeLabelGeometry(connection: any, label: any): void {
  const viewConnection = connection.businessObject;

  if (!viewConnection || label.uaRang === undefined) {
    return;
  }

  const rang: number = label.uaRang;

  // the default place of this label, margins included (stamped on
  // the label at creation); without it, the margin-less default
  const defaut: Required<LabelGeometry> =
    label.uaDefaut || defaultGeometry(rang);

  const avant = storedGeometry(viewConnection, rang);
  const position = avant?.position ?? defaut.position;
  const milieu = midpointAt(connection.waypoints, position);

  // `|| 0` turns Math.round's -0 into 0, so saves compare equal
  const geometrie = {
    position,
    dx: Math.round(label.x + label.width / 2 - milieu.x) || 0,
    dy: Math.round(label.y + label.height / 2 - milieu.y) || 0
  };
  const uaLabels = viewConnection.uaLabels || (viewConnection.uaLabels = {});

  // the label center rounds to the pixel: within one pixel of its
  // default place counts as never moved
  if (geometrie.position === defaut.position &&
      Math.abs(geometrie.dx - defaut.dx) <= 1 &&
      Math.abs(geometrie.dy - defaut.dy) <= 1) {
    // back at its default place: store nothing again
    delete uaLabels[ String(rang) ];

    if (!Object.keys(uaLabels).length) {
      delete viewConnection.uaLabels;
    }
  } else {
    uaLabels[ String(rang) ] = geometrie;
  }
}

/**
 * Bounds of a label around its center, measured by the renderer.
 * With a background (`fond`) the bounds grow by the fixed inset on
 * every side, so the rectangle IS the label: clicking or dragging it
 * hits the label, and the center stays the center of the text.
 */
export function labelBounds(
    textRenderer: any,
    texte: string,
    centre: { x: number, y: number },
    avecFond = false
): { x: number, y: number, width: number, height: number } {

  let dimensions = { width: 90, height: 20 };

  if (textRenderer && textRenderer.getExternalLabelBounds) {
    try {
      dimensions = textRenderer.getExternalLabelBounds(
        { x: 0, y: 0, width: 90, height: 30 }, texte);
    } catch {
      // keep the fallback dimensions
    }
  }

  const width = Math.ceil(dimensions.width) +
    (avecFond ? RETRAIT_FOND.x * 2 : 0);
  const height = Math.ceil(dimensions.height) +
    (avecFond ? RETRAIT_FOND.y * 2 : 0);

  return {
    x: Math.round(centre.x - width / 2),
    y: Math.round(centre.y - height / 2),
    width,
    height
  };
}

/**
 * Creates the labels of one connection outside of any command (used
 * right after a view import, in both edit and read-only modes).
 */
export function createLabelsForConnection(
    viewer: any,
    connection: any,
    labels: (ResolvedLabel | null)[],
    marges: { haute: number, basse: number }[] = []
): void {

  if (!labels.some(Boolean)) {
    return;
  }

  const canvas = viewer.get('canvas');
  const elementFactory = viewer.get('elementFactory');
  const registry = viewer.get('elementRegistry');
  const textRenderer = viewer.get('textRenderer', false);

  const parent = canvas.findRoot
    ? (canvas.findRoot(connection) || connection.parent)
    : connection.parent;

  const defauts = defaultGeometries(marges, labels.length);

  labels.forEach((etiquette, rang) => {
    if (!etiquette) {
      return;
    }

    const id = `${ connection.id }_label_${ rang }`;

    if (registry.get(id)) {
      return; // already there (view re-rendered without a clear)
    }

    const centre = labelCenter(
      connection.waypoints,
      storedGeometry(connection.businessObject, rang),
      rang,
      defauts[ rang ]);

    const label = elementFactory.createLabel({
      id,
      labelTarget: connection,
      businessObject: connection.businessObject,
      name: etiquette.texte,
      uaRang: rang,
      uaCouleur: etiquette.couleur,
      uaFond: etiquette.fond,
      uaDefaut: defauts[ rang ],
      ...labelBounds(textRenderer, etiquette.texte, centre, !!etiquette.fond)
    });

    canvas.addShape(label, parent);
  });
}
