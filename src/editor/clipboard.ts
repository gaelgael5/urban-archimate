/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * What copy keeps for paste: the selection of the displayed view,
 * held at the level of the PAGE (not in an editor instance, which a
 * host may recreate, nor in the view, which is cleared when another
 * view opens). Every `<urban-archimate>` of the page shares it, even
 * across copies of the bundle, and it survives loading another model.
 *
 * Only keys and geometry are kept: the data of the objects is read
 * again (from the host, or from the loaded model) at paste time. The
 * system clipboard is never written.
 */

import type { Generic, ObjectKey } from '../contract/types.ts';

import type { ConnectionEnds, ConnectionSides } from './connection-ends.ts';

/**
 * A copied node: an element of the host, a note, a group frame or a
 * generic element.
 */
export interface ClipNode {

  kind: 'element' | 'note' | 'frame' | 'generic';

  /** Key of the element (elements only). */
  key?: ObjectKey;

  /** Type and name of a generic element (generic elements only). */
  generique?: Generic;

  /** Drawn name of the element (to name it in messages), or the text. */
  label: string;

  /** Background color of a note, as written (notes only). */
  couleur?: string;

  /** Top-left corner, relative to the top-left corner of the group. */
  x: number;
  y: number;

  width: number;
  height: number;

  /** Index (in `nodes`) of the copied node it is drawn in. */
  parent?: number;

  /**
   * The element it is drawn in, when that one was not copied: its
   * key and its top-left corner, relative to the group. The nesting
   * is kept when the target view already places that element.
   */
  outerParent?: { key: ObjectKey, x: number, y: number };
}

/** A copied relation (existing object of the host). */
export interface ClipRelation {

  key: ObjectKey;

  /** Drawn name, or « source → target » for a relation without name. */
  label: string;

  /** Indexes (in `nodes`) of the copied nodes at its ends, if copied. */
  sourceNode?: number;
  targetNode?: number;

  /** Intermediate bendpoints, relative to the group. */
  bendpoints: { x: number, y: number }[];

  /** Stored label positions (relative to the line), by rank. */
  labels?: Record<string, unknown>;

  /**
   * Ends placed by hand: side and place along it (`ancre_*` and
   * `place_*`). Absent from a clip written by an older bundle.
   */
  ends?: ConnectionEnds;

  /** Sides of the ends received in the file (`ancre_*`). */
  sides?: ConnectionSides;
}

/**
 * A copied link drawn only: view-only like a note, it is only copied
 * with both of its ends.
 */
export interface ClipLink {

  /** Relation type and label. */
  generique: Generic;

  /** Indexes (in `nodes`) of the copied nodes at its ends. */
  sourceNode: number;
  targetNode: number;

  /** Intermediate bendpoints, relative to the group. */
  bendpoints: { x: number, y: number }[];

  /** Stored label positions (relative to the line), by rank. */
  labels?: Record<string, unknown>;

  /** Ends placed by hand (see `ClipRelation.ends`). */
  ends?: ConnectionEnds;

  /** Sides of the ends received in the file. */
  sides?: ConnectionSides;
}

export interface Clip {

  /** Parents always come before the nodes drawn in them. */
  nodes: ClipNode[];

  relations: ClipRelation[];

  /** Absent from a clip written by an older bundle of the page. */
  links?: ClipLink[];

  /** Size of the group (bounding box of the nodes). */
  width: number;
  height: number;
}

const STORE_KEY = Symbol.for('urban-archimate.clipboard');

interface Store {
  clip: Clip | null;
}

function store(): Store {
  const scope = globalThis as any;

  if (!scope[ STORE_KEY ]) {
    scope[ STORE_KEY ] = { clip: null };
  }

  return scope[ STORE_KEY ];
}

/** What was copied last on the page (a copy), or null. */
export function readClip(): Clip | null {
  const clip = store().clip;

  return clip ? structuredClone(clip) : null;
}

/** Whether something was copied on the page. */
export function hasClip(): boolean {
  const clip = store().clip;

  return !!clip && (clip.nodes.length + clip.relations.length + (clip.links || []).length) > 0;
}

/** Replaces what is copied on the page. */
export function writeClip(clip: Clip): void {
  store().clip = structuredClone(clip);
}

