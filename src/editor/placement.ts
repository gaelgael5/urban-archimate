/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Placing host objects on the current view: the drop delegate flow.
 *
 * The component never creates objects: it asks the host (drop
 * delegate) and places what the host returns. Notes and group frames
 * are view-only tools and never reach the host.
 */

import type {
  CartographyObject,
  DropResult,
  Generic,
  HydratedModel,
  ModelView
} from '../contract/types.ts';

import {
  archimateIdOf,
  genericIdOf,
  indexRules,
  schemasOf,
  translateObject
} from '../rules/engine.ts';

import type { SwapChange } from './view-commands.ts';

export interface PlacementContext {
  viewer: any;
  hydrated: HydratedModel;
  vue: ModelView;
  view: any; // archimate:View moddle element
}

/** Where a node goes, beyond its position (paste keeps both). */
export interface NodeOptions {

  /** Size of the shape (default: the size of the tool). */
  size?: { width: number, height: number };

  /**
   * Node shape it is drawn in (default: none, the top level of the
   * view). Nesting is a diagram-js attachment: the shape stays a child
   * of the root, attached to its host, and nested semantically in it.
   */
  host?: any;
}

/** Error raised when an existing relation cannot be placed. */
export class PlacementError extends Error {

  constructor(message: string) {
    super(message);
    this.name = 'PlacementError';
  }
}

let nodeSeq = 0;

/** Ids already used by the live view (nodes and connections). */
function liveIds(view: any): Set<string> {
  const existing = new Set<string>();

  const walk = (elements: any[]) => {
    for (const element of elements || []) {
      if (element.hostNodeId !== undefined) {
        existing.add(element.hostNodeId);
      }
      if (element.hostConnexionId !== undefined) {
        existing.add(element.hostConnexionId);
      }
      walk(element.nodes);
    }
  };
  walk(view.viewElements);

  return existing;
}

function nextNodeId(view: any): string {
  const existing = liveIds(view);

  let id;
  do {
    id = `N${ ++nodeSeq }`;
  } while (existing.has(id));

  return id;
}

function nextConnectionId(view: any): string {
  const existing = liveIds(view);

  let id;
  do {
    id = `C${ ++nodeSeq }`;
  } while (existing.has(id));

  return id;
}

/** Merges what the drop delegate returned into the hydrated model. */
export function absorbDropResult(
    hydrated: HydratedModel,
    result: DropResult
): CartographyObject {

  const objet = result.objet.data;

  if (result.schemaType) {
    const types = hydrated.types || (hydrated.types = []);

    if (!types.some((t) => t.chemin === result.schemaType!.chemin)) {
      types.push(result.schemaType);
    }
  }

  if (result.regles) {
    const rules = hydrated.regles.data;
    const isRelationship = !!(objet.source && objet.cible);
    const blocks = isRelationship
      ? (rules.relationships || (rules.relationships = []))
      : (rules.elements || (rules.elements = []));

    if (result.regles.type && !blocks.some((b) => b.type === result.regles!.type)) {
      blocks.push(result.regles);
    }
  }

  const documents = hydrated.documents || (hydrated.documents = []);

  if (!documents.some((doc) => doc.data.cle === objet.cle)) {
    documents.push(result.objet);
  }

  // the retained keys (elements / relationships) are derived from the
  // live diagram at save time, so that undo / redo stays exact

  return objet;
}

/** Finds (one of) the node(s) of the view that places the given key. */
export function findNodeOfKey(view: any, cle: string): any {
  let found: any = null;

  const walk = (elements: any[]) => {
    for (const element of elements || []) {
      if (found) {
        return;
      }

      if (element.hostKey === cle && element.hostConnexionId === undefined) {
        found = element;
        return;
      }

      walk(element.nodes);
    }
  };

  walk(view.viewElements);

  return found;
}

/** The connection of the view that places the given relation key. */
export function findConnectionOfKey(view: any, cle: string): any {
  return (view.viewElements || []).find((element: any) =>
    element.hostConnexionId !== undefined && element.hostKey === cle) || null;
}

/**
 * Places an element object (returned by the drop delegate) on the
 * view at the given position. Returns the created diagram shape.
 */
