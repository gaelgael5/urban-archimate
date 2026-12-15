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

/** Default place of a label (center offset from the midpoint). */
export interface PositionDefaut {
  position: number;
  dx: number;
  dy: number;
}

/** One resolved label, ready to draw. */
export interface ResolvedLabel {
  texte: string;
  couleur?: string;
  fond?: string;
  largeur?: number;

  /**
   * The label shows the name of the object (`$.nom`, or the default
   * label): the displayed culture applies to it.
   */
  nom?: boolean;

  /** For a name label: the original text, before any culture. */
  origine?: string;

  /** A name label drawn in its original text while a culture is displayed. */
  nonTraduit?: boolean;
}

/**
 * The text drawn for a name, from its original text: the label of the
 * displayed culture, or the original (then `nonTraduit`).
 */
export type NameDisplay = (original: string) => { texte: string, nonTraduit: boolean };

/** The path of the object name in `x-etiquettes` (cultures apply to it). */
export const NAME_PATH = '$.nom';

/** Automatic wrap width of a label without any width setting. */
export const LARGEUR_DEFAUT = 90;

/** Bounds of a configurable label width (pixels). */
export const LARGEUR_MIN = 40;
export const LARGEUR_MAX = 600;

/**
 * A usable label width: clamped into 40..600 without error; an
 * unreadable value (not a number, ≤ 0) counts as absent.
 */
