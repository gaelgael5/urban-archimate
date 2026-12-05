/**
 * PNG rasterisation of the standalone SVG (standard urban-* §5 bis):
 * through an off-page canvas, never a screen capture, so it works on
 * a hidden or never-attached component.
 *
 * Fonts: an SVG drawn as an image cannot reach the page's web fonts.
 * The font faces of the families the drawing uses are read from the
 * page stylesheets, fetched and embedded (data: URLs, subset by
 * unicode-range to the characters drawn). A family that cannot be
 * embedded falls back to the generic family, and the caller warns
 * with EXPORT_FONT_FALLBACK.
 */

import { ExportError } from './errors.ts';

const GENERIC = new Set([
  'serif', 'sans-serif', 'monospace', 'cursive', 'fantasy', 'system-ui',
  'ui-serif', 'ui-sans-serif', 'ui-monospace', 'ui-rounded', 'math', 'emoji'
]);

/** Largest side, and area, browsers rasterise reliably. */
const MAX_SIDE = 16384;
const MAX_AREA = 16384 * 16384 / 4;

const fontCache = new Map<string, Promise<string | null>>();

function base64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';

  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }

  return btoa(binary);
}

function fetchAsDataUrl(url: string, mediaType: string): Promise<string | null> {
  if (!fontCache.has(url)) {
    fontCache.set(url, fetch(url)
      .then((response) => response.ok ? response.arrayBuffer() : null)
      .then((buffer) => buffer ? `data:${ mediaType };base64,${ base64(buffer) }` : null)
      .catch(() => null));
  }

  return fontCache.get(url)!;
}

/** Does `unicode-range` cover at least one of the drawn characters? */
function coversText(range: string, codes: Set<number>): boolean {
  if (!range.trim()) {
    return true;
  }

  return range.split(',').some((part) => {
    const token = part.trim().replace(/^u\+/i, '');
    let low: number, high: number;

    if (token.includes('?')) {
      low = parseInt(token.replace(/\?/g, '0'), 16);
      high = parseInt(token.replace(/\?/g, 'F'), 16);
    } else if (token.includes('-')) {
      const [ a, b ] = token.split('-');
      low = parseInt(a, 16);
      high = parseInt(b, 16);
    } else {
      low = high = parseInt(token, 16);
    }

    for (const code of codes) {
      if (code >= low && code <= high) {
        return true;
      }
    }

    return false;
  });
}

function fontFaceRules(): CSSFontFaceRule[] {
  const rules: CSSFontFaceRule[] = [];

  const visit = (list: CSSRuleList | undefined) => {
    for (const rule of Array.from(list || [])) {
      if (rule instanceof CSSFontFaceRule) {
        rules.push(rule);
      } else if ('cssRules' in rule) {
        visit((rule as CSSGroupingRule).cssRules);
      } else if (rule instanceof CSSImportRule && rule.styleSheet) {
        try {
          visit(rule.styleSheet.cssRules);
        } catch {
          // cross-origin stylesheet: unreadable
        }
      }
    }
  };

  for (const sheet of Array.from(document.styleSheets)) {
    try {
      visit(sheet.cssRules);
    } catch {
      // cross-origin stylesheet: unreadable
    }
  }

  return rules;
}

