/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Standalone SVG of the view a diagram-js viewer shows (standard
 * urban-* §5): one file that opens alone, identically, in a browser,
 * Inkscape or a word processor.
 *
 * - the drawing is read from the ACTIVE layer of the canvas (each
 *   view has its own layer; the legacy `base` layer is empty);
 * - the frame comes from the model geometry (shapes, waypoints,
 *   labels), never from getBBox(), so a hidden viewer frames right;
 * - styles are inlined as presentation attributes from the computed
 *   style: no var(--…), no dependency on the page or component CSS;
 * - interaction artefacts (hit areas, outlines, handles) are removed;
 * - every id is renamed in document order (`ua-id-1`, …): the
 *   renderer names its markers with a color and a random suffix, so
 *   renaming makes the output valid XML and byte-stable.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Elements that draw (their own style matters, not only inherited). */
const LEAVES = new Set([
  'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon',
  'text', 'tspan', 'textPath', 'image', 'use'
]);

const TEXTS = new Set([ 'text', 'tspan', 'textPath' ]);

/** Removed from the export: they only exist for interaction. */
const ARTEFACTS = [
  '.djs-hit', '.djs-outline', '.djs-dragger', '.djs-resizer',
  '.djs-bendpoint', '.djs-segment-dragger', '.djs-drop-preview',
  'foreignObject'
].join(', ');

/** Presentation properties copied from the computed style. */
const PAINT = [
  'fill', 'fill-opacity', 'fill-rule',
  'stroke', 'stroke-width', 'stroke-opacity', 'stroke-dasharray',
  'stroke-dashoffset', 'stroke-linecap', 'stroke-linejoin',
  'stroke-miterlimit', 'opacity'
];

const FONT = [
  'font-family', 'font-size', 'font-weight', 'font-style',
  'letter-spacing', 'text-anchor', 'dominant-baseline'
];

/** Initial values: not written, the file stays readable. */
const INITIAL: Record<string, string> = {
  'fill-opacity': '1',
  'fill-rule': 'nonzero',
  'stroke-opacity': '1',
  'stroke-dasharray': 'none',
  'stroke-dashoffset': '0',
  'stroke-linecap': 'butt',
  'stroke-linejoin': 'miter',
  'stroke-miterlimit': '4',
  'opacity': '1',
  'font-style': 'normal',
  'letter-spacing': 'normal',
  'text-anchor': 'start',
  'dominant-baseline': 'auto'
};

/** Unit-less numbers in SVG presentation attributes. */
const UNITLESS = new Set([
  'stroke-width', 'stroke-dasharray', 'stroke-dashoffset', 'stroke-miterlimit'
]);

const MARKERS = [ 'marker-start', 'marker-mid', 'marker-end' ];

const GENERIC_FAMILIES = /(^|,)\s*(serif|sans-serif|monospace|cursive|fantasy)\s*$/i;

export interface SerializeOptions {
  margin?: number;
  background?: string;
}

export interface ExportCounts {
  exported: Record<string, number>;
  skipped: Record<string, number>;
}

export interface SerializedSvg {
  svg: string;
  width: number;
  height: number;
  counts: ExportCounts;
  empty: boolean;

  /** Every text drawn (font subsetting of the PNG rasterisation). */
  texts: string;

  /** The font families used by the texts, first family first. */
  fontFamilies: string[];
}

/** Category of a drawn element, as the export counts it. */
function categoryOf(element: any): string | null {
  if (element.type === 'label' || element.labelTarget) {
    return null;
  }

  const businessObject = element.businessObject || {};

  if (element.waypoints) {
    return businessObject.relationshipRef ? 'relation' : 'lien';
  }

  if (businessObject.type === 'Label') {
    return 'note';
  }

  if (businessObject.type === 'Container') {
    return 'cadre';
  }

  return 'element';
}

function rootOf(element: any): any {
  let current = element;

  while (current && current.parent) {
    current = current.parent;
  }

  return current;
}

/**
 * Frame of the drawing from the model geometry: shapes and labels by
 * their bounds, connections by their waypoints. Null when empty.
 */
function geometryFrame(elements: any[]) {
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

/** `rgba(r, g, b, a)` → `{ color: 'rgb(r, g, b)', alpha }`. */
function splitAlpha(value: string): { color: string, alpha: number } {
  const match = value.match(/^rgba\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)[,\s/]+([\d.]+)\s*\)$/);

  if (!match) {
    return { color: value, alpha: 1 };
  }

  return {
    color: `rgb(${ match[ 1 ] }, ${ match[ 2 ] }, ${ match[ 3 ] })`,
    alpha: Number(match[ 4 ])
  };
}

const round = (value: number) => Math.round(value * 1000) / 1000;

