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
}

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

      return texte
        ? { texte, couleur: etiquette.couleur }
        : null;
    });
  }

  return fallbackName ? [ { texte: fallbackName } ] : [];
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
    rang: number
): { x: number, y: number } {

  const defaut = defaultGeometry(rang);
  const position = geometrie?.position ?? defaut.position;
  const milieu = midpointAt(waypoints, position);

  return {
    x: milieu.x + (geometrie?.dx ?? defaut.dx),
    y: milieu.y + (geometrie?.dy ?? defaut.dy)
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
  const avant = storedGeometry(viewConnection, rang);
  const position = avant?.position ?? defaultGeometry(rang).position;
  const milieu = midpointAt(connection.waypoints, position);

  // `|| 0` turns Math.round's -0 into 0, so saves compare equal
  const geometrie = {
    position,
    dx: Math.round(label.x + label.width / 2 - milieu.x) || 0,
    dy: Math.round(label.y + label.height / 2 - milieu.y) || 0
  };

  const defaut = defaultGeometry(rang);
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

/** Bounds of a label around its center, measured by the renderer. */
export function labelBounds(
    textRenderer: any,
    texte: string,
    centre: { x: number, y: number }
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

  return {
    x: Math.round(centre.x - dimensions.width / 2),
    y: Math.round(centre.y - dimensions.height / 2),
    width: Math.ceil(dimensions.width),
    height: Math.ceil(dimensions.height)
  };
}

/**
 * Creates the labels of one connection outside of any command (used
 * right after a view import, in both edit and read-only modes).
 */
export function createLabelsForConnection(
    viewer: any,
    connection: any,
    labels: (ResolvedLabel | null)[]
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
      rang);

    const label = elementFactory.createLabel({
      id,
      labelTarget: connection,
      businessObject: connection.businessObject,
      name: etiquette.texte,
      uaRang: rang,
      uaCouleur: etiquette.couleur,
      ...labelBounds(textRenderer, etiquette.texte, centre)
    });

    canvas.addShape(label, parent);
  });
}