/** Forgets what is copied on the page (tests). */
export function clearClip(): void {
  store().clip = null;
}

// ---------------------------------------------------------------------------
// Building a clip from the diagram
// ---------------------------------------------------------------------------

const isConnection = (element: any) => !!element.waypoints;

/** A view node (element, note or frame), as drawn. */
const isNode = (element: any) => {
  const businessObject = element.businessObject;

  return !!businessObject && !isConnection(element) && !element.labelTarget &&
    businessObject.hostNodeId !== undefined;
};

function kindOf(businessObject: any): ClipNode['kind'] {
  if (businessObject.hostKey) {
    return 'element';
  }

  if (businessObject.hostGeneric) {
    return 'generic';
  }

  return businessObject.type === 'Container' ? 'frame' : 'note';
}

function nameOf(businessObject: any): string {
  const name = businessObject.hostKey || businessObject.hostGeneric
    ? businessObject.elementRef && businessObject.elementRef.name
    : businessObject.label;

  return typeof name === 'string' ? name.trim() : '';
}

/**
 * The node a node is drawn in: nesting is a diagram-js attachment
 * (`host` / `attachers`), every node being a child of the root.
 */
function hostOf(shape: any): any {
  return shape.host && isNode(shape.host) ? shape.host : null;
}

/**
 * Copies the ends of a line as the save would write them: the ends
 * placed by hand (`uaEnds`) and the sides received (`uaSides`).
 */
function copyEnds(viewConnection: any, copied: ClipRelation | ClipLink): void {
  const ends: ConnectionEnds | undefined = viewConnection.uaEnds;
  const sides: ConnectionSides | undefined = viewConnection.uaSides;

  if (ends && (ends.source || ends.cible)) {
    copied.ends = structuredClone(ends);
  }

  if (sides && (sides.source || sides.cible)) {
    copied.sides = structuredClone(sides);
  }
}

function depthOf(shape: any): number {
  let depth = 0;

  for (let host = hostOf(shape); host; host = hostOf(host)) {
    depth++;
  }

  return depth;
}

/**
 * The clip of a selection: the selected nodes and every node drawn
 * in them; the selected relations; the relations whose two ends are
 * copied, selected or not. A selected label stands for its relation.
 * `viewElements` are the drawn elements of the view (registry order).
 */
