/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Editing surface of the component:
 *
 * - a minimal context pad: start a connection, remove from the view
 *   (the object itself is never deleted — it belongs to the host);
 * - the connect gesture is intercepted: the relation types between
 *   two objects come from the host (allowedRelations delegate), the
 *   component holds no relationship table;
 * - reconnecting a relation to another object is refused (anchors and
 *   waypoints move freely along the same objects).
 */

import inherits from 'inherits-browser';

import ContextPadModule from 'diagram-js/lib/features/context-pad/index.js';
import RuleProvider from 'diagram-js/lib/features/rules/RuleProvider.js';
import CommandInterceptor from 'diagram-js/lib/command/CommandInterceptor.js';

import {
  hasPrimaryModifier,
  isPrimaryButton
} from 'diagram-js/lib/util/Mouse.js';

import {
  LARGEUR_MAX,
  LARGEUR_MIN,
  measureLabel,
  midpointAt,
  writeLabelGeometry
} from './connection-labels.ts';

import { syncConnectionEnds } from './connection-ends.ts';

/** Set by the editor facade: receives (sourceShape, targetShape). */
export interface ConnectRequestHandler {
  (source: any, target: any): void;
}

function UaContextPadProvider(
    this: any,
    contextPad: any,
    connect: any,
    modeling: any,
    translate: any
) {
  this._connect = connect;
  this._modeling = modeling;
  this._translate = translate;

  contextPad.registerProvider(this);
}

UaContextPadProvider.$inject = [
  'contextPad',
  'connect',
  'modeling',
  'translate'
];

UaContextPadProvider.prototype.getContextPadEntries = function(element: any) {
  const connect = this._connect;
  const modeling = this._modeling;
  const translate = this._translate;

  const entries: Record<string, unknown> = {};

  const businessObject = element.businessObject || {};

  // an object of the host, or a generic element (mock-up)
  const isLinkableNode = (businessObject.hostKey !== undefined ||
    businessObject.hostGeneric !== undefined) &&
    businessObject.hostConnexionId === undefined;

  if (isLinkableNode) {
    entries[ 'connect' ] = {
      group: 'edit',
      className: 'ua-pad-relier',
      title: translate('Relier à un autre objet'),
      action: {
        click: (event: any) => connect.start(event, element),
        dragstart: (event: any) => connect.start(event, element)
      }
    };
  }

  if (element.type !== 'root' && element.type !== 'label') {
    entries[ 'remove' ] = {
      group: 'edit',
      className: 'ua-pad-retirer',
      title: translate('Retirer de la vue'),
      action: {
        click: () => modeling.removeElements([ element ])
      }
    };
  }

  return entries;
};

/**
 * Intercepts the end of the connect gesture between two host objects (or
 * generic elements):
 * the default behavior (free relation creation) is preempted and the
 * request is handed to the editor facade, which asks the host.
 */
function UaConnectBehavior(this: any, eventBus: any) {
  this._handler = null;

  // priority above the default connect.end listener (1000)
  eventBus.on('connect.end', 1250, (event: any) => {
    const context = event.context,
        source = context.source,
        target = context.target;

    if (!context.canExecute || !source || !target) {
      return;
    }

    // an object of the host or a generic element, at each end
    const isLinkableNode = (shape: any) => {
      const businessObject = shape.businessObject;

      return !!businessObject &&
        (businessObject.hostKey !== undefined || businessObject.hostGeneric !== undefined) &&
        businessObject.hostConnexionId === undefined;
    };

    if (isLinkableNode(source) && isLinkableNode(target) && this._handler) {
      this._handler(source, target);

      // preempt the default free connection creation
      return false;
    }

    // anything else (notes, frames, ...) keeps the default behavior
  });
}

UaConnectBehavior.$inject = [ 'eventBus' ];

UaConnectBehavior.prototype.setHandler = function(handler: ConnectRequestHandler) {
  this._handler = handler;
};

/**
 * The relationship rules come from the host: without its agreement a
 * relation cannot be rerouted to another object. Moving anchors and
 * waypoints along the same objects stays free.
 */
function UaReconnectRule(this: any, eventBus: any) {
  (RuleProvider as any).call(this, eventBus);
}

inherits(UaReconnectRule, RuleProvider as any);