export function placeElement(
    context: PlacementContext,
    objet: CartographyObject,
    position: { x: number, y: number },
    options: NodeOptions = {}
): any {

  const { viewer, hydrated, vue, view } = context;

  const moddle = viewer._moddle;
  const index = indexRules(hydrated.regles.data);
  const schemasByType = schemasOf(hydrated);

  const translated = translateObject(objet, false, index, schemasByType);

  const concept = elementConcept(context, objet.cle, translated);

  // the view node (semantic attachment handled by NodeUpdater on
  // shape.create; the document form is derived from the live view at
  // save time)
  const hostNodeId = nextNodeId(view);

  const node = moddle.create('archimate:Node', {
    id: `n-${ vue.id }-${ hostNodeId }`,
    type: 'Element',
    elementRef: concept
  });

  node.hostNodeId = hostNodeId;
  node.hostKey = objet.cle;

  const elementFactory = viewer.get('elementFactory');
  const modeling = viewer.get('modeling');
  const canvas = viewer.get('canvas');

  const shape = elementFactory.createShape({
    type: translated.archimateType,
    businessObject: node,
    ...(options.size || { width: 120, height: 55 })
  });

  shape.name = translated.name;

  // NodeUpdater reuses this concept instead of creating a fresh one
  shape.newElementRef = concept;

  return createNode(modeling, canvas, shape, position, options);
}

/**
 * The ArchiMate concept of an element object: reused when the object
 * is already placed (in this view or another one), created otherwise.
 */
function elementConcept(
    context: PlacementContext,
    cle: string,
    translated: { archimateType: string, name?: string, documentation?: string }
): any {

  const { viewer, view } = context;

  const conceptId = archimateIdOf(cle);

  let concept = viewer._elementsById && viewer._elementsById[ conceptId ];

  if (concept) {
    return concept;
  }

  concept = viewer._moddle.create('archimate:BaseElement', {
    id: conceptId,
    type: translated.archimateType,
    name: translated.name
  });

  if (translated.documentation) {
    concept.documentation = translated.documentation;
  }

  const model = view.$parent.$parent.$parent; // view < diagrams < views < model
  const elementsNode = model.elementsNode;
  elementsNode.get('baseElements').push(concept);
  concept.$parent = elementsNode;

  if (viewer._elementsById) {
    viewer._elementsById[ conceptId ] = concept;
  }

  return concept;
}

/**
 * The fields that turn a placed generic element into the given object,
 * in place: same node, place, size; its nested elements stay, and so do
 * its links (drawn only, they now start or end at the object). Refused,
 * before anything changes, when the object is not an element or is
 * drawn as another ArchiMate type. The caller applies them in one
 * command (undo turns the object back into the generic element).
 */
export function attachChanges(
    context: PlacementContext,
    shape: any,
    objet: CartographyObject
): { changes: SwapChange[], elements: any[] } {

  const { hydrated } = context;

  const node = shape && shape.businessObject;
  const generique = node && node.hostGeneric;

  if (!generique) {
    throw new PlacementError('seul un élément générique peut être rattaché à un objet');
  }

  if (!objet || !objet.cle || objet.source || objet.cible) {
    throw new PlacementError(
      'le délégué attach doit rendre un élément (avec une clé, sans source ni cible)');
  }

  const translated = translateObject(
    objet, false, indexRules(hydrated.regles.data), schemasOf(hydrated));

  if (translated.archimateType !== generique.archimate) {
    throw new PlacementError(
      `« ${ translated.name || objet.cle } » est dessiné comme ${ translated.archimateType }, ` +
      `l'élément générique comme ${ generique.archimate } : rattachement refusé`);
  }

  const genericConceptOfNode = node.elementRef;
  const concept = elementConcept(context, objet.cle, translated);

  const changes: SwapChange[] = [
    { target: node, values: { hostKey: objet.cle, hostGeneric: undefined, elementRef: concept } },
    { target: shape, values: { name: translated.name } }
  ];

  const elements = [ shape ];

  // the links drawn from or to it now relate the object
  for (const connection of [ ...(shape.incoming || []), ...(shape.outgoing || []) ]) {
    const relationship = connection.businessObject && connection.businessObject.relationshipRef;

    if (!relationship || !connection.businessObject.hostGeneric) {
      continue;
    }

    const values: Record<string, unknown> = {};

    if (relationship.source === genericConceptOfNode) {
      values.source = concept;
    }

    if (relationship.target === genericConceptOfNode) {
      values.target = concept;
    }

    if (Object.keys(values).length) {
      changes.push({ target: relationship, values });
      elements.push(connection);
    }
  }

  return { changes, elements };
}

