import type { RelationStyle } from '../contract/types.ts';

/** The patterns a host can give (`RelationStyle.motif`). */
export const RELATION_PATTERNS = [ 'plein', 'tirets', 'pointilles' ] as const;

/** Bounds of `RelationStyle.epaisseur`, in px. */
export const RELATION_WIDTH = { min: 1, max: 6 };

/**
 * Checks the styles given to `setRelationStyles` (type of the host →
 * style) and keeps the valid fields. A wrong field is dropped with a
 * warning, never an exception, and the other fields of its style
 * apply: unknown pattern, width outside 1 to 6 or not a number, empty
 * or unreadable color. A style left without any field is dropped. Only
 * an argument that is not an object throws (a `TypeError`): there is
 * nothing to keep from it.
 */
export function checkRelationStyles(
    styles: unknown,
    warn: (message: string) => void = (message) => console.warn(message)
): Record<string, RelationStyle> {

  if (!isRecord(styles)) {
    throw new TypeError('setRelationStyles : les styles sont un objet (type de relation → style)');
  }

  const checked: Record<string, RelationStyle> = {};

  for (const [ type, style ] of Object.entries(styles)) {
    if (!isRecord(style)) {
      warn(`setRelationStyles : le style du type « ${ type } » n'est pas un objet, il est ignoré`);
      continue;
    }

    const kept: RelationStyle = {};

    if (style.motif !== undefined) {
      if ((RELATION_PATTERNS as readonly unknown[]).includes(style.motif)) {
        kept.motif = style.motif as RelationStyle['motif'];
      } else {
        warn(`setRelationStyles : motif inconnu pour « ${ type } » (${ String(style.motif) }), ` +
          `attendu ${ RELATION_PATTERNS.join(', ') }`);
      }
    }

    if (style.couleur !== undefined) {
      const couleur = typeof style.couleur === 'string' ? style.couleur.trim() : '';

      if (couleur && isColor(couleur)) {
        kept.couleur = couleur;
      } else {
        warn(`setRelationStyles : couleur vide ou illisible pour « ${ type } » (${ String(style.couleur) })`);
      }
    }

    if (style.epaisseur !== undefined) {
      const epaisseur = style.epaisseur;

      if (typeof epaisseur === 'number' && Number.isFinite(epaisseur) &&
          epaisseur >= RELATION_WIDTH.min && epaisseur <= RELATION_WIDTH.max) {
        kept.epaisseur = epaisseur;
      } else {
        warn(`setRelationStyles : épaisseur hors de ${ RELATION_WIDTH.min } à ` +
          `${ RELATION_WIDTH.max } pour « ${ type } » (${ String(epaisseur) })`);
      }
    }

    if (Object.keys(kept).length) {
      checked[ type ] = kept;
    }
  }

  return checked;
}

/** A copy of checked styles (the caller never holds the live ones). */
export function copyRelationStyles(
    styles: Record<string, RelationStyle>
): Record<string, RelationStyle> {
  return Object.fromEntries(
    Object.entries(styles).map(([ type, style ]) => [ type, { ...style } ]));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * A color the browser can paint: checked by `CSS.supports` where there
 * is a browser (an unreadable color would leave the line invisible).
 */
function isColor(value: string): boolean {
  const css = (globalThis as { CSS?: { supports?: (property: string, value: string) => boolean } }).CSS;

  return typeof css?.supports === 'function' ? css.supports('color', value) : true;
}