export function clampLargeur(valeur: unknown): number | undefined {
  const nombre = Number(valeur);

  if (!Number.isFinite(nombre) || nombre <= 0) {
    return undefined;
  }

  return Math.min(Math.max(Math.round(nombre), LARGEUR_MIN), LARGEUR_MAX);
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
 *
 * With `display` (a culture is displayed), the labels that show the
 * object name — the entries whose value is exactly `$.nom`, or the
 * default label without `x-etiquettes` — take the text it gives; the
 * others never change.
 */
export function resolveLabels(
    objet: CartographyObject | undefined,
    schema: TypeSchema | undefined,
    fallbackName: string | undefined,
    display?: NameDisplay
): (ResolvedLabel | null)[] {

  const configured = schema && schema[ 'x-etiquettes' ];

  const named = (origine: string): Pick<ResolvedLabel, 'texte' | 'nom' | 'origine' | 'nonTraduit'> => {
    const shown = display ? display(origine) : { texte: origine, nonTraduit: false };

    return { texte: shown.texte, nom: true, origine, nonTraduit: shown.nonTraduit };
  };

  if (configured && Array.isArray(configured) && configured.length) {
    return configured.map((etiquette) => {
      const raw = objet !== undefined
        ? resolveRuleValue(objet, etiquette.valeur)
        : undefined;

      const original = raw === undefined || raw === null ? '' : String(raw);

      const texte = typeof etiquette.valeur === 'string' &&
        etiquette.valeur.trim() === NAME_PATH
        ? named(original)
        : { texte: original };

      // an unreadable `fond` (empty, not a string) counts as absent
      const fond = typeof etiquette.fond === 'string' &&
        etiquette.fond.trim() ? etiquette.fond : undefined;

      return texte.texte
        ? {
          ...texte,
          couleur: etiquette.couleur,
          fond,
          largeur: clampLargeur(etiquette.largeur)
        }
        : null;
    });
  }

  const defaut = named(fallbackName || '');

  return defaut.texte ? [ defaut ] : [];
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
 * Base gap between the line and the nearest label edge on each side
 * (the line stroke has a thickness; edge to edge, labels would sit
 * on it). Margins add to it.
 */
export const ECART_BASE = 3;

/**
 * Default geometry of every rank, computed from the REAL height of
 * each label (lines and background included), so labels never
 * overlap each other or the line:
 *
 * - the first label sits above the line, placed by its bottom edge:
 *   `marge_basse` is the extra gap between that edge and the line
 *   (`marge_haute` has nothing above it, no effect);
 * - the others stack below the line, edge to edge: the gap between
 *   two neighbours is the `marge_basse` of the one above plus the
 *   `marge_haute` of the one below;
 * - an empty slot (label not drawn) contributes its margins but no
 *   height, so stored positions stay attached to the right rank.
 */
export function defaultGeometries(
    marges: { haute: number, basse: number }[],
    hauteurs: number[]
): PositionDefaut[] {

  const result: PositionDefaut[] = [];

  // distance already used below the line (down to the last edge)
  let dessous = ECART_BASE;

  for (let rang = 0; rang < hauteurs.length; rang++) {
    const marge = marges[ rang ] || { haute: 0, basse: 0 };
    const hauteur = hauteurs[ rang ] || 0;

    if (rang === 0) {
      // above the line, placed by the bottom edge
      const dy = -(ECART_BASE + marge.basse + hauteur / 2);
      result.push({ position: 0.5, dx: 0, dy: Math.round(dy) || 0 });
    } else {
      const bordHaut = dessous + marge.haute;
      result.push({
        position: 0.5,
        dx: 0,
        dy: Math.round(bordHaut + hauteur / 2) || 0
      });
      dessous = bordHaut + hauteur + marge.basse;
    }
  }

  return result;
}

/**
 * Measured size of a label's text (background inset included). With
 * `largeur`, the text wraps at that width and the label IS that
 * wide; without it, the label hugs the text wrapped at 90 px.
 */
export function measureLabel(
    textRenderer: any,
    texte: string,
    avecFond = false,
    largeur?: number
): { width: number, height: number } {

  const insetX = avecFond ? RETRAIT_FOND.x * 2 : 0;
  const insetY = avecFond ? RETRAIT_FOND.y * 2 : 0;

  if (largeur !== undefined &&
      textRenderer && textRenderer.getExternalLabelDimensionsAt) {
    try {
      const dimensions = textRenderer.getExternalLabelDimensionsAt(
        Math.max(largeur - insetX, 10), texte);

      return { width: largeur, height: dimensions.height + insetY };
    } catch {
      // fall back to the automatic measure below
    }
  }

  let dimensions = { width: LARGEUR_DEFAUT, height: 20 };

  if (textRenderer && textRenderer.getExternalLabelBounds) {
    try {
      dimensions = textRenderer.getExternalLabelBounds(
        { x: 0, y: 0, width: LARGEUR_DEFAUT, height: 30 }, texte);
    } catch {
      // keep the fallback dimensions
    }
  }

  return {
    width: Math.ceil(dimensions.width) + insetX,
    height: Math.ceil(dimensions.height) + insetY
  };
}

/** Places a measured label around its center. */
export function boundsAt(
    mesure: { width: number, height: number },
    centre: { x: number, y: number }
): { x: number, y: number, width: number, height: number } {
  return {
    x: Math.round(centre.x - mesure.width / 2),
    y: Math.round(centre.y - mesure.height / 2),
    width: mesure.width,
    height: mesure.height
  };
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
export function defaultGeometry(rang: number): PositionDefaut {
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
    defaut?: PositionDefaut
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
  const defaut: PositionDefaut =
    label.uaDefaut || defaultGeometry(rang);

  const avant = storedGeometry(viewConnection, rang);
  const position = avant?.position ?? defaut.position;
  const milieu = midpointAt(connection.waypoints, position);

  // `|| 0` turns Math.round's -0 into 0, so saves compare equal
  const dx = Math.round(label.x + label.width / 2 - milieu.x) || 0;
  const dy = Math.round(label.y + label.height / 2 - milieu.y) || 0;
  const largeur = Math.round(label.width);

  // the label bounds and the line round to the pixel: within one pixel
  // of what is stored (of the default, where nothing is), the label
  // was neither moved nor resized, and what is stored stays exactly
  // as loaded (the editor reads every label of a line that changed)
  const avantDx = avant?.dx ?? defaut.dx;
  const avantDy = avant?.dy ?? defaut.dy;
  const avantLargeur = avant?.largeur ?? label.uaLargeurDefaut;

  if (Math.abs(dx - avantDx) <= 1 && Math.abs(dy - avantDy) <= 1 &&
      (avantLargeur === undefined || Math.abs(largeur - avantLargeur) <= 1)) {
    return;
  }

  // the label center and width round to the pixel: within one pixel
  // of the default counts as never changed
  const positionAuDefaut = position === defaut.position &&
    Math.abs(dx - defaut.dx) <= 1 &&
    Math.abs(dy - defaut.dy) <= 1;

  const largeurAuDefaut = label.uaLargeurDefaut === undefined ||
    Math.abs(largeur - label.uaLargeurDefaut) <= 1;

  const uaLabels = viewConnection.uaLabels || (viewConnection.uaLabels = {});

  if (positionAuDefaut && largeurAuDefaut) {
    // back at its default place and width: store nothing again
    delete uaLabels[ String(rang) ];

    if (!Object.keys(uaLabels).length) {
      delete viewConnection.uaLabels;
    }

    return;
  }

  // only the parts that left their default are stored
  const geometrie: LabelGeometry = {};

  if (!positionAuDefaut) {
    geometrie.position = position;
    geometrie.dx = dx;
    geometrie.dy = dy;
  }

  if (!largeurAuDefaut) {
    geometrie.largeur = largeur;
  }

  uaLabels[ String(rang) ] = geometrie;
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
  return boundsAt(measureLabel(textRenderer, texte, avecFond), centre);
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

  // the width set with the mouse (stored) wins over the type's;
  // the default stack needs every REAL height (empty slots count 0)
  const largeurs = labels.map((etiquette, rang) => etiquette
    ? clampLargeur(
      storedGeometry(connection.businessObject, rang)?.largeur) ??
      etiquette.largeur
    : undefined);
  const mesures = labels.map((etiquette, rang) => etiquette
    ? measureLabel(
      textRenderer, etiquette.texte, !!etiquette.fond, largeurs[ rang ])
    : null);
  const defauts = defaultGeometries(
    marges, mesures.map((mesure) => mesure ? mesure.height : 0));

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
      uaLargeurDefaut: labelLargeurDefaut(
        textRenderer, etiquette, mesures[ rang ]!, largeurs[ rang ]),
      ...cultureProps(etiquette),
      ...boundsAt(mesures[ rang ]!, centre)
    });

    canvas.addShape(label, parent);
  });
}