const unquote = (value: string) => value.trim().replace(/^['"]|['"]$/g, '');

/**
 * @font-face CSS embedding the first family of the stack that the page
 * can provide (as the browser uses the first available family), subset
 * to the faces covering `texts`. `missing` names the primary family
 * when it could not be embedded: the PNG then falls back.
 */
export async function embeddedFontFaces(
    families: string[],
    texts: string
): Promise<{ css: string, missing: string[] }> {

  const stack = families.filter((family) => !GENERIC.has(family.toLowerCase()));

  if (!stack.length || typeof document === 'undefined') {
    return { css: '', missing: [] };
  }

  const rules = fontFaceRules();

  for (const family of stack) {
    const css = await facesOf(family, rules, texts);

    if (css) {
      return { css, missing: family === stack[ 0 ] ? [] : [ stack[ 0 ] ] };
    }
  }

  return { css: '', missing: [ stack[ 0 ] ] };
}

/** Embedded @font-face rules of one family (empty when none loads). */
async function facesOf(
    wanted: string,
    rules: CSSFontFaceRule[],
    texts: string
): Promise<string> {

  const codes = new Set(Array.from(texts).map((char) => char.codePointAt(0)!));
  const faces: string[] = [];

  for (const rule of rules) {
    const family = unquote(rule.style.getPropertyValue('font-family'));

    if (family.toLowerCase() !== wanted.toLowerCase() ||
        !coversText(rule.style.getPropertyValue('unicode-range'), codes)) {
      continue;
    }

    // the first woff2 source, else the first one
    const sources = [ ...rule.style.getPropertyValue('src')
      .matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)\s*(?:format\(\s*["']?([\w-]+)["']?\s*\))?/g) ];
    const source = sources.find((match) => match[ 2 ] === 'woff2') || sources[ 0 ];

    if (!source) {
      continue;
    }

    const base = (rule.parentStyleSheet && rule.parentStyleSheet.href) || document.baseURI;
    const url = source[ 1 ].startsWith('data:') ? source[ 1 ] : new URL(source[ 1 ], base).href;
    const mediaType = source[ 2 ] === 'woff' ? 'font/woff' : 'font/woff2';
    const data = url.startsWith('data:') ? url : await fetchAsDataUrl(url, mediaType);

    if (!data) {
      continue;
    }

    const descriptors = [ 'font-weight', 'font-style', 'unicode-range' ]
      .map((name) => [ name, rule.style.getPropertyValue(name).trim() ])
      .filter(([ , value ]) => value)
      .map(([ name, value ]) => `${ name }:${ value }`);

    faces.push(`@font-face{font-family:'${ family }';src:url(${ data }) format('${ source[ 2 ] || 'woff2' }');${ descriptors.join(';') }}`);
  }

  return faces.join('\n');
}

/** The SVG with a <style> of font faces inside its <defs>. */
export function withFontFaces(svg: string, css: string): string {
  if (!css) {
    return svg;
  }

  return svg.replace(/<defs\s*\/>|<defs>/, (defs) =>
    `<defs><style type="text/css">${ css }</style>${ defs.endsWith('/>') ? '</defs>' : '' }`);
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('le SVG n\'a pas pu être chargé comme image'));
    image.src = url;
  });
}

/**
 * Rasterises a standalone SVG of `width` × `height` units at
 * `scale`. A transparent SVG (no background rect) gives an alpha
 * channel. Same input, same bytes.
 */
export async function rasterize(
    svg: string,
    width: number,
    height: number,
    scale: number
): Promise<Uint8Array> {

  const pixelsWide = Math.round(width * scale);
  const pixelsHigh = Math.round(height * scale);

  if (pixelsWide > MAX_SIDE || pixelsHigh > MAX_SIDE || pixelsWide * pixelsHigh > MAX_AREA) {
    throw new ExportError('EXPORT_FAILED',
      `dessin trop grand pour un PNG à la densité ${ scale } ` +
      `(${ pixelsWide } × ${ pixelsHigh } px) : baisser l'option scale`);
  }

  const url = URL.createObjectURL(new Blob([ svg ], { type: 'image/svg+xml' }));

  try {
    const image = await loadImage(url);

    // embedded fonts decode with the image; give the decoder a frame
    // to apply them before drawing
    if (typeof image.decode === 'function') {
      await image.decode();
    }

    const canvas = document.createElement('canvas');
    canvas.width = pixelsWide;
    canvas.height = pixelsHigh;

    const context = canvas.getContext('2d');

    if (!context) {
      throw new Error('contexte 2D indisponible');
    }

    context.drawImage(image, 0, 0, pixelsWide, pixelsHigh);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/png'));

    if (!blob) {
      throw new Error('le navigateur n\'a pas produit de PNG');
    }

    return new Uint8Array(await blob.arrayBuffer());
  } finally {
    URL.revokeObjectURL(url);
  }
}
