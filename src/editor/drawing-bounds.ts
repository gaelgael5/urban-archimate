/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Bounds of the view a viewer shows, from the MODEL geometry: shapes
 * and labels by their bounds, connections by their waypoints. Never
 * from getBBox(), which returns 0 on a hidden component — so the SVG
 * export frames right and `fit()` centers right whatever the display.
 */

export interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

function rootOf(element: any): any {
  let current = element;

  while (current && current.parent) {
    current = current.parent;
  }

  return current;
}

/** The drawn elements of the current view (root excluded, hidden excluded). */
export function viewElementsOf(viewer: any): any[] {
  const root = viewer.get('canvas').getRootElement();

  return viewer.get('elementRegistry').filter((element: any) =>
    element !== root && !element.hidden && rootOf(element) === root);
}

/** Bounds of `elements` (integers, outward); null when nothing is drawn. */
export function boundsOf(elements: any[]): Bounds | null {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;

  const take = (x: number, y: number) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      return;
    }

    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  };

  for (const element of elements) {
    if (element.hidden) {
      continue;
    }

    if (element.waypoints) {
      for (const point of element.waypoints) {
        take(point.x, point.y);
      }
    } else if (element.width || element.height) {
      take(element.x, element.y);
      take(element.x + element.width, element.y + element.height);
    }
  }

  return minX === Infinity ? null : {
    x: Math.floor(minX),
    y: Math.floor(minY),
    width: Math.ceil(maxX) - Math.floor(minX),
    height: Math.ceil(maxY) - Math.floor(minY)
  };
}

/** The smallest bounds holding both; null when both are null. */
export function unionOf(a: Bounds | null, b: Bounds | null): Bounds | null {
  if (!a || !b) {
    return a || b;
  }

  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);

  return {
    x,
    y,
    width: Math.max(a.x + a.width, b.x + b.width) - x,
    height: Math.max(a.y + a.height, b.y + b.height) - y
  };
}

/** Bounds of the legend box of the view, when shown (ticket 2095cf26). */
export function legendBoundsOf(viewer: any): Bounds | null {
  const legendBox = viewer.get('uaLegendBox', false);

  return legendBox ? legendBox.getBounds() : null;
}

/**
 * Bounds of the drawing of the current view, the legend box included;
 * null when it is empty.
 */
export function drawingBounds(viewer: any): Bounds | null {
  return unionOf(boundsOf(viewElementsOf(viewer)), legendBoundsOf(viewer));
}
