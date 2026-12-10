/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Recognizable relation labels.
 *
 * A relation can carry several labels (the `x-etiquettes` of its type),
 * each placed anywhere by hand. This module ties them to their relation,
 * in edit and read-only modes alike:
 *
 * - a connection label is never selected on its own: the selection
 *   service maps it onto its relation. A click on a label (plain, with
 *   Ctrl / Cmd or Shift), the lasso and the end of a label drag select
 *   the relation, so the property grid and the `selection` event
 *   describe the relation;
 * - every label of a selected relation is highlighted (the selection
 *   color of the theme) and brought to the foreground, and the line gets
 *   a halo; hovering a relation (its line or one of its labels) previews
 *   the same, fainter;
 * - the labels of the single selected relation keep their resize
 *   handles (width set by hand);
 * - dragging any part of a relation (a label, a segment or a bendpoint
 *   of its line) ends like dragging an element: the relation becomes
 *   the selection, unless it was already selected, in which case the
 *   whole selection stays.
 *
 * Nothing here is a command: no undo step, no `changed`, nothing saved.
 * The highlight only lives in interaction graphics (outlines, halo) that
 * the SVG export drops, and the foreground order is put back while the
 * export copies the drawing (`urban.export.start` / `urban.export.end`).
 */

import inherits from 'inherits-browser';

import Selection from 'diagram-js/lib/features/selection/Selection.js';
import OutlineModule from 'diagram-js/lib/features/outline/index.js';

import {
  attr as svgAttr,
  classes as svgClasses,
  create as svgCreate
} from 'tiny-svg';

/** Marker of a label whose relation is selected. */
export const LINKED_LABEL_MARKER = 'ua-etiquette-liee';

/** Marker of a relation (line and labels) under the pointer. */
export const PREVIEW_MARKER = 'ua-relation-apercue';

/** Class of the halo drawn under a relation line. */
export const HALO_CLASS = 'ua-halo-relation';

/** Fired around the copy of the drawing by the SVG export. */
export const EXPORT_START = 'urban.export.start';
export const EXPORT_END = 'urban.export.end';

const LOW_PRIORITY = 500;

/** A label drawn for a connection (not the label of a shape). */
export function isConnectionLabel(element: any): boolean {
  return !!(element && element.labelTarget && element.labelTarget.waypoints);
}

/** The element a selection gesture means: a label stands for its relation. */
function relationOf(element: any): any {
  return isConnectionLabel(element) ? element.labelTarget : element;
}

/** The visible labels of a connection. */
function labelsOf(connection: any): any[] {
  return (connection.labels || []).filter((label: any) => !label.hidden);
}

function pathOf(waypoints: { x: number, y: number }[]): string {
  return waypoints
    .map((point, index) => `${ index ? 'L' : 'M' } ${ point.x } ${ point.y }`)
    .join(' ');
}


/**
 * The diagram-js selection, where a connection label stands for its
 * relation: selecting, deselecting or testing a label acts on the
 * relation. The selected set never holds a connection label.
 *
 * The inherited `shape.remove` listener deselects a removed element:
 * for a label, that deselects its relation. No gesture removes a label
 * while its relation stays (labels go with their relation), so this
 * never shows.
 */
export function UaSelection(this: any, eventBus: any, canvas: any) {
  (Selection as any).call(this, eventBus, canvas);
}

inherits(UaSelection, Selection);

UaSelection.$inject = [ 'eventBus', 'canvas' ];

UaSelection.prototype.select = function(this: any, elements: any, add?: boolean) {
  const list = Array.isArray(elements) ? elements : (elements ? [ elements ] : []);
  const mapped = Array.from(new Set(list.map(relationOf)));

  return (Selection as any).prototype.select.call(this, mapped, add);
};

UaSelection.prototype.deselect = function(this: any, element: any) {
  return (Selection as any).prototype.deselect.call(this, relationOf(element));
};

UaSelection.prototype.isSelected = function(this: any, element: any) {
  return (Selection as any).prototype.isSelected.call(this, relationOf(element));
};


/**
 * Highlights the labels of the selected relations, previews a hovered
 * relation, and keeps the resize handles of the labels of the single
 * selected relation.
 */
