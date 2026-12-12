/**
 * Aligning and distributing the blocks of a selection.
 *
 * Pure computation: from the bounds of the blocks, the move of each
 * block (in the order given). Coordinates stay whole pixels.
 *
 * - left / right / top / bottom: every block lines its edge up with the
 *   outermost edge of the selection (the leftmost left edge...);
 * - center / middle: every block centers on the middle of the
 *   selection (of the box around all the blocks);
 * - distribute: the two outermost blocks (by their center) stay; the
 *   others move so that the gaps between neighbours are equal.
 */

import type { AlignType, DistributeOrientation } from '../contract/types.ts';

export type { AlignType, DistributeOrientation };

export const ALIGN_TYPES: readonly AlignType[] =
  [ 'left', 'center', 'right', 'top', 'middle', 'bottom' ];

export const DISTRIBUTE_ORIENTATIONS: readonly DistributeOrientation[] =
  [ 'horizontal', 'vertical' ];

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Delta {
  x: number;
  y: number;
}

/** Fewest blocks for an alignment, and for a distribution. */
export const ALIGN_MIN = 2;
export const DISTRIBUTE_MIN = 3;

const HORIZONTAL: readonly AlignType[] = [ 'left', 'center', 'right' ];

/** The move of each box that aligns them all (`{0, 0}` when in place). */
export function alignmentDeltas(boxes: Box[], type: AlignType): Delta[] {
  if (boxes.length < ALIGN_MIN) {
    return boxes.map(() => ({ x: 0, y: 0 }));
  }

  const horizontal = HORIZONTAL.includes(type);
  const start = (box: Box) => horizontal ? box.x : box.y;
  const size = (box: Box) => horizontal ? box.width : box.height;

  const first = Math.min(...boxes.map(start));
  const last = Math.max(...boxes.map((box) => start(box) + size(box)));

  return boxes.map((box) => {
    let target: number;

    if (type === 'left' || type === 'top') {
      target = first;
    } else if (type === 'right' || type === 'bottom') {
      target = last - size(box);
    } else {
      target = Math.round((first + last - size(box)) / 2);
    }

    const move = target - start(box);

    return horizontal ? { x: move, y: 0 } : { x: 0, y: move };
  });
}

/** The move of each box that spreads them evenly along one axis. */
export function distributionDeltas(
    boxes: Box[],
    orientation: DistributeOrientation
): Delta[] {

  const deltas = boxes.map(() => ({ x: 0, y: 0 }));

  if (boxes.length < DISTRIBUTE_MIN) {
    return deltas;
  }

  const horizontal = orientation === 'horizontal';
  const start = (box: Box) => horizontal ? box.x : box.y;
  const size = (box: Box) => horizontal ? box.width : box.height;
  const center = (box: Box) => start(box) + size(box) / 2;

  // along the axis, by center (then by start, then as given)
  const order = boxes.map((_, index) => index).sort((a, b) =>
    (center(boxes[ a ]) - center(boxes[ b ])) ||
    (start(boxes[ a ]) - start(boxes[ b ])) ||
    (a - b));

  const firstBox = boxes[ order[ 0 ] ];
  const lastBox = boxes[ order[ order.length - 1 ] ];

  const from = start(firstBox);
  const to = start(lastBox) + size(lastBox);
  const sizes = order.reduce((total, index) => total + size(boxes[ index ]), 0);
  const gap = (to - from - sizes) / (order.length - 1);

  let cursor = from;

  for (const index of order) {
    const box = boxes[ index ];
    const move = Math.round(cursor) - start(box);

    deltas[ index ] = horizontal ? { x: move, y: 0 } : { x: 0, y: move };
    cursor += size(box) + gap;
  }

  // the outermost boxes never move (rounding aside)
  deltas[ order[ 0 ] ] = { x: 0, y: 0 };
  deltas[ order[ order.length - 1 ] ] = { x: 0, y: 0 };

  return deltas;
}
