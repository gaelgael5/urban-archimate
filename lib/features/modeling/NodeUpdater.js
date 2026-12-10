import inherits from 'inherits-browser';

import {
  is,
} from '../../util/ModelUtil';

import { logger } from "../../util/Logger";

import { ARCHIMATE_NODE, ARCHIMATE_VIEW } from '../../metamodel/Concept';

import { remove as collectionRemove } from 'diagram-js/lib/util/Collections';

import CommandInterceptor from 'diagram-js/lib/command/CommandInterceptor';

/**
 * A handler responsible for updating the underlying XML once changes on the diagram happen
 */
export default function NodeUpdater(eventBus, archimateFactory, modeling, canvas) {

  CommandInterceptor.call(this, eventBus);

  this._modeling = modeling;
  this._archimateFactory = archimateFactory;
  this._canvas = canvas;

  var self = this;

  // update root /////////////////////////////////////////////////////////
  function updateRoot(event) {
    logger.log('updateRoot(event)');
    logger.log(event);

   /* var context = event.context,
        oldRoot = context.oldRoot,
        children = oldRoot.children;

    forEach(children, function(child) {
      if (is(child, ARCHIMATE_ELEMENT)) {
        self.updateParent(child);
      }
    });*/
  }

  this.executed([
    'canvas.updateRoot'
  ], updateRoot);

  this.reverted([
    'canvas.updateRoot'
  ], updateRoot);

  // end update root /////////////////////////////////////////////////////////

 
  // update bounds /////////////////////////////////////////////////////////
  function updateBounds(context) {
    var shape = context.shape;

    // exclude labels because they're handled separately during shape.changed
    if (shape.type === 'label') {
      return;
    }

    self.updateBounds(shape);
  }

  this.executed([
    'shape.move',
    'shape.create',
    'shape.resize'
  ], ifNode(function(event) {
    updateBounds(event.context);
  }));

  this.reverted([
    'shape.move',
    'shape.create',
    'shape.resize'
  ], ifNode(function(event) {
    updateBounds(event.context);
  }));

  // end update bounds /////////////////////////////////////////////////////////

  // create style and elementRef node //////////////////////////////////////////////////////
  function createElementRef(context) {

    self.createElementRef(context.shape);
  }

  function createStyle(context) {

    self.createStyle(context.shape);
  }

  this.postExecute([
    'shape.create',
  ], ifNode(function(event) {
    createStyle(event.context);
    createElementRef(event.context);
  }));

  // end create style and elementRef node /////////////////////////////////////////////////////////

  // update semantic parent (view.viewElements / parent node.nodes) ///////////////////////////////
  //
  // the archimate:Node view element must live in the semantic tree of the
  // view, otherwise newly created shapes are lost on save (saveXML)

  this.executed([ 'shape.create' ], ifNode(function(event) {
    self.addToSemanticParent(event.context.shape);
  }));

  this.reverted([ 'shape.create' ], ifNode(function(event) {
    self.removeFromSemanticParent(event.context.shape);
  }));

  this.executed([ 'shape.delete' ], ifNode(function(event) {
    self.removeFromSemanticParent(event.context.shape, event.context.oldParent);
  }));

  this.reverted([ 'shape.delete' ], ifNode(function(event) {
    self.addToSemanticParent(event.context.shape);
  }));

  this.executed([ 'shape.move' ], ifNode(function(event) {
    var context = event.context,
        shape = context.shape,
        oldParent = context.oldParent;

    if (oldParent && shape.parent && oldParent !== shape.parent) {
      self.removeFromSemanticParent(shape, oldParent);
      self.addToSemanticParent(shape);
    }
  }));

  this.reverted([ 'shape.move' ], ifNode(function(event) {
    var context = event.context,
        shape = context.shape,
        oldParent = context.oldParent;

    if (oldParent && shape.parent && oldParent !== shape.parent) {
      self.removeFromSemanticParent(shape, oldParent);
      self.addToSemanticParent(shape);
    }
  }));

  // end update semantic parent ///////////////////////////////////////////////////////////////////

  // Handle labels separately. This is necessary, because the label bounds have to be updated
  // every time its shape changes, not only on move, create and resize.
  eventBus.on('shape.changed', function(event) {
    var element = event.element;

    // a connection label keeps its geometry on the view connection
    // (uaLabels), not as moddle bounds
    if (element.type === 'label' && element.uaRang === undefined) {
      self.updateBounds(element);
    }
  });

}

inherits(NodeUpdater, CommandInterceptor);

NodeUpdater.$inject = [
  'eventBus',
  'archimateFactory',
  'modeling',
  'canvas'
];

// implementation //////////////////////

NodeUpdater.prototype.updateBounds = function(shape) {

  var node = shape.businessObject;

  node.x = shape.x;
  node.y = shape.y;
  node.h = shape.height;
  node.w = shape.width;

};

NodeUpdater.prototype.createStyle = function(shape) {
  logger.log('create style for node');
  logger.log(shape);

  var modeling = this._modeling;
  modeling.updateStyle(shape);

};

NodeUpdater.prototype.createElementRef =  function(shape) {
  logger.log('create elementRef for node');
  logger.log(shape);

  var newElementRef = shape.newElementRef;
  if (shape.event) {
    delete shape.event;
  }
  if (shape.newElementRef) {
    delete shape.newElementRef;
  }

  var modeling = this._modeling;
  modeling.replaceElementRef(shape, newElementRef);

};

NodeUpdater.prototype.addToSemanticParent = function(shape) {

  var node = shape.businessObject,
      parent = shape.parent,
      parentBo = parent && parent.businessObject;

  // a node attached to a host node is semantically nested in it
  if (shape.host && is(shape.host.businessObject, ARCHIMATE_NODE)) {
    parentBo = shape.host.businessObject;
  }

  if (!parentBo) {
    return;
  }

  var collection;

  if (is(parentBo, ARCHIMATE_VIEW)) {
    collection = parentBo.get('viewElements');
  } else if (is(parentBo, ARCHIMATE_NODE)) {
    collection = parentBo.get('nodes');
  } else {
    return;
  }

  if (collection.indexOf(node) === -1) {
    collection.push(node);
  }

  node.$parent = parentBo;
};

NodeUpdater.prototype.removeFromSemanticParent = function(shape, oldParent) {

  var node = shape.businessObject,
      parent = oldParent || shape.parent,
      parentBo = parent && parent.businessObject;

  // a nested node lives in its parent node's `nodes` collection, not
  // in the view: trust the semantic parent first
  if (node.$parent && node.$parent !== (parentBo || null)) {
    parentBo = node.$parent;
  }

  if (!parentBo) {
    return;
  }

  if (is(parentBo, ARCHIMATE_VIEW)) {
    collectionRemove(parentBo.get('viewElements'), node);
  } else if (is(parentBo, ARCHIMATE_NODE)) {
    collectionRemove(parentBo.get('nodes'), node);
  }

  if (node.$parent === parentBo) {
    node.$parent = null;
  }
};

// helpers //////////////////////

/**
 * Make sure the event listener is only called
 * if the touched element is an Archimate Node element.
 *
 * @param  {Function} fn
 * @return {Function} guarded function
 */
function ifNode(fn) {

  return function(event) {
    logger.log(event);
    var element = event.context.shape;

    if (element && is(element.businessObject, ARCHIMATE_NODE)) {
      fn(event);
    }
  };
}