/** Writes the computed presentation of `source` onto `target`. */
function inlineStyle(source: Element, target: Element): void {
  const computed = getComputedStyle(source);
  const tag = source.localName;

  // marker references keep their target (read before the style goes)
  const markers: Record<string, string> = {};

  for (const property of MARKERS) {
    const value = computed.getPropertyValue(property) ||
      source.getAttribute(property) || '';
    const target = urlTarget(value);

    if (target) {
      markers[ property ] = `url(#${ target })`;
    }
  }

  target.removeAttribute('style');
  target.removeAttribute('class');

  for (const property of [ ...MARKERS ]) {
    target.removeAttribute(property);
  }

  if (!LEAVES.has(tag)) {
    // groups: only what does not inherit to the leaves
    const opacity = computed.getPropertyValue('opacity');

    if (opacity && opacity !== '1') {
      target.setAttribute('opacity', opacity);
    } else {
      target.removeAttribute('opacity');
    }

    for (const property of PAINT.concat(FONT)) {
      if (property !== 'opacity') {
        target.removeAttribute(property);
      }
    }

    return;
  }

  const properties = TEXTS.has(tag) ? PAINT.concat(FONT) : PAINT;
  let fillAlpha = 1;
  let strokeAlpha = 1;

  for (const property of properties) {
    let value = computed.getPropertyValue(property).trim();

    if (property === 'fill' || property === 'stroke') {
      if (!value || value === 'transparent' || /^rgba\([^)]*,\s*0\s*\)$/.test(value)) {
        value = 'none';
      } else if (value.startsWith('url(')) {
        const reference = urlTarget(value);
        value = reference ? `url(#${ reference })` : 'none';
      } else {
        const { color, alpha } = splitAlpha(value);
        value = color;

        if (property === 'fill') {
          fillAlpha = alpha;
        } else {
          strokeAlpha = alpha;
        }
      }
    }

    if (UNITLESS.has(property)) {
      value = value.replace(/px/g, '');
    }

    if (property === 'font-family') {
      value = value.replace(/"/g, '\'');

      if (!GENERIC_FAMILIES.test(value)) {
        value = `${ value }, sans-serif`;
      }
    }

    if (property === 'fill-opacity' && fillAlpha !== 1) {
      value = String(round(Number(value || 1) * fillAlpha));
    }

    if (property === 'stroke-opacity' && strokeAlpha !== 1) {
      value = String(round(Number(value || 1) * strokeAlpha));
    }

    if (!value || INITIAL[ property ] === value) {
      target.removeAttribute(property);
    } else {
      target.setAttribute(property, value);
    }
  }

  // the alpha split happens on fill / stroke, after their opacity
  // was read: write it when the opacity was at its initial value
  if (fillAlpha !== 1 && !target.hasAttribute('fill-opacity')) {
    target.setAttribute('fill-opacity', String(round(fillAlpha)));
  }

  if (strokeAlpha !== 1 && !target.hasAttribute('stroke-opacity')) {
    target.setAttribute('stroke-opacity', String(round(strokeAlpha)));
  }

  for (const [ property, value ] of Object.entries(markers)) {
    target.setAttribute(property, value);
  }
}

/** Inlines `source` (and its subtree) onto its clone, drops artefacts. */
function inlineTree(source: Element, clone: Element): void {
  const sources = [ source, ...Array.from(source.querySelectorAll('*')) ];
  const clones = [ clone, ...Array.from(clone.querySelectorAll('*')) ];
  const removed: Element[] = [];

  sources.forEach((original, index) => {
    const copy = clones[ index ];

    if (original !== source && (original.matches(ARTEFACTS) ||
        getComputedStyle(original).display === 'none')) {
      removed.push(copy);
      return;
    }

    inlineStyle(original, copy);
  });

  for (const copy of removed) {
    copy.remove();
  }
}