function UaLabelHighlight(
    this: any,
    eventBus: any,
    canvas: any,
    elementRegistry: any,
    selection: any,
    outline: any,
    injector: any
) {
  // edit mode only: the read-only viewer has no resize nor drag
  const resizeHandles = injector.get('resizeHandles', false);
  const dragging = injector.get('dragging', false);

  /** Labels carrying the highlight marker. */
  let highlighted: any[] = [];

  /** Elements carrying the preview marker. */
  let previewed: any[] = [];

  /** Label groups moved to the foreground, with their former place. */
  let moved: { group: Element, parent: Node, next: Node | null }[] = [];

  const groupOf = (element: any): Element | null => {
    const gfx = elementRegistry.getGraphics(element);

    return gfx && gfx.parentNode;
  };

  const toFront = (label: any) => {
    const group = groupOf(label);
    const parent = group && group.parentNode;

    if (!group || !parent || moved.some((entry) => entry.group === group)) {
      return;
    }

    moved.push({ group, parent, next: group.nextSibling });
    parent.appendChild(group);
  };

  // put back in reverse order, which undoes the moves exactly; a group
  // whose neighbor went away meanwhile stays where it is
  const restoreOrder = () => {
    for (const { group, parent, next } of moved.slice().reverse()) {
      if (group.parentNode === parent && next && next.parentNode === parent) {
        parent.insertBefore(group, next);
      }
    }

    moved = [];
  };

  const reapplyOrder = () => {
    for (const label of highlighted) {
      toFront(label);
    }
  };

  // the halo is created on first need and follows the line
  const ensureHalo = (connection: any) => {
    const gfx = elementRegistry.getGraphics(connection);

    if (!gfx) {
      return;
    }

    let halo = gfx.querySelector(`:scope > .${ HALO_CLASS }`);

    if (!halo) {
      halo = svgCreate('path');
      svgClasses(halo).add(HALO_CLASS);
      gfx.insertBefore(halo, gfx.firstChild);
    }

    svgAttr(halo, { d: pathOf(connection.waypoints) });
  };

  const highlight = () => {
    for (const label of highlighted) {
      canvas.removeMarker(label, LINKED_LABEL_MARKER);
    }

    restoreOrder();

    const relations = selection.get().filter((element: any) => element.waypoints);

    highlighted = relations.flatMap(labelsOf)
      .filter((label: any) => elementRegistry.getGraphics(label));

    for (const relation of relations) {
      ensureHalo(relation);
    }

    for (const label of highlighted) {
      outline.createOutline(label);
      canvas.addMarker(label, LINKED_LABEL_MARKER);
      toFront(label);
    }
  };

  // only the labels of a single selected relation keep their handles;
  // ResizeHandles (default priority, before this) cleared them already
  const labelHandles = () => {
    if (!resizeHandles) {
      return;
    }

    const selected = selection.get();

    if (selected.length !== 1 || !selected[ 0 ].waypoints) {
      return;
    }

    for (const label of labelsOf(selected[ 0 ])) {
      resizeHandles.addResizer(label);
    }
  };

  const unpreview = () => {
    for (const element of previewed) {
      canvas.removeMarker(element, PREVIEW_MARKER);
    }

    previewed = [];
  };

  const preview = (relation: any) => {
    unpreview();

    ensureHalo(relation);

    previewed = [ relation, ...labelsOf(relation) ]
      .filter((element: any) => elementRegistry.getGraphics(element));

    for (const element of previewed) {
      if (element !== relation) {
        outline.createOutline(element);
      }

      canvas.addMarker(element, PREVIEW_MARKER);
    }
  };

  eventBus.on('selection.changed', LOW_PRIORITY, () => {
    highlight();
    labelHandles();
  });

  // a label created or put back (new relation, undo, redo) while its
  // relation is selected takes the highlight too
  eventBus.on([ 'shape.added', 'shape.removed' ], LOW_PRIORITY, (event: any) => {
    const element = event.element;

    if (isConnectionLabel(element) && selection.isSelected(element.labelTarget)) {
      highlight();
    }
  });

  eventBus.on('shape.changed', LOW_PRIORITY, (event: any) => {
    const element = event.element;

    if (!isConnectionLabel(element) || !selection.isSelected(element)) {
      return;
    }

    // ResizeHandles answered with the handles of this label alone (or
    // gave handles to a multi-selection): all the labels of a single
    // selected relation get theirs back
    if (resizeHandles) {
      resizeHandles.removeResizers();
      labelHandles();
    }
  });

  eventBus.on('connection.changed', LOW_PRIORITY, (event: any) => {
    const halo = event.gfx && event.gfx.querySelector(`:scope > .${ HALO_CLASS }`);

    if (halo) {
      svgAttr(halo, { d: pathOf(event.element.waypoints) });
    }
  });

  eventBus.on('element.hover', (event: any) => {
    const relation = relationOf(event.element);

    if (!relation || !relation.waypoints || (dragging && dragging.context())) {
      return;
    }

    preview(relation);
  });

  eventBus.on('element.out', (event: any) => {
    const relation = relationOf(event.element);

    if (relation && relation.waypoints) {
      unpreview();
    }
  });

  // a label dragged while its relation was selected: the selection
  // stays whole, as for an element dragged inside the selection
  // (SelectionBehavior looks for the dragged shape itself in it)
  eventBus.on('shape.move.end', 600, (event: any) => {
    const shape = event.context && event.context.shape;
    const previous = event.previousSelection;

    if (isConnectionLabel(shape) && previous && previous.includes(shape.labelTarget)) {
      previous.push(shape);
    }
  });

  // reshaping a line (segment, bendpoint, reconnection) ends like a
  // label drag: the relation becomes the selection
  eventBus.on([ 'bendpoint.move.end', 'connectionSegment.move.end' ], LOW_PRIORITY, (event: any) => {
    const connection = event.context && event.context.connection;
    const previous = event.previousSelection || [];

    if (connection && elementRegistry.get(connection.id) && !previous.includes(connection)) {
      selection.select(connection);
    }
  });

  // the export copies the drawing in its own order
  eventBus.on(EXPORT_START, restoreOrder);
  eventBus.on(EXPORT_END, reapplyOrder);

  eventBus.on('diagram.clear', () => {
    highlighted = [];
    previewed = [];
    moved = [];
  });
}

UaLabelHighlight.$inject = [
  'eventBus',
  'canvas',
  'elementRegistry',
  'selection',
  'outline',
  'injector'
];

/**
 * Registered after the diagram-js selection module (in the modeler and
 * the read-only viewer), so that `selection` resolves to UaSelection.
 * The outline module is not part of the read-only viewer: it is pulled
 * in here, its outlines only show for selected and previewed elements.
 */
export default {
  __depends__: [ OutlineModule ],
  __init__: [ 'uaLabelHighlight' ],
  selection: [ 'type', UaSelection ],
  uaLabelHighlight: [ 'type', UaLabelHighlight ]
};