export function clipOf(selected: any[], viewElements: any[]): Clip {

  const chosen = new Set<any>();

  for (const element of selected) {
    chosen.add(element.labelTarget || element);
  }

  // nodes: the selected ones and their descendants
  const nodeSet = new Set<any>();

  const addNode = (shape: any) => {
    if (nodeSet.has(shape)) {
      return;
    }

    nodeSet.add(shape);

    for (const attacher of shape.attachers || []) {
      if (isNode(attacher)) {
        addNode(attacher);
      }
    }
  };

  for (const element of chosen) {
    if (isNode(element)) {
      addNode(element);
    }
  }

  // registry order, then parents before the nodes drawn in them
  const order = new Map<any, number>();
  viewElements.forEach((element, index) => order.set(element, index));

  const shapes = [ ...nodeSet ].sort((a, b) =>
    (depthOf(a) - depthOf(b)) ||
    ((order.get(a) ?? 0) - (order.get(b) ?? 0)));

  const indexOf = new Map<any, number>();
  shapes.forEach((shape, index) => indexOf.set(shape, index));

  // links drawn only: those between two copied nodes
  const drawnLinks = viewElements.filter((element) =>
    isConnection(element) && element.businessObject &&
    element.businessObject.hostGeneric &&
    indexOf.has(element.source) && indexOf.has(element.target));

  // relations: the selected ones, and those between two copied nodes
  const connections = viewElements.filter((element) => {
    if (!isConnection(element) || !element.businessObject ||
        !element.businessObject.hostKey) {
      return false;
    }

    return chosen.has(element) ||
      (indexOf.has(element.source) && indexOf.has(element.target));
  });

  // the group: bounding box of the nodes (of the lines, without node)
  const xs: number[] = [];
  const ys: number[] = [];
  const right: number[] = [];
  const bottom: number[] = [];

  for (const shape of shapes) {
    xs.push(shape.x);
    ys.push(shape.y);
    right.push(shape.x + shape.width);
    bottom.push(shape.y + shape.height);
  }

  if (!shapes.length) {
    for (const connection of connections) {
      for (const point of connection.waypoints) {
        xs.push(point.x);
        ys.push(point.y);
        right.push(point.x);
        bottom.push(point.y);
      }
    }
  }

  const left = xs.length ? Math.min(...xs) : 0;
  const top = ys.length ? Math.min(...ys) : 0;

  const nodes: ClipNode[] = shapes.map((shape) => {
    const businessObject = shape.businessObject;
    const kind = kindOf(businessObject);

    // the text of a note or a frame is kept as written
    const node: ClipNode = {
      kind,
      label: kind === 'element'
        ? nameOf(businessObject) || businessObject.hostKey
        : (kind === 'generic'
          ? nameOf(businessObject)
          : (typeof businessObject.label === 'string' ? businessObject.label : '')),
      x: shape.x - left,
      y: shape.y - top,
      width: shape.width,
      height: shape.height
    };

    if (kind === 'element') {
      node.key = businessObject.hostKey;
    }

    if (kind === 'generic') {
      node.generique = {
        type: businessObject.hostGeneric.type,
        archimate: businessObject.hostGeneric.archimate,
        nom: nameOf(businessObject)
      };

      // a pasted generic element keeps its legend marks
      if (Array.isArray(businessObject.uaLegende) && businessObject.uaLegende.length) {
        node.generique.legende = [ ...businessObject.uaLegende ];
      }
    }

    if (kind === 'note' && typeof businessObject.uaNoteColor === 'string') {
      node.couleur = businessObject.uaNoteColor;
    }

    const parent = hostOf(shape);

    if (parent && indexOf.has(parent)) {
      node.parent = indexOf.get(parent);
    } else if (parent && parent.businessObject.hostKey) {
      node.outerParent = {
        key: parent.businessObject.hostKey,
        x: parent.x - left,
        y: parent.y - top
      };
    }

    return node;
  });

  const labelOfShape = (shape: any) => {
    const businessObject = shape && shape.businessObject;

    return businessObject
      ? nameOf(businessObject) || businessObject.hostKey || ''
      : '';
  };

  const relations: ClipRelation[] = [];
  const seen = new Set<string>();

  for (const connection of connections) {
    const businessObject = connection.businessObject;
    const key: ObjectKey = businessObject.hostKey;

    if (seen.has(key)) {
      continue;
    }

    seen.add(key);

    const name = businessObject.relationshipRef && businessObject.relationshipRef.name;

    const relation: ClipRelation = {
      key,
      label: (typeof name === 'string' && name.trim()) ||
        `${ labelOfShape(connection.source) } → ${ labelOfShape(connection.target) }`,
      bendpoints: connection.waypoints.slice(1, -1).map((point: any) => ({
        x: point.x - left,
        y: point.y - top
      }))
    };

    if (indexOf.has(connection.source)) {
      relation.sourceNode = indexOf.get(connection.source);
    }

    if (indexOf.has(connection.target)) {
      relation.targetNode = indexOf.get(connection.target);
    }

    if (businessObject.uaLabels && Object.keys(businessObject.uaLabels).length) {
      relation.labels = structuredClone(businessObject.uaLabels);
    }

    copyEnds(businessObject, relation);

    relations.push(relation);
  }

  const links: ClipLink[] = drawnLinks.map((connection) => {
    const businessObject = connection.businessObject;
    const name = businessObject.relationshipRef && businessObject.relationshipRef.name;

    const link: ClipLink = {
      generique: {
        type: businessObject.hostGeneric.type,
        archimate: businessObject.hostGeneric.archimate,
        nom: typeof name === 'string' ? name : ''
      },
      sourceNode: indexOf.get(connection.source)!,
      targetNode: indexOf.get(connection.target)!,
      bendpoints: connection.waypoints.slice(1, -1).map((point: any) => ({
        x: point.x - left,
        y: point.y - top
      }))
    };

    if (businessObject.uaLabels && Object.keys(businessObject.uaLabels).length) {
      link.labels = structuredClone(businessObject.uaLabels);
    }

    copyEnds(businessObject, link);

    return link;
  });

  return {
    nodes,
    relations,
    links,
    width: right.length ? Math.max(...right) - left : 0,
    height: bottom.length ? Math.max(...bottom) - top : 0
  };
}