/** Ids referenced through url(#…) or href="#…" in a subtree. */
function referencesIn(root: Element): string[] {
  const found: string[] = [];

  for (const element of [ root, ...Array.from(root.querySelectorAll('*')) ]) {
    for (const attribute of Array.from(element.attributes)) {
      const urls = attribute.value.matchAll(/url\(#([^)]+)\)/g);

      for (const match of urls) {
        found.push(match[ 1 ]);
      }

      if ((attribute.localName === 'href') && attribute.value.startsWith('#')) {
        found.push(attribute.value.slice(1));
      }
    }
  }

  return found;
}

/** Drops external references (the file must stand alone). */
function dropExternalReferences(root: Element): void {
  for (const element of Array.from(root.querySelectorAll('*'))) {
    for (const attribute of Array.from(element.attributes)) {
      if (attribute.localName === 'href' &&
          !attribute.value.startsWith('#') &&
          !attribute.value.startsWith('data:')) {
        element.removeAttributeNode(attribute);
      }
    }
  }
}

/** Renames every id in document order, references included. */
function renameIds(root: Element): void {
  const renamed = new Map<string, string>();

  for (const element of Array.from(root.querySelectorAll('[id]'))) {
    const id = element.getAttribute('id')!;

    if (!renamed.has(id)) {
      renamed.set(id, `ua-id-${ renamed.size + 1 }`);
    }

    element.setAttribute('id', renamed.get(id)!);
  }

  for (const element of [ root, ...Array.from(root.querySelectorAll('*')) ]) {
    for (const attribute of Array.from(element.attributes)) {
      if (attribute.value.includes('url(#')) {
        attribute.value = attribute.value.replace(/url\(#([^)]+)\)/g,
          (all, id) => renamed.has(id) ? `url(#${ renamed.get(id) })` : 'none');
      } else if (attribute.localName === 'href' && attribute.value.startsWith('#')) {
        const id = attribute.value.slice(1);
        attribute.value = renamed.has(id) ? `#${ renamed.get(id) }` : '';
      }
    }
  }
}

/**
 * The id a `url(…)` value points to. The fragment starts at the FIRST
 * `#`: diagram-js puts a color, hence a second `#`, inside its marker
 * ids (`opened-end-#4f626e-…`), and the computed value may carry the
 * document URL before the fragment.
 */
function urlTarget(value: string): string | null {
  const inner = value.match(/url\(\s*(["']?)(.*?)\1\s*\)/);

  if (!inner) {
    return null;
  }

  const hash = inner[ 2 ].indexOf('#');

  return hash === -1 ? null : inner[ 2 ].slice(hash + 1);
}

/** Families of a CSS font-family value, quotes removed. */
function familiesOf(value: string): string[] {
  return value.split(',').map((family) =>
    family.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);
}

/**
 * Serializes the view a viewer currently shows as a standalone SVG.
 * The viewer must be attached to a document (its computed style is
 * read); it may be hidden, off screen or in an off-screen host.
 */
export function serializeDiagramSvg(
    viewer: any,
    options: SerializeOptions = {}
): SerializedSvg {

  const margin = options.margin ?? 20;
  const background = options.background ?? '#ffffff';

  const canvas = viewer.get('canvas');
  const registry = viewer.get('elementRegistry');
  const root = canvas.getRootElement();

  const elements = registry.filter((element: any) =>
    element !== root && !element.hidden && rootOf(element) === root);

  const counts: ExportCounts = { exported: {}, skipped: {} };

  for (const element of elements) {
    const category = categoryOf(element);

    if (category) {
      counts.exported[ category ] = (counts.exported[ category ] || 0) + 1;
    }
  }

  const empty = !elements.some((element: any) => categoryOf(element));
  const frame = geometryFrame(elements) || { x: 0, y: 0, width: 0, height: 0 };

  const x = frame.x - margin;
  const y = frame.y - margin;
  const width = Math.max(frame.width + 2 * margin, 1);
  const height = Math.max(frame.height + 2 * margin, 1);

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('version', '1.1');
  svg.setAttribute('width', String(width));
  svg.setAttribute('height', String(height));
  svg.setAttribute('viewBox', `${ x } ${ y } ${ width } ${ height }`);

  const defs = document.createElementNS(SVG_NS, 'defs');
  svg.appendChild(defs);

  if (background !== 'transparent') {
    const rect = document.createElementNS(SVG_NS, 'rect');
    rect.setAttribute('x', String(x));
    rect.setAttribute('y', String(y));
    rect.setAttribute('width', String(width));
    rect.setAttribute('height', String(height));
    rect.setAttribute('fill', background);
    svg.appendChild(rect);
  }

  const layer = canvas.getActiveLayer();
  const drawing = document.createElementNS(SVG_NS, 'g');
  svg.appendChild(drawing);

  if (layer) {
    const clone = layer.cloneNode(true) as Element;
    inlineTree(layer, clone);

    while (clone.firstChild) {
      drawing.appendChild(clone.firstChild);
    }
  }

  // markers and other definitions the drawing points to, from the
  // canvas definitions, styles inlined the same way
  const canvasSvg: SVGSVGElement = canvas._svg;
  const wanted = new Set(referencesIn(drawing));

  for (const id of wanted) {
    const definition = canvasSvg.querySelector(`defs [id="${ CSS.escape(id) }"]`);

    if (definition) {
      const copy = definition.cloneNode(true) as Element;
      inlineTree(definition, copy);
      defs.appendChild(copy);
    }
  }

  dropExternalReferences(svg);
  renameIds(svg);

  const texts = Array.from(drawing.querySelectorAll('text'))
    .map((text) => text.textContent || '').join('\n');

  const fontFamilies: string[] = [];

  for (const text of Array.from(drawing.querySelectorAll('text'))) {
    for (const family of familiesOf(text.getAttribute('font-family') || '')) {
      if (!fontFamilies.includes(family)) {
        fontFamilies.push(family);
      }
    }
  }

  const markup = new XMLSerializer().serializeToString(svg);

  return {
    svg: `<?xml version="1.0" encoding="UTF-8"?>\n${ markup }\n`,
    width,
    height,
    counts,
    empty,
    texts,
    fontFamilies
  };
}