/**
 * What a label element keeps of its resolved label for the cultures:
 * whether it shows the object name, its original text, the type's
 * width and the « non traduit » mark (see `relabel`).
 */
export function cultureProps(etiquette: ResolvedLabel): Record<string, unknown> {
  return {
    uaNom: !!etiquette.nom,
    uaTexteOrigine: etiquette.origine,
    uaNonTraduit: !!etiquette.nonTraduit,
    uaLargeurType: etiquette.largeur
  };
}

/**
 * Gives a label a new text in place (another culture, an updated
 * object): the label keeps its center, its stored geometry and the
 * width set with the mouse; its default size follows the new text,
 * like a label created with it. Returns true when something changed.
 */
export function relabel(
    textRenderer: any,
    label: any,
    texte: string,
    nonTraduit: boolean
): boolean {

  if (label.name === texte && !!label.uaNonTraduit === nonTraduit) {
    return false;
  }

  const connection = label.labelTarget;
  const stored = connection &&
    storedGeometry(connection.businessObject, label.uaRang);

  const etiquette: ResolvedLabel = {
    texte, fond: label.uaFond, largeur: label.uaLargeurType
  };
  const largeur = clampLargeur(stored?.largeur) ?? etiquette.largeur;
  const mesure = measureLabel(textRenderer, texte, !!etiquette.fond, largeur);

  // the center comes from the stored geometry (written back after
  // every move), not from the rounded bounds: switching back and forth
  // never drifts the label
  const centre = connection && connection.waypoints
    ? labelCenter(connection.waypoints, stored, label.uaRang, label.uaDefaut)
    : { x: label.x + label.width / 2, y: label.y + label.height / 2 };

  Object.assign(label, boundsAt(mesure, centre), {
    name: texte,
    uaNonTraduit: nonTraduit,
    uaLargeurDefaut: labelLargeurDefaut(textRenderer, etiquette, mesure, largeur)
  });

  return true;
}

/**
 * The width a label returns to: the type's `largeur`, or the
 * automatic width (the text wrapped at 90 px). `mesure` was taken
 * at `largeurEffective` (stored width first): when no width setting
 * applied, it already is the automatic measure.
 */
export function labelLargeurDefaut(
    textRenderer: any,
    etiquette: ResolvedLabel,
    mesure: { width: number, height: number },
    largeurEffective: number | undefined
): number {

  if (etiquette.largeur !== undefined) {
    return etiquette.largeur;
  }

  return largeurEffective === undefined
    ? mesure.width
    : measureLabel(textRenderer, etiquette.texte, !!etiquette.fond).width;
}