UaReconnectRule.prototype.init = function(this: any) {
  // higher priority than ArchimateRules' own rule
  this.addRule('connection.reconnect', 2000, (context: any) => {
    const connection = context.connection,
        source = context.source,
        target = context.target;

    if (!connection || !connection.businessObject) {
      return;
    }

    // a host relation keeps its two objects; a link drawn only too (its
    // type was allowed for these two ends)
    if (connection.businessObject.hostKey !== undefined ||
        connection.businessObject.hostGeneric !== undefined) {
      const sameSource = connection.source &&
        source &&
        connection.source.businessObject === source.businessObject;
      const sameTarget = connection.target &&
        target &&
        connection.target.businessObject === target.businessObject;

      return sameSource && sameTarget ? { type: connection.type } : false;
    }
  });
};

UaReconnectRule.$inject = [ 'eventBus' ];

/**
 * Keeps the stored geometry of connection labels (uaLabels on the
 * moddle view connection) in step with the drawing:
 *
 * - re-routing a line, or moving one of its ends, carries the labels
 *   of rank >= 1 along (the engine's own LabelBehavior already moves
 *   the first label);
 * - once a whole change is done (undo and redo included), every label
 *   moved or resized, and every label of a line changed, is written
 *   relative to its line as drawn now ({position, dx, dy} and its
 *   width; nothing at its default place and width).
 *
 * Only the end of the change is read: moving a group (blocks, lines
 * and labels together) moves the labels BEFORE their lines, so a
 * label read at its own move is measured against a line that has not
 * moved yet, and the save puts it off by the whole move.
 */
function UaLabelGeometryBehavior(this: any, eventBus: any, modeling: any) {
  (CommandInterceptor as any).call(this, eventBus);

  this.postExecuted(
    [ 'connection.layout', 'connection.updateWaypoints' ],
    (event: any) => {
      const context = event.context;
      const connection = context.connection;
      const oldWaypoints = context.oldWaypoints;
      const newWaypoints = context.newWaypoints || connection.waypoints;

      if (!connection || !oldWaypoints || !newWaypoints) {
        return;
      }

      const avant = midpointAt(oldWaypoints);
      const apres = midpointAt(newWaypoints);
      const delta = { x: apres.x - avant.x, y: apres.y - avant.y };

      if (!delta.x && !delta.y) {
        return;
      }

      for (const label of connection.labels || []) {
        if (label.uaRang !== undefined && label.uaRang > 0 && label.parent) {
          modeling.moveShape(label, delta);
        }
      }
    });

  eventBus.on('elements.changed', (event: any) => {
    const labels = new Set<any>();

    for (const element of event.elements || []) {
      if (element.labelTarget && element.uaRang !== undefined) {
        labels.add(element);
      } else if (element.waypoints) {
        for (const label of element.labels || []) {
          if (label.uaRang !== undefined) {
            labels.add(label);
          }
        }
      }
    }

    for (const label of labels) {
      // a label removed (with its line, or by an undo) stores nothing
      if (label.parent && label.labelTarget && label.labelTarget.waypoints) {
        writeLabelGeometry(label.labelTarget, label);
      }
    }
  });
}

inherits(UaLabelGeometryBehavior, CommandInterceptor as any);

UaLabelGeometryBehavior.$inject = [ 'eventBus', 'modeling' ];

/**
 * Resizing a connection label by hand adjusts its WIDTH: the text
 * wraps again at the new width and the height follows it. The width
 * is clamped to 40..600 and stored with the label's geometry
 * (`uaLabels[rang].largeur`, written by the shared sync on
 * shape.resize); back at its default width, nothing stays stored.
 */
