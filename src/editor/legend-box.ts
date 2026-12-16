/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * The « Légende » box of a view (ticket 2095cf26): the items of the
 * legend of the model, a colored dot and a label each, drawn in the
 * active layer of the canvas — so the SVG exports and the SVG a host
 * takes from that layer show it — but never an element of the diagram:
 * not in the registry, so never selected, caught by the lasso, copied,
 * exported as ArchiMate or counted.
 *
 * In edit mode it is moved with the mouse (the editor makes the move an
 * undo step). Its size comes from the measured texts, never from
 * getBBox(): it frames the exports right on a hidden component too.
 */

import { notationPalette } from '../../lib/util/ColorUtil.js';

import type { LegendItem } from '../contract/types.ts';
import type { Bounds } from './drawing-bounds.ts';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Title of the box (the item labels are never translated either). */
export const LEGEND_TITLE = 'Légende';

/** Layout of the box, in diagram units. */
const PADDING = 10;
const TITLE_HEIGHT = 22;
const ROW_HEIGHT = 20;
const DOT_RADIUS = 5;
const DOT_GAP = 8;
const MIN_WIDTH = 110;
const FONT_SIZE = 12;

/** What the box shows, as the editor gives it. */
export interface LegendBoxState {

  /** The items of the legend, in their order. */
  items: LegendItem[];

  /** Top-left corner of the box, or null: not shown. */
  box: { x: number, y: number } | null;

  /** Whether the box can be moved (edit mode). */
  editable: boolean;

  /** Called once a move ends, with the new top-left corner. */
  onMove?: (box: { x: number, y: number }) => void;
}

interface Layout {
  width: number;
  height: number;
}

export class LegendBox {

  static $inject = [ 'canvas', 'textRenderer', 'config.archimateNotation' ];

  private _canvas: any;
  private _textRenderer: any;
  private _palette: Record<string, string>;

  private _state: LegendBoxState = { items: [], box: null, editable: false };
  private _group: SVGGElement | null = null;
  private _layout: Layout | null = null;

  constructor(canvas: any, textRenderer: any, notationConfig: Record<string, string>) {
    this._canvas = canvas;
    this._textRenderer = textRenderer;
    this._palette = notationPalette(notationConfig);
  }

  /** Shows the box as `state` says (nothing without items or place). */
  update(state: LegendBoxState): void {
    this._state = state;
    this.render();
  }

  /** Redraws the box, on top of the drawing of the view. */
  render(): void {
    this._group?.remove();
    this._group = null;
    this._layout = null;

    const { items, box } = this._state;

    // an empty legend draws nothing, even where it is shown
    if (!box || !items.length) {
      return;
    }

    const layer = this._canvas.getActiveLayer();

    if (!layer) {
      return;
    }

    const layout = this._measure(items);
    const group = svg('g', {
      class: 'ua-legende',
      transform: `translate(${ box.x } ${ box.y })`
    }) as SVGGElement;

    const style = this._textRenderer.getExternalStyle();
    const font = {
      'font-family': style.fontFamily,
      'font-size': `${ FONT_SIZE }px`,
      fill: this._palette.texte
    };

    group.appendChild(svg('rect', {
      x: 0, y: 0, width: layout.width, height: layout.height, rx: 4, ry: 4,
      fill: this._palette.fond, stroke: this._palette.trait, 'stroke-width': 1
    }));

    const title = svg('text', {
      ...font, x: PADDING, y: PADDING + FONT_SIZE, 'font-weight': 700
    });
    title.textContent = LEGEND_TITLE;
    group.appendChild(title);

    items.forEach((item, index) => {
      const middle = PADDING + TITLE_HEIGHT + index * ROW_HEIGHT + ROW_HEIGHT / 2;

      group.appendChild(svg('circle', {
        cx: PADDING + DOT_RADIUS, cy: middle, r: DOT_RADIUS,
        fill: item.couleur, stroke: this._palette.relation, 'stroke-width': 0.8
      }));

      const label = svg('text', {
        ...font,
        x: PADDING + 2 * DOT_RADIUS + DOT_GAP,
        y: middle + FONT_SIZE / 2 - 2,
        'font-weight': 500
      });
      label.textContent = item.libelle;
      group.appendChild(label);
    });

    if (this._state.editable) {
      group.setAttribute('style', 'cursor: move');
      this._bindDrag(group);
    }

    layer.appendChild(group);

    this._group = group;
    this._layout = layout;
  }

  /** Bounds of the box drawn now, in diagram units; null when none. */
  getBounds(): Bounds | null {
    const { box } = this._state;

    if (!box || !this._layout) {
      return null;
    }

    return { x: box.x, y: box.y, width: this._layout.width, height: this._layout.height };
  }

  /** The SVG group of the box (tests, host tools); null when none. */
  getGraphics(): SVGGElement | null {
    return this._group;
  }

  private _measure(items: LegendItem[]): Layout {
    const widthOf = (text: string) =>
      this._textRenderer.getExternalLabelDimensionsAt(100000, text).width;

    // the title is bold: a little wider than measured in the label font
    const titleWidth = Math.ceil(widthOf(LEGEND_TITLE) * 1.1);
    const rowWidth = 2 * DOT_RADIUS + DOT_GAP +
      Math.max(0, ...items.map((item) => widthOf(item.libelle)));

    return {
      width: Math.max(MIN_WIDTH, Math.ceil(2 * PADDING + Math.max(titleWidth, rowWidth))),
      height: PADDING + TITLE_HEIGHT + items.length * ROW_HEIGHT + PADDING / 2
    };
  }

  /**
   * Moves the box with the mouse: the drawing below never sees the
   * gesture (no lasso, no move of the canvas, no selection change).
   */
  private _bindDrag(group: SVGGElement): void {
    const stop = (event: Event) => {
      event.stopPropagation();
    };

    for (const type of [ 'mousedown', 'mouseup', 'click', 'dblclick' ]) {
      group.addEventListener(type, stop);
    }

    group.addEventListener('contextmenu', (event) => {
      event.stopPropagation();
      event.preventDefault();
    });

    group.addEventListener('pointerdown', (event: PointerEvent) => {
      event.stopPropagation();

      if (event.button !== 0 || !this._state.box) {
        return;
      }

      event.preventDefault();

      const scale = this._canvas.viewbox().scale || 1;
      const origin = { ...this._state.box };
      let current = origin;

      const move = (moveEvent: PointerEvent) => {
        current = {
          x: Math.round(origin.x + (moveEvent.clientX - event.clientX) / scale),
          y: Math.round(origin.y + (moveEvent.clientY - event.clientY) / scale)
        };

        group.setAttribute('transform', `translate(${ current.x } ${ current.y })`);
      };

      const end = (cancelled: boolean) => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', cancel);

        if (cancelled || (current.x === origin.x && current.y === origin.y)) {
          group.setAttribute('transform', `translate(${ origin.x } ${ origin.y })`);
          return;
        }

        this._state.onMove?.(current);
      };

      const up = () => end(false);
      const cancel = () => end(true);

      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', cancel);
    });
  }
}

function svg(name: string, attributes: Record<string, string | number>): SVGElement {
  const element = document.createElementNS(SVG_NS, name);

  for (const [ key, value ] of Object.entries(attributes)) {
    element.setAttribute(key, String(value));
  }

  return element;
}

/** The diagram-js module of the box (viewer and modeler). */
export default {
  __init__: [ 'uaLegendBox' ],
  uaLegendBox: [ 'type', LegendBox ]
};
