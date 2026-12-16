import inherits from 'inherits-browser';

import { notationPalette } from '../util/ColorUtil';
import {
  isObject,
  assign
} from 'min-dash';

import {
  query as domQuery
} from 'min-dom';

import {
  append as svgAppend,
  attr as svgAttr,
  create as svgCreate,
  classes as svgClasses
} from 'tiny-svg';

import BaseRenderer from 'diagram-js/lib/draw/BaseRenderer';

import {
  getLabel
} from '../features/label-editing/LabelUtil';

import {
  is,
  isAny,
  getPictoRef,
  getFigureRef,
  NOTE,
  CONTAINER,
  JUNCTION_AND,
  JUNCTION_OR,
} from '../util/ModelUtil';

import { ARCHIMATE_CONNECTION, ARCHIMATE_NODE } from '../metamodel/Concept';

import {
  getRectPath,
  BORDER_ASPECT_MAP,
} from './ArchimateRendererUtil';

import { Ids } from 'ids';

var RENDERER_IDS = new Ids();

import { logger } from "../util/Logger";
import { createLine } from 'diagram-js/lib/util/RenderUtil';
import { RELATIONSHIP_ACCESS_READ, RELATIONSHIP_ACCESS_READWRITE, RELATIONSHIP_ACCESS_WRITE } from '../metamodel/Concept';

/** Dashes of the border of a generic element (mock-up). */
const GENERIC_DASH = '6,3';

/** Mark written in a generic element. */
const GENERIC_MARK = 'maquette';

/**
 * A generic element (mock-up): a node drawn with a type, attached to no
 * object of the host (`hostGeneric` on its view element).
 */
export function isGeneric(element) {
  return !!(element && element.businessObject && element.businessObject.hostGeneric);
}

/** A color as id characters: letters, digits, '-', and '_' + char code. */
function idSafe(color) {
  return String(color).replace(/[^0-9a-zA-Z-]/g, function(char) {
    return '_' + char.charCodeAt(0).toString(16);
  });
}

export const DEFAULT_NOTE_COLOR_RGBA = {r: '255', g: '255', b: '255', a: '100'};

// stroke, text and blank colors come from the notation palette (inside
// ArchimateRenderer)
const DEFAULT_STROKE_WIDTH = 1,
  DEFAULT_FILL_COLOR = 'grey',
  // border of an element block and width of its layer band
  NODE_STROKE_WIDTH = 1.2,
  LAYER_BAND_WIDTH = 4;