/**
 * Places an existing relation (returned by the drop delegate): both
 * of its ends must already be in the view, otherwise the placement is
 * refused naming the missing end.
 */
export function placeExistingRelation(
    context: PlacementContext,
    objet: CartographyObject,
    waypoints?: { x: number, y: number }[]
): any {

  const { viewer, hydrated, view } = context;

  const sourceNode = findNodeOfKey(view, objet.source!);
  const targetNode = findNodeOfKey(view, objet.cible!);

  if (!sourceNode) {
    throw new PlacementError(
      `la relation « ${ objet.cle } » ne peut pas être posée : ` +
      `sa source « ${ objet.source } » n'est pas dans la vue`);
  }

  if (!targetNode) {
    throw new PlacementError(
      `la relation « ${ objet.cle } » ne peut pas être posée : ` +
      `sa cible « ${ objet.cible } » n'est pas dans la vue`);
  }

  const moddle = viewer._moddle;
  const index = indexRules(hydrated.regles.data);
  const schemasByType = schemasOf(hydrated);

  const translated = translateObject(objet, true, index, schemasByType);

  const relationshipId = archimateIdOf(objet.cle);

  let relationship = viewer._elementsById && viewer._elementsById[ relationshipId ];

  if (!relationship) {
    relationship = moddle.create('archimate:Relationship', {
      id: relationshipId,
      type: translated.archimateType,
      name: translated.name,
      source: viewer._elementsById[ archimateIdOf(objet.source!) ],
      target: viewer._elementsById[ archimateIdOf(objet.cible!) ],
      ...translated.attributes
    });

    const model = view.$parent.$parent.$parent;
    const relationshipsNode = model.relationshipsNode;
    relationshipsNode.get('relationships').push(relationship);
    relationship.$parent = relationshipsNode;

    if (viewer._elementsById) {
      viewer._elementsById[ relationshipId ] = relationship;
    }
  }

  const hostConnexionId = nextConnectionId(view);

  const registry = viewer.get('elementRegistry');
  const modeling = viewer.get('modeling');

  const sourceShape = registry.get(sourceNode.id);
  const targetShape = registry.get(targetNode.id);

  const connection = modeling.connect(sourceShape, targetShape, {
    type: translated.archimateType,
    relationshipRef: relationship,
    ...(waypoints ? { waypoints } : {})
  });

  connection.businessObject.hostConnexionId = hostConnexionId;
  connection.businessObject.hostKey = objet.cle;

  // the generic connection updater rewrote the relationship from the
  // drawn connection: restore what the host object says
  relationship.name = translated.name;
  Object.assign(relationship, translated.attributes);

  return connection;
}

/**
 * Places a generic element (mock-up): a node of the given type,
 * attached to no object, with its own concept (view-only; never calls
 * the host).
 */
export function placeGeneric(
    context: PlacementContext,
    position: { x: number, y: number },
    generique: Generic,
    options: NodeOptions = {}
): any {

  const { viewer, vue, view } = context;

  const moddle = viewer._moddle;
  const hostNodeId = nextNodeId(view);

  const concept = genericConcept(context, genericIdOf(vue.id, hostNodeId), {
    type: generique.archimate,
    name: generique.nom || ''
  });

  const node = moddle.create('archimate:Node', {
    id: `n-${ vue.id }-${ hostNodeId }`,
    type: 'Element',
    elementRef: concept
  });

  node.hostNodeId = hostNodeId;
  node.hostGeneric = { type: generique.type, archimate: generique.archimate };

  // the legend marks of a pasted generic element (ticket 2095cf26)
  if (generique.legende && generique.legende.length) {
    node.uaLegende = [ ...generique.legende ];
  }

  const elementFactory = viewer.get('elementFactory');
  const modeling = viewer.get('modeling');
  const canvas = viewer.get('canvas');

  const shape = elementFactory.createShape({
    type: generique.archimate,
    businessObject: node,
    ...(options.size || { width: 120, height: 55 })
  });

  shape.name = concept.name;
  shape.newElementRef = concept;

  return createNode(modeling, canvas, shape, position, options);
}

