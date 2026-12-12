/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Where a connection end sits along a side of its block.
 *
 * An end placed by hand (its end dragged along the side, its first or
 * last segment moved) is kept in the graphics file as the side it
 * touches (`ancre_source` / `ancre_cible`) plus its place along that
 * side (`place_source` / `place_cible`, from 0 to 1: left to right on
 * `haut` and `bas`, top to bottom on `gauche` and `droite`). An end
 * never placed stores no place: it follows the line toward the center
 * of the block.
 *
 * On the moddle connection, the placed ends live in `uaEnds`
 * (`{ source?, cible? }`, each `{ ancre, place }`): set from the file
 * at load, kept up to date by the editor after each change, written
 * back by the save; the sides received in the file live in `uaSides`.
 * Copy and paste carry both. Blocks are rectangles (the renderer's
 * shape path), so a place on a side is exact.
 */

import type { Anchor } from '../contract/types.ts';

export interface Point {
  x: number;
  y: number;
}

export interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A placed end: its side and its place along it (0..1). */
export interface EndPlace {
  ancre: Anchor;
  place: number;
}

/** The placed ends of a connection, by end. */
export interface ConnectionEnds {
  source?: EndPlace;
  cible?: EndPlace;
}

/**
 * The sides received in the graphics file (`ancre_source` /
 * `ancre_cible`), with or without a place: kept on the moddle
 * connection as `uaSides` and written back for an end that is not
 * placed by hand. A side without a place is not drawn: the end
 * follows the line toward the center of its block.
 */
export interface ConnectionSides {
  source?: Anchor;
  cible?: Anchor;
}

export const ANCHORS: readonly Anchor[] = [ 'gauche', 'droite', 'haut', 'bas' ];

/**
 * Distance (pixels) under which the anchor of an end counts as the
 * center of its block: diagram-js rounds docking points to the pixel,
 * the anchor rebuilt from them at import lands within a pixel of the
 * center.
 */
const CENTER_TOLERANCE = 2;

/** Distance (pixels) under which two dockings count as the same. */
const SAME_DOCKING = 1;

/** A place keeps 4 decimals: under a pixel on sides up to 5000 px. */
function roundPlace(place: number): number {
  const clamped = Math.min(Math.max(place, 0), 1);

  return Math.round(clamped * 10000) / 10000;
}

export function isAnchor(value: unknown): value is Anchor {
  return typeof value === 'string' && (ANCHORS as readonly string[]).includes(value);
}

/** The point of `bounds` on side `end.ancre`, at `end.place` along it. */
export function pointOnSide(bounds: Bounds, end: EndPlace): Point {
  const { x, y, width, height } = bounds;
  const place = Math.min(Math.max(end.place, 0), 1);

  switch (end.ancre) {
  case 'haut':
    return { x: x + place * width, y };
  case 'bas':
    return { x: x + place * width, y: y + height };
  case 'gauche':
    return { x, y: y + place * height };
  default:
    return { x: x + width, y: y + place * height };
  }
}

/** The side of `bounds` nearest to `point`, and the place of `point` along it. */
export function placeOnSide(point: Point, bounds: Bounds): EndPlace {
  const { x, y, width, height } = bounds;

  const distances: [ Anchor, number ][] = [
    [ 'haut', Math.abs(point.y - y) ],
    [ 'bas', Math.abs(point.y - (y + height)) ],
    [ 'gauche', Math.abs(point.x - x) ],
    [ 'droite', Math.abs(point.x - (x + width)) ]
  ];

  const [ ancre ] = distances.reduce((best, entry) =>
    entry[ 1 ] < best[ 1 ] ? entry : best);

  const place = ancre === 'haut' || ancre === 'bas' ?
    (width ? (point.x - x) / width : 0.5) :
    (height ? (point.y - y) / height : 0.5);

  return { ancre, place: roundPlace(place) };
}

/** The bounds of a diagram-js shape, or undefined for anything else. */
export function boundsOf(shape: any): Bounds | undefined {
  if (!shape || shape.waypoints || typeof shape.width !== 'number' ||
      typeof shape.height !== 'number') {
    return undefined; // a connection, or no shape at all
  }

  return { x: shape.x, y: shape.y, width: shape.width, height: shape.height };
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * The placed end at one end of a drawn connection, or undefined when
 * that end just follows the line toward the center of its block.
 *
 * diagram-js keeps the anchor of each end in `waypoint.original`: the
 * block center for an end never placed (it moves and scales with the
 * block), the point where the end was dropped, or a point of the
 * block's center lines after a segment move, for an end placed by
 * hand. `previous` (the stored place) is kept while the docking point
 * has not moved, so an end never touched stays exactly as loaded.
 */
export function endPlaceOf(
    connection: any,
    end: 'source' | 'cible',
    previous?: EndPlace
): EndPlace | undefined {
  const waypoints = connection.waypoints;
  const bounds = boundsOf(end === 'source' ? connection.source : connection.target);

  if (!bounds || !waypoints || waypoints.length < 2) {
    return undefined;
  }

  const docking: Point = end === 'source' ? waypoints[ 0 ] : waypoints[ waypoints.length - 1 ];

  if (previous && distance(docking, pointOnSide(bounds, previous)) <= SAME_DOCKING) {
    return previous;
  }

  const anchor: Point = (docking as any).original || docking;
  const center = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };

  if (distance(anchor, center) <= CENTER_TOLERANCE) {
    return undefined;
  }

  return placeOnSide(docking, bounds);
}

/**
 * Brings `uaEnds` of the moddle connection behind a drawn connection
 * up to date with its ends as they are drawn now.
 */
export function syncConnectionEnds(connection: any): void {
  const viewConnection = connection.businessObject;

  if (!viewConnection || viewConnection.hostConnexionId === undefined) {
    return;
  }

  const before: ConnectionEnds = viewConnection.uaEnds || {};
  const after: ConnectionEnds = {};

  const source = endPlaceOf(connection, 'source', before.source);
  const cible = endPlaceOf(connection, 'cible', before.cible);

  if (source) {
    after.source = source;
  }

  if (cible) {
    after.cible = cible;
  }

  if (after.source || after.cible) {
    viewConnection.uaEnds = after;
  } else {
    delete viewConnection.uaEnds;
  }
}