export default function ArchimateRenderer(
    config, eventBus, styles, pathMap,
    canvas, textRenderer, notationConfig, relationStyleConfig,
    decorationsConfig, priority) {

  BaseRenderer.call(this, eventBus, priority);

  // colors of the notation strokes, labels and hollow marks: the theme
  // notation palette
  var notation = notationPalette(notationConfig);
  var DEFAULT_STROKE_COLOR = notation.relation,
    DEFAULT_TEXT_COLOR = notation.texte,
    DEFAULT_LINE_COLOR = notation.trait,
    DEFAULT_BLANK_COLOR = notation.fond,
    ERROR_TEXT_COLOR = notation.erreur;

  var computeStyle = styles.computeStyle;

  // markers //////////

  var markers = {};

  // the type of each marker, by id (how far a wide line stops before it)
  var markerTypes = {};

  var rendererId = RENDERER_IDS.next();

  // The color goes into an element id, which must stay a valid CSS
  // selector: diagram-js looks the marker up with `marker#<id>` to draw
  // the preview of a dragged connection, and a '#' (or the parentheses
  // of rgb()) made that lookup throw, so no selection holding a
  // relationship could be moved. Letters, digits and '-' are kept,
  // anything else becomes '_' plus its char code (no two colors meet).
  //
  // On a line the host made wider (setRelationStyles), the arrowhead
  // grows with it, keeping its shape: (width + 2) / 3 its size, twice
  // at 4 px; and the line stops inside it (see markerRetreat). One
  // marker per type, color and width.
  function marker(type, color, connection) {
    var width = lineWidth(connection);

    var id = type + '-' + idSafe(color) +
      (width > DEFAULT_STROKE_WIDTH ? '-w' + idSafe(String(width)) : '') +
      '-' + rendererId;

    if (!markers[id]) {
      createMarker(id, type, color, width);
      markerTypes[id] = type;
    }

    return 'url(#' + id + ')';
  }

  // How far a wide line stops before the tip of a marker, in widths of
  // the line: its square end would stick out of a pointed mark
  // (triangle, diamond, dot); an open arrow is half drawn over it
  var MARKER_RETREAT = {
    'opened-start': 0.5,
    'opened-end': 0.5,
    'half-opened-end': 0.5
  };

  /** That distance in px, for a line width: 0 in the notation. */
  function markerRetreat(type, width) {
    if (!(width > DEFAULT_STROKE_WIDTH)) {
      return 0;
    }

    return width * (type in MARKER_RETREAT ? MARKER_RETREAT[type] : 1);
  }

  function addMarker(id, options) {
    var attrs = assign({
      strokeWidth: DEFAULT_STROKE_WIDTH,
      strokeLinecap: 'round',
      strokeDasharray: 'none'
    }, options.attrs);

    var ref = options.ref || { x: 0, y: 0 };

    var scale = options.scale || 1;

    // a wide line: a bigger mark, moved out by the distance the line
    // stops before it (in units of the view box), so that its tip stays
    // on the end of the connection
    var width = options.width || DEFAULT_STROKE_WIDTH;
    var size = width > DEFAULT_STROKE_WIDTH ? (width + 2) / 3 : 1;
    var shift = markerRetreat(options.type, width) / (scale * size);

    ref = {
      x: /-start$/.test(options.type) ? ref.x + shift : ref.x - shift,
      y: ref.y
    };

    // fix for safari / chrome / firefox bug not correctly
    // resetting stroke dash array
    if (attrs.strokeDasharray === 'none') {
      attrs.strokeDasharray = [ 10000, 1 ];
    }

    var marker = svgCreate('marker');

    svgAttr(options.element, attrs);

    svgAppend(marker, options.element);

    // arrowheads keep their size when a selected line is drawn bold:
    // sized in drawing units (identical to `strokeWidth` units, every
    // connection being drawn with DEFAULT_STROKE_WIDTH = 1)
    svgAttr(marker, {
      id: id,
      markerUnits: 'userSpaceOnUse',
      viewBox: '0 0 20 20',
      refX: ref.x,
      refY: ref.y,
      markerWidth: 20 * scale * size,
      markerHeight: 20 * scale * size,
      orient: 'auto'
    });

    var defs = domQuery('defs', canvas._svg);

    if (!defs) {
      defs = svgCreate('defs');
      svgAppend(canvas._svg, defs);
    }

    svgAppend(defs, marker);

    markers[id] = marker;
  }

  function createMarker(id, type, color, width) {

    function addMarkerSized(markerId, options) {
      addMarker(markerId, assign({ type: type, width: width }, options));
    }

    if (type === 'diamond-filled-start') {
      var associationStart = svgCreate('path');
      svgAttr(associationStart, { d: 'M 10 5 L 0 10 L 10 15 L 20 10 Z' });

      addMarkerSized(id, {
        element: associationStart,
        attrs: {
          fill: color,
          stroke: color,
          strokeWidth: 1.5
        },
        ref: { x: -1, y: 10 },
        scale: 0.9
      });
    } else if (type === 'diamond-blank-start') {
      associationStart = svgCreate('path');
      svgAttr(associationStart, { d: 'M 10 5 L 0 10 L 10 15 L 20 10 Z' }); //M 11 5 L 1 10 L 11 15 L 21 10 Z

      addMarkerSized(id, {
        element: associationStart,
        attrs: {
          fill: DEFAULT_BLANK_COLOR,
          stroke: color,
          strokeWidth: 1.5
        },
        ref: { x: -1, y: 10 },
        scale: 0.9
      });
    } else if (type === 'opened-start') {
      associationStart = svgCreate('path');
      svgAttr(associationStart, { d: 'M 11 5 L 1 10 L 11 15' });

      addMarkerSized(id, {
        element: associationStart,
        attrs: {
          fill: 'none',
          stroke: color,
          strokeWidth: 1.5
        },
        ref: { x: 0, y: 10 },
        scale: 0.9
      });
    } else if (type === 'opened-end') {
      var openedEnd = svgCreate('path');
      svgAttr(openedEnd, { d: 'M 1 5 L 11 10 L 1 15' });

      addMarkerSized(id, {
        element: openedEnd,
        attrs: {
          fill: 'none',
          stroke: color,
          strokeWidth: 1.5
        },
        ref: { x: 12, y: 10 },
        scale: 0.9
      });
    } else if (type === 'half-opened-end') {
      openedEnd = svgCreate('path');
      svgAttr(openedEnd, { d: 'M 1 5 L 11 10' });

      addMarkerSized(id, {
        element: openedEnd,
        attrs: {
          fill: 'none',
          stroke: color,
          strokeWidth: 1.5
        },
        ref: { x: 12, y: 10 },
        scale: 0.9
      });
    } else if (type === 'closed-filled-end') {
      var closedFilledEnd = svgCreate('path');
      svgAttr(closedFilledEnd, { d: 'M 1 5 L 11 10 L 1 15 Z' }); // larger arrowhead { d: 'M 1 3 L 11 10 L 1 17' });

      addMarkerSized(id, {
        element: closedFilledEnd,
        attrs: {
          fill: color,
          stroke: 'none'
        },
        ref: { x: 11, y: 10 },
        scale: 1
      });
    } else if (type === 'closed-blank-end') {
      var closedBlankEnd = svgCreate('path');
      svgAttr(closedBlankEnd, { d: 'M 1 5 L 11 10 L 1 15 Z' });

      addMarkerSized(id, {
        element: closedBlankEnd,
        attrs: {
          fill: DEFAULT_BLANK_COLOR,
          stroke: color,
        },
        ref: { x: 11, y: 10 },
        scale: 1
      });
    } else if (type === 'dot-start') {
      var dotEnd = svgCreate('circle');
      svgAttr(dotEnd, { cx: 3, cy: 3, r: 3 });

      addMarkerSized(id, {
        element: dotEnd,
        attrs: {
          fill: color,
          stroke: 'none'
        },
        ref: { x: 0, y: 3 },
        scale: 1
      });
    }
  }

  function drawCircle(parentGfx, width, height, offset, attrs) {

    if (isObject(offset)) {
      attrs = offset;
      offset = 0;
    }

    offset = offset || 0;

    attrs = computeStyle(attrs, {
      stroke: DEFAULT_STROKE_COLOR,
      strokeWidth: DEFAULT_STROKE_WIDTH,
      fill: DEFAULT_FILL_COLOR
    });

    if (attrs.fill === 'none') {
      delete attrs.fillOpacity;
    }

    var cx = width / 2,
        cy = height / 2;

    var circle = svgCreate('circle');
    svgAttr(circle, {
      cx: cx,
      cy: cy,
      r: Math.round((width + height) / 4 - offset)
    });
    svgAttr(circle, attrs);

    svgAppend(parentGfx, circle);

    return circle;
  }

  function drawRect(parentGfx, width, height, r, offset, attrs) {

    if (isObject(offset)) {
      attrs = offset;
      offset = 0;
    }

    offset = offset || 0;

    attrs = computeStyle(attrs, {
      stroke: DEFAULT_STROKE_COLOR,
      strokeWidth: DEFAULT_STROKE_WIDTH,
      fill: DEFAULT_FILL_COLOR
    });

    var rect = svgCreate('rect');
    svgAttr(rect, {
      x: offset,
      y: offset,
      width: width - offset * 2,
      height: height - offset * 2,
      rx: r,
      ry: r
    });
    svgAttr(rect, attrs);

    svgAppend(parentGfx, rect);

    return rect;
  }

  function drawLine(p, waypoints, attrs) {

    var newAttrs = computeStyle(attrs, [ 'no-fill' ], {
      stroke: DEFAULT_STROKE_COLOR,
      strokeWidth: DEFAULT_STROKE_WIDTH,
      fill: DEFAULT_FILL_COLOR
    });

    var line = createLine(waypoints, newAttrs);

    svgAppend(p, line);

    return line;
  }

  function drawPath(parentGfx, d, attrs) {
    attrs = computeStyle(attrs, [ 'no-fill' ], {
      strokeWidth: DEFAULT_STROKE_WIDTH,
      stroke: DEFAULT_STROKE_COLOR
    });

    var path = svgCreate('path');
    svgAttr(path, { d: d });
    svgAttr(path, attrs);

    svgAppend(parentGfx, path);

    return path;
  }


  function renderLabel(parentGfx, label, options) {

    options = assign({
      size: {
        width: 100
      }
    }, options);

    var text = textRenderer.createText(label || '', options);

    svgClasses(text).add('djs-label');

    svgAppend(parentGfx, text);

    return text;
  }

  function renderEmbeddedLabel(parentGfx, element, align, fontWeight, fontSize, baseColor) {

    var color = baseColor || DEFAULT_TEXT_COLOR;

    var newBox = { height: element.height, width: element.width };

    // a name at the top of the block keeps clear of the type
    // pictogram drawn in the top right corner
    var padding = align === 'center-top'
      ? { top: 5, bottom: 5, left: 20, right: 20 }
      : 5;

    var text = renderLabel(parentGfx, getLabel(element), {
      box: element, //newBox,
      align: align,
      padding: padding,
      style: untranslatedStyle(element, {
        fill: textColor(element, color),
        // fontSize: fontSize // || DEFAULT_TEXT_SIZE
        // semibold, like the node titles of Ossie Studio diagrams
        fontWeight: fontWeight == 'bold' ? '700' : '600'
      }),
    });

    markInError(element, text);

    if (element.uaNonTraduit) {
      renderUntranslatedMark(parentGfx, 11, element.height - 9,
        textColor(element, color));
    }

    return text;
  }

  // « en erreur »: the host reports an object (`uaEnErreur`, set by the
  // editor on the block and on the labels that show the object name);
  // its name is drawn in the error color of the theme — only the text,
  // the stroke and the box do not change. Exports show it too.
  function textColor(element, color) {
    return element.uaEnErreur ? ERROR_TEXT_COLOR : color;
  }

  function markInError(element, text) {
    if (element.uaEnErreur && text) {
      svgClasses(text).add('ua-en-erreur');
    }
  }

  // « non traduit » (cultures): a name drawn in its original text while
  // a culture is displayed (`uaNonTraduit`) is set in italics, with a
  // small hollow ring in the text color of the theme. The render twin
  // of the exports never sets the flag: an export never shows it.
  function untranslatedStyle(element, style) {
    return element.uaNonTraduit
      ? assign({}, style, { fontStyle: 'italic' })
      : style;
  }

  function renderUntranslatedMark(parentGfx, x, y, color) {
    var mark = svgCreate('circle');

    svgAttr(mark, {
      cx: x,
      cy: y,
      r: 3,
      fill: 'none',
      stroke: color || DEFAULT_TEXT_COLOR,
      strokeWidth: 1.2,
      opacity: 0.75
    });

    svgClasses(mark).add('ua-non-traduit');

    var title = svgCreate('title');
    title.textContent = 'Non traduit';
    svgAppend(mark, title);

    svgAppend(parentGfx, mark);

    return mark;
  }

  // inset of the label background rectangle: the same values as
  // RETRAIT_FOND in src/editor/connection-labels.ts, which grows the
  // label bounds by this much when a background is configured
  var LABEL_FOND_RETRAIT = { x: 4, y: 2 };

  function renderExternalLabel(parentGfx, element) {

    var box = {
      width: 90,
      height: 30,
      x: element.width / 2 + element.x,
      y: element.height / 2 + element.y
    };
    var fitBox = true;

    // a connection label wraps its text at ITS width (resizable by
    // hand, or set by the type): the lines center inside the box,
    // so fitBox stays off
    if (element.uaRang !== undefined) {
      box = {
        width: Math.max(
          element.width - (element.uaFond ? LABEL_FOND_RETRAIT.x * 2 : 0), 10),
        height: element.height || 30
      };
      fitBox = false;
    }

    // a configured background (host data): a rectangle over the
    // whole label bounds, behind the text
    if (element.uaFond) {
      var fond = svgCreate('rect');

      svgAttr(fond, {
        x: 0,
        y: 0,
        width: element.width,
        height: element.height,
        rx: 2,
        ry: 2,
        fill: element.uaFond
      });

      svgAppend(parentGfx, fond);
    }

    var text = renderLabel(parentGfx, getLabel(element), {
      box: box,
      fitBox: fitBox,
      style: untranslatedStyle(element, assign(
        {},
        textRenderer.getExternalStyle(),
        {
          // a configured connection label can carry its own color
          // (host data); default: the notation text color. An object
          // in error shows its name in the error color
          fill: textColor(element, element.uaCouleur || DEFAULT_TEXT_COLOR)
        }
      ))
    });

    markInError(element, text);

    if (element.uaNonTraduit) {
      renderUntranslatedMark(parentGfx, -5, (element.height || 0) / 2,
        textColor(element, DEFAULT_TEXT_COLOR));
    }

    // the text lays out from the top-left corner of the label; with
    // a background, the bounds carry the inset, so the text shifts
    // by the inset to sit centered on the rectangle
    if (element.uaFond) {
      svgAttr(text, {
        transform: 'translate(' + LABEL_FOND_RETRAIT.x + ' ' +
          LABEL_FOND_RETRAIT.y + ')'
      });
    }

    return text;
  }

  // style of the relationships imposed by the host (setRelationStyles):
  // per relationship type OF THE HOST, the editor gives the pattern,
  // color and width of the line; a missing field keeps the notation.
  // Asked at every drawing, so a redraw always shows the current style;
  // never stored in the model
  // decorations asked by the host through the editor: the background
  // of a note, the legend dots of a block
  var noteColorOf = (decorationsConfig && decorationsConfig.noteColorOf) ||
    function() { return null; };

  var legendOf = (decorationsConfig && decorationsConfig.legendOf) ||
    function() { return null; };

  var relationStyleOf = (relationStyleConfig && relationStyleConfig.styleOf) ||
    function() { return null; };

  // dashes of the host patterns at width 1, scaled with the width (the
  // same as the notation's Flow and Access / Realization lines)
  var RELATION_DASHES = {
    tirets: [ 6, 3 ],
    pointilles: [ 2, 2 ]
  };

  /** The color of the line and its arrowheads: the host's, or the notation's. */
  function lineColor(connection) {
    var style = relationStyleOf(connection);

    return (style && style.couleur) || connection.style.lineColor;
  }

  /** The width of the line: the host's, or the notation's. */
  function lineWidth(connection) {
    var style = connection && relationStyleOf(connection);

    return (style && style.epaisseur) || DEFAULT_STROKE_WIDTH;
  }

  /** How far a wide line stops before a marker it points to (see marker). */
  function retreatOf(markerUrl, width) {
    var match = markerUrl && /^url\(#(.+)\)$/.exec(markerUrl);
    var type = match && markerTypes[match[1]];

    return type ? markerRetreat(type, width) : 0;
  }

  /**
   * The waypoints of a wide line, its ends pulled back along its first
   * and last segments (never past a segment's middle): drawn only, the
   * connection keeps its waypoints.
   */
  function pulledBack(waypoints, start, end) {
    var points = waypoints.map(function(point) {
      return { x: point.x, y: point.y };
    });

    function pull(from, to, distance) {
      var dx = to.x - from.x,
          dy = to.y - from.y,
          length = Math.sqrt(dx * dx + dy * dy);

      if (!distance || !length) {
        return;
      }

      var ratio = Math.min(distance / length, 0.5);

      from.x += dx * ratio;
      from.y += dy * ratio;
    }

    if (points.length > 1) {
      pull(points[0], waypoints[1], start);
      pull(points[points.length - 1], waypoints[waypoints.length - 2], end);
    }

    return points;
  }

  function renderArchimateConnection(parentGfx, connection, attrs) {
    attrs = assign({
          stroke: lineColor(connection),
          strokeLinecap: 'none', //'round',
          strokeLinejoin: 'round',
          fill: 'none'
        }, attrs);

    var style = relationStyleOf(connection);
    var epaisseur = style && style.epaisseur;

    if (epaisseur) {
      attrs.strokeWidth = epaisseur;
    }

    // the pattern: the host's, or the notation's; its dashes grow with
    // the width, so that a wide line keeps the look of its pattern
    var motif = style && style.motif;

    if (motif === 'plein') {
      delete attrs.strokeDasharray;
    } else if (motif || (epaisseur && attrs.strokeDasharray)) {
      var dashes = motif
        ? RELATION_DASHES[motif]
        : String(attrs.strokeDasharray).split(',').map(Number);

      attrs.strokeDasharray = dashes.map(function(dash) {
        return dash * (epaisseur || DEFAULT_STROKE_WIDTH);
      }).join(',');
    }

    var waypoints = connection.waypoints;

    // a wide line stops inside its arrowheads, so that its square end
    // never sticks out of their tips
    if (epaisseur > DEFAULT_STROKE_WIDTH) {
      waypoints = pulledBack(waypoints,
        retreatOf(attrs.markerStart, epaisseur),
        retreatOf(attrs.markerEnd, epaisseur));
    }

    var line = drawLine(parentGfx, waypoints, attrs);

    // the selected (or hovered) line is drawn bolder than ITS width
    // (assets/urban-archimate-ui.css)
    if (epaisseur) {
      line.style.setProperty('--epaisseur-trait', epaisseur + 'px');
    }

    return line;
  }


  function renderArchimateShape(parentGfx, shape) {
    logger.log({ parentGfx, shape });

    var elementType = shape.type,
      // the layer is drawn as a « line » color (Ossie Studio RailMap palette)
      lineColor = notation.couches.get(shape.layer),
      borderRadius = BORDER_ASPECT_MAP.get(shape.aspect);

    // a white block with a crisp border, like the diagram nodes of Ossie
    // Studio (raw-app-block / raw-graph-node)
    var attrs = {
      fill: shape.style.fillColor,
      stroke: shape.style.lineColor,
      strokeWidth: NODE_STROKE_WIDTH
    };

    var generic = isGeneric(shape);

    // a generic element (mock-up): dashed border, see renderGenericMark
    if (generic) {
      attrs.strokeDasharray = GENERIC_DASH;
    }

    var figure = drawRect(parentGfx, shape.width, shape.height, borderRadius, attrs);

    // the layer band: the left strip of the block, LAYER_BAND_WIDTH wide,
    // straight along the edge and following the rounded corners of a
    // behavior element (filled region of the rounded rectangle with x ≤ band)
    if (lineColor) {
      var band = svgCreate('path');

      svgAttr(band, {
        d: layerBandPath(shape.height, borderRadius || 0, LAYER_BAND_WIDTH),
        fill: lineColor,
        stroke: 'none'
      });
      svgClasses(band).add('ua-bande-couche');
      svgAppend(parentGfx, band);
    }

    var align = shape.style.textAlignment+'-'+shape.style.textPosition, // || 'center-middle',
      fontWeight = shape.style.fontStyle;

    renderEmbeddedLabel(parentGfx, shape, align, fontWeight);

    var pictoRef = getPictoRef(elementType);

    // an element without a pictogram still renders (shape + label)
    if (pictoRef && pathMap.pathMap[pictoRef]) {
      var pathData = pathMap.getScaledPath(pictoRef, {
        xScaleFactor: 1,
        yScaleFactor: 1,
        containerWidth: shape.width,
        containerHeight: shape.height,
        position: {
          mx: ((shape.width - 22) / shape.width),
          my: ((2) /shape.height)
        }
      });

      // the pictogram takes the line color of its layer
      drawPath(parentGfx, pathData, {
        strokeWidth: 1,
        fill: shape.style.fillColor,
        stroke: lineColor || DEFAULT_STROKE_COLOR
      });
    }

    if (generic) {
      renderGenericMark(parentGfx, shape);
    }

    renderLegendDots(parentGfx, shape);

    return figure;
  }

  // legend dots (ticket 2095cf26): the items of the legend marking the
  // element, as small round dots in its top left corner (the pictogram
  // is in the top right one, the « non traduit » ring in the bottom
  // left one), up to 4 in a 2 × 2 grid; beyond that, 3 dots and « +n ».
  // Each names its item in a tooltip; a thin rim keeps a light color
  // visible on the block. Not an element: never selected on its own.
  var LEGEND_SLOTS = [ [ 10, 9 ], [ 17.5, 9 ], [ 10, 16.5 ], [ 17.5, 16.5 ] ];

  function renderLegendDots(parentGfx, shape) {
    var items = legendOf(shape);

    if (!items || !items.length) {
      return;
    }

    var overflow = items.length > LEGEND_SLOTS.length;
    var shown = overflow ? items.slice(0, LEGEND_SLOTS.length - 1) : items;

    var group = svgCreate('g');
    svgClasses(group).add('ua-legende-pastilles');

    shown.forEach(function(item, index) {
      var dot = svgCreate('circle');

      svgAttr(dot, {
        cx: LEGEND_SLOTS[index][0],
        cy: LEGEND_SLOTS[index][1],
        r: 3,
        fill: item.couleur,
        stroke: DEFAULT_STROKE_COLOR,
        strokeWidth: 0.8
      });

      var title = svgCreate('title');
      title.textContent = item.libelle;
      svgAppend(dot, title);

      svgAppend(group, dot);
    });

    if (overflow) {
      var style = textRenderer.getDefaultStyle();
      var more = svgCreate('text');
      var slot = LEGEND_SLOTS[LEGEND_SLOTS.length - 1];

      svgAttr(more, { x: slot[0], y: slot[1] + 2.5 });

      // inline: the anchor must survive the diagram style sheets
      more.setAttribute('style',
        'font-family: ' + style.fontFamily + '; font-size: 7px; font-weight: 600; ' +
        'text-anchor: middle; fill: ' + DEFAULT_TEXT_COLOR + ';');

      more.textContent = '+' + (items.length - shown.length);

      var hidden = svgCreate('title');
      hidden.textContent = items.slice(shown.length)
        .map(function(item) { return item.libelle; }).join(', ');
      svgAppend(more, hidden);

      svgAppend(group, more);
    }

    svgAppend(parentGfx, group);
  }

  /**
   * The « maquette » mark of a generic element, bottom right inside the
   * block, in the relation color of the theme (legible on every layer
   * color): drawn in the SVG itself, so the image exports carry it too.
   */
  function renderGenericMark(parentGfx, shape) {
    var style = textRenderer.getDefaultStyle();
    var mark = svgCreate('text');

    svgAttr(mark, {
      x: shape.width - 5,
      y: shape.height - 5
    });

    // inline: the anchor must survive the diagram style sheets
    mark.setAttribute('style',
      'font-family: ' + style.fontFamily + '; font-size: 9px; ' +
      'font-style: italic; text-anchor: end; fill: ' + DEFAULT_STROKE_COLOR + ';');

    svgClasses(mark).add('ua-marque-maquette');
    mark.textContent = GENERIC_MARK;
    svgAppend(parentGfx, mark);
  }

  function renderJunction(parentGfx, shape) {

    var circle = svgCreate('circle');
    var radius = Math.min(shape.width, shape.height) / 2;

    svgAttr(circle, {
      cx: shape.width / 2,
      cy: shape.height / 2,
      r: Math.max(radius - 1, 2),
      stroke: shape.style.lineColor || DEFAULT_LINE_COLOR,
      strokeWidth: DEFAULT_STROKE_WIDTH,

      // And junction: filled; Or junction: open
      fill: shape.type === JUNCTION_OR ? DEFAULT_BLANK_COLOR : (shape.style.lineColor || DEFAULT_LINE_COLOR)
    });

    // a generic junction (mock-up): dashed circle
    if (isGeneric(shape)) {
      svgAttr(circle, { strokeDasharray: '2,2' });
    }

    svgAppend(parentGfx, circle);

    return circle;
  }

  function renderContainer(parentGfx, shape) {

    var figure = drawRect(parentGfx, shape.width, shape.height, 0, {
      stroke: shape.style.lineColor || DEFAULT_LINE_COLOR,
      strokeWidth: 1,
      strokeDasharray: '6,3',
      fill: 'none',
      pointerEvents: 'none'
    });

    renderEmbeddedLabel(
      parentGfx, shape, 'left-top', shape.style.fontStyle);

    return figure;
  }

  this.handlers = {
    'archimate:Node': function(parentGfx, shape) {

      if (shape.type === JUNCTION_AND || shape.type === JUNCTION_OR) {
        return renderJunction(parentGfx, shape);
      }

      if (shape.type === CONTAINER) {
        return renderContainer(parentGfx, shape);
      }

      if (shape.type === NOTE) {
        logger.log(shape);

        var figureRef = getFigureRef(NOTE);
  
        var pathData = pathMap.getScaledPath(figureRef, {
          xScaleFactor: 1,
          yScaleFactor: 1,
          containerWidth: shape.width,
          containerHeight: shape.height,
          position: {
            mx: 0.0,
            my: 0.0
          }
        });
  
        // a note colored from the palette (ticket 9efd3582): its hue,
        // and a dark text that stays readable on it in any theme
        var noteColor = noteColorOf(shape);

        var figure = drawPath(parentGfx, pathData, {
          strokeWidth: DEFAULT_STROKE_WIDTH,
          fill: noteColor ? noteColor.fill : shape.style.fillColor,
          stroke: shape.style.lineColor
        });
  
        var align = shape.style.textAlignment+'-'+shape.style.textPosition, // || 'left-top',
        fontWeight = shape.style.fontStyle;
  
        renderEmbeddedLabel(parentGfx, shape, align, fontWeight, undefined,
          noteColor && noteColor.text);
    
        return figure;

      } else {

        return renderArchimateShape(parentGfx, shape);
      }
    },

    'archimate:Group': function(parentGfx, element) {
      logger.log(element);

      var figure = drawRect(parentGfx, element.width, element.height, 0, {
        stroke: DEFAULT_LINE_COLOR,
        strokeWidth: 1,
        strokeDasharray: '3,3',
        fill: 'none',
        pointerEvents: 'none'
      });

      var align = element.style.textAlignment+'-'+element.style.textPosition, // || 'center-middle',
      fontWeight = element.style.fontStyle;

      renderEmbeddedLabel(parentGfx, element, align, fontWeight);

      return figure;
    },

    'label': function(parentGfx, element) {
      logger.log(element);
     
      return renderExternalLabel(parentGfx, element);
    },

    'Line': function(parentGfx, connection) {
      var attrs = {
            strokeDasharray: '9,3,3,3',//'20,5,5,5,5,5',
            // stroke: toRgbaString(BLACK_SHADOW_RGBA)
          };

      return renderArchimateConnection(parentGfx, connection, attrs);
    },

    'Access': function(parentGfx, connection) {
      var color = lineColor(connection);
      var attrs = {
            strokeDasharray: '2, 2',
          };

      if (connection.typeOption === RELATIONSHIP_ACCESS_WRITE || 
          connection.typeOption === RELATIONSHIP_ACCESS_READWRITE) {
        attrs.markerEnd = marker('opened-end', color, connection);
      }

      if (connection.typeOption === RELATIONSHIP_ACCESS_READ || 
          connection.typeOption === RELATIONSHIP_ACCESS_READWRITE) {
        attrs.markerStart = marker('opened-start', color, connection);
      }

      return renderArchimateConnection(parentGfx, connection, attrs);
    },

    'Aggregation': function(parentGfx, connection) {
      var color = lineColor(connection);
      var attrs = {
            markerStart: marker('diamond-blank-start', color, connection)
          };

      return renderArchimateConnection(parentGfx, connection, attrs);
    },

    'Assignment': function(parentGfx, connection) {
      var color = lineColor(connection);
      var attrs = {
            markerStart: marker('dot-start', color, connection),
            markerEnd: marker('closed-filled-end', color, connection)
          };

      return renderArchimateConnection(parentGfx, connection, attrs);
    },

    'Association': function(parentGfx, connection) {
      var color = lineColor(connection);
      var attrs = {};

      if (connection.typeOption) {
        attrs.markerEnd = marker('half-opened-end', color, connection);
      }

      return renderArchimateConnection(parentGfx, connection, attrs);
    },

    'Composition': function(parentGfx, connection) {
      var color = lineColor(connection);
      var attrs = {
            markerStart: marker('diamond-filled-start', color, connection)
          };

      return renderArchimateConnection(parentGfx, connection, attrs);
    },

    'Flow': function(parentGfx, connection) {
      var color = lineColor(connection);
      var attrs = {
            strokeDasharray: '6, 3',
            markerEnd: marker('closed-filled-end', color, connection)
          };

      return renderArchimateConnection(parentGfx, connection, attrs);
    },

    'Influence': function(parentGfx, connection) {
      var color = lineColor(connection);
      var attrs = {
            strokeDasharray: '6, 3',
            markerEnd: marker('opened-end', color, connection)
          };

      // TODO vbo add modifier management
      // connection.typeOption
      
      return renderArchimateConnection(parentGfx, connection, attrs);
    },

    'Realization': function(parentGfx, connection) {
      var color = lineColor(connection);
      var attrs = {
            strokeDasharray: '2, 2',
            markerEnd: marker('closed-blank-end', color, connection)
          };

      return renderArchimateConnection(parentGfx, connection, attrs);
    },

    'Serving': function(parentGfx, connection) {
      var color = lineColor(connection);
      var attrs = {
            markerEnd: marker('opened-end', color, connection)
          };

      return renderArchimateConnection(parentGfx, connection, attrs);
    },

    'Specialization': function(parentGfx, connection) {
      var color = lineColor(connection);
      var attrs = {
            markerEnd: marker('closed-blank-end', color, connection)
          };

      return renderArchimateConnection(parentGfx, connection, attrs);
    },

    'Triggering': function(parentGfx, connection) {
      var color = lineColor(connection);
      var attrs = {
            markerEnd: marker('closed-filled-end', color, connection)
          };

      return renderArchimateConnection(parentGfx, connection, attrs);
    },

  };

  // extension API, use at your own risk
  this._drawPath = drawPath;

}


inherits(ArchimateRenderer, BaseRenderer);

ArchimateRenderer.$inject = [
  'config.archimateRenderer',
  'eventBus',
  'styles',
  'pathMap',
  'canvas',
  'textRenderer',
  'config.archimateNotation',
  'config.archimateRelationStyle',
  'config.archimateDecorations'
];


ArchimateRenderer.prototype.canRender = function(element) {

  return isAny(element.businessObject, [ARCHIMATE_NODE, ARCHIMATE_CONNECTION]);
};

ArchimateRenderer.prototype.drawConnection = function(parentGfx, element) {
  var type = element.type;
  var h = this.handlers[type];

  if (!h) {
    return BaseRenderer.prototype.drawConnection.apply(this, [ parentGfx, element ]);
  } else {
    return h(parentGfx, element);
  }
};

ArchimateRenderer.prototype.drawShape = function(parentGfx, element) {
  var type;

  if (is(element.businessObject, ARCHIMATE_NODE)) {
    type = ARCHIMATE_NODE;
  } else {
    type = element.type;
  }

  var h = this.handlers[type];
  return h(parentGfx, element);
};

ArchimateRenderer.prototype.getShapePath = function(element) {

  return getRectPath(element);
};


/**
 * Outline of the layer band: the part of a rounded rectangle (left edge at
 * x = 0, corner radius `radius`) lying left of x = `width`. Its outer edge
 * is the block's own edge — straight in the middle, an arc in each corner —
 * so the band hugs the rounded corners instead of stopping short of them.
 */
export function layerBandPath(height, radius, width) {
  if (!radius) {
    return 'M ' + width + ' 0 H 0 V ' + height + ' H ' + width + ' Z';
  }

  var r = Math.min(radius, height / 2),
    b = Math.min(width, r),
    // height of the corner arc above y = r at x = b
    y = r - Math.sqrt(r * r - (r - b) * (r - b));

  return [
    'M', b, y,
    'A', r, r, 0, 0, 0, 0, r,
    'V', height - r,
    'A', r, r, 0, 0, 0, b, height - y,
    'Z'
  ].join(' ');
}