/**
 * Draws a link drawn only (mock-up) between two placed nodes: a
 * relation type, no relation object (view-only; never in the new
 * relations).
 */
export function placeGenericLink(
    context: PlacementContext,
    sourceShape: any,
    targetShape: any,
    generique: Generic
): any {

  const { viewer, vue, view } = context;

  const hostConnexionId = nextConnectionId(view);

  const relationship = genericConcept(context, genericIdOf(vue.id, hostConnexionId), {
    type: generique.archimate,
    name: generique.nom || '',
    source: sourceShape.businessObject.elementRef,
    target: targetShape.businessObject.elementRef
  }, true);

  const modeling = viewer.get('modeling');

  const connection = modeling.connect(sourceShape, targetShape, {
    type: generique.archimate,
    relationshipRef: relationship
  });

  connection.businessObject.hostConnexionId = hostConnexionId;
  connection.businessObject.hostGeneric = {
    type: generique.type,
    archimate: generique.archimate
  };

  // the generic connection updater rewrote the relationship from the
  // drawn connection: restore its name
  relationship.name = generique.nom || '';

  return connection;
}

/** The concept of a generic element or link, added to the model. */
function genericConcept(
    context: PlacementContext,
    id: string,
    attrs: Record<string, unknown>,
    relationship = false
): any {

  const { viewer, view } = context;

  const existing = viewer._elementsById && viewer._elementsById[ id ];

  if (existing) {
    Object.assign(existing, attrs);
    return existing;
  }

  const concept = viewer._moddle.create(
    relationship ? 'archimate:Relationship' : 'archimate:BaseElement', { id, ...attrs });

  const model = view.$parent.$parent.$parent; // view < diagrams < views < model
  const container = relationship ? model.relationshipsNode : model.elementsNode;

  container.get(relationship ? 'relationships' : 'baseElements').push(concept);
  concept.$parent = container;

  if (viewer._elementsById) {
    viewer._elementsById[ id ] = concept;
  }

  return concept;
}

/** Places a note (view-only; never calls the host). */
export function placeNote(
    context: PlacementContext,
    position: { x: number, y: number },
    texte = '',
    options: NodeOptions = {},
    couleur?: string
): any {

  return placeViewOnly(context, position, { note: texte, couleur }, 'Label', {
    size: { width: 150, height: 70 },
    ...options
  });
}

/** Places a group frame (view-only; never calls the host). */
export function placeFrame(
    context: PlacementContext,
    position: { x: number, y: number },
    libelle = 'Cadre',
    options: NodeOptions = {}
): any {

  return placeViewOnly(context, position, { cadre: libelle }, 'Container', {
    size: { width: 300, height: 200 },
    ...options
  });
}

function createNode(
    modeling: any,
    canvas: any,
    shape: any,
    position: { x: number, y: number },
    options: NodeOptions
): any {

  return options.host
    ? modeling.createShape(shape, position, options.host, { attach: true })
    : modeling.createShape(shape, position, canvas.getRootElement());
}

function placeViewOnly(
    context: PlacementContext,
    position: { x: number, y: number },
    attributes: { note?: string, cadre?: string, couleur?: string },
    type: string,
    options: NodeOptions
): any {

  const { viewer, vue, view } = context;

  const moddle = viewer._moddle;
  const hostNodeId = nextNodeId(view);

  const node = moddle.create('archimate:Node', {
    id: `n-${ vue.id }-${ hostNodeId }`,
    type,
    label: attributes.note !== undefined ? attributes.note : attributes.cadre
  });

  node.hostNodeId = hostNodeId;

  // the background of a pasted note (ticket 9efd3582)
  if (attributes.couleur !== undefined) {
    node.uaNoteColor = attributes.couleur;
  }

  const elementFactory = viewer.get('elementFactory');
  const modeling = viewer.get('modeling');
  const canvas = viewer.get('canvas');

  const shape = elementFactory.createShape({
    type,
    businessObject: node,
    ...options.size
  });

  return createNode(modeling, canvas, shape, position, options);
}