function UaLabelResizeBehavior(
    this: any, eventBus: any, textRenderer: any) {
  (CommandInterceptor as any).call(this, eventBus);

  // floor for the live drag (diagram-js honors minDimensions)
  eventBus.on('resize.start', 1500, (event: any) => {
    const shape = event.context.shape;

    if (shape && shape.uaRang !== undefined) {
      event.context.minDimensions = { width: LARGEUR_MIN, height: 10 };
    }
  });

  // the command applies the FINAL bounds (clamped width, measured
  // height), so undo and redo replay them exactly
  this.preExecute([ 'shape.resize' ], (event: any) => {
    const context = event.context;
    const shape = context.shape;

    if (!shape || shape.uaRang === undefined || !context.newBounds) {
      return;
    }

    const largeur = Math.min(
      Math.max(Math.round(context.newBounds.width), LARGEUR_MIN),
      LARGEUR_MAX);

    const mesure = measureLabel(
      textRenderer, shape.name || '', !!shape.uaFond, largeur);

    context.newBounds = {
      x: Math.round(context.newBounds.x),
      y: Math.round(context.newBounds.y),
      width: mesure.width,
      height: mesure.height
    };
  });
}

inherits(UaLabelResizeBehavior, CommandInterceptor as any);

UaLabelResizeBehavior.$inject = [ 'eventBus', 'textRenderer' ];

/**
 * Ctrl + click (Cmd + click on macOS) adds an element to the
 * selection or removes it, like Shift + click. diagram-js only
 * listens to the Shift modifier, so this runs ahead of its
 * SelectionBehavior (priority 1500 > default 1000) and stops the
 * event once handled. Ctrl + drag and the lasso keep their behavior:
 * a drag never ends in an `element.click`.
 */
function UaPrimaryClickSelection(
    this: any, eventBus: any, selection: any, canvas: any) {

  eventBus.on('element.click', 1500, (event: any) => {
    if (!isPrimaryButton(event) || !hasPrimaryModifier(event)) {
      return;
    }

    const element = event.element;

    // a Ctrl + click on the view background keeps the default
    // behavior (plain click: the selection empties)
    if (!element || element === canvas.getRootElement()) {
      return;
    }

    if (selection.isSelected(element)) {
      selection.deselect(element);
    } else {
      selection.select(element, true);
    }

    event.stopPropagation();
  });
}

UaPrimaryClickSelection.$inject = [ 'eventBus', 'selection', 'canvas' ];

/**
 * Keeps the ends placed by hand (`uaEnds` of the moddle connection,
 * written by the save) in step with the drawing. Read once a whole
 * change is done — undo and redo included — so the blocks and the
 * lines are both in their final place.
 */
function UaConnectionEndsBehavior(this: any, eventBus: any) {
  eventBus.on('elements.changed', (event: any) => {
    for (const element of event.elements || []) {
      if (element.waypoints) {
        syncConnectionEnds(element);
      }
    }
  });
}

UaConnectionEndsBehavior.$inject = [ 'eventBus' ];

/**
 * The lasso is drawn with Shift + drag only. The lasso module also
 * brings the « lassoTool » editor action, which the legacy keyboard
 * bindings put on the L key: it arms a lasso that follows the pointer
 * until the next click. Removed before the bindings are read
 * (`editorActions.init`, ahead of their low priority), so L keeps
 * doing nothing, as before the lasso was loaded.
 */
function UaLassoKeyRemoval(this: any, eventBus: any) {
  eventBus.on('editorActions.init', (event: any) => {
    const editorActions = event.editorActions;

    if (editorActions.isRegistered('lassoTool')) {
      editorActions.unregister('lassoTool');
    }
  });
}

UaLassoKeyRemoval.$inject = [ 'eventBus' ];

export default {
  __depends__: [ ContextPadModule ],
  __init__: [
    'uaContextPadProvider', 'uaConnectBehavior', 'uaReconnectRule',
    'uaLabelGeometryBehavior', 'uaLabelResizeBehavior',
    'uaPrimaryClickSelection', 'uaConnectionEndsBehavior', 'uaLassoKeyRemoval'
  ],
  uaContextPadProvider: [ 'type', UaContextPadProvider ],
  uaConnectBehavior: [ 'type', UaConnectBehavior ],
  uaReconnectRule: [ 'type', UaReconnectRule ],
  uaLabelGeometryBehavior: [ 'type', UaLabelGeometryBehavior ],
  uaLabelResizeBehavior: [ 'type', UaLabelResizeBehavior ],
  uaPrimaryClickSelection: [ 'type', UaPrimaryClickSelection ],
  uaConnectionEndsBehavior: [ 'type', UaConnectionEndsBehavior ],
  uaLassoKeyRemoval: [ 'type', UaLassoKeyRemoval ]
};
