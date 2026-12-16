/**
 * Background color of the notes (ticket 9efd3582): a fixed palette of
 * light hues, named by a stable id (never a color code). A note stores
 * the id in the graphics file (`couleur` of its node); no `couleur`
 * means the default background of the theme.
 *
 * Every hue is light enough for the dark text drawn on it
 * (`NOTE_TEXT_COLOR`, contrast above 12:1), whatever the theme: a
 * colored note keeps the same look in a dark theme.
 */

import type { NoteColor } from '../contract/types.ts';

/** The palette, in the order of the menus. */
const PALETTE: readonly NoteColor[] = [
  { id: 'yellow', libelle: { fr: 'Jaune', en: 'Yellow' }, couleur: '#FFF4B3' },
  { id: 'orange', libelle: { fr: 'Orange', en: 'Orange' }, couleur: '#FFE0C2' },
  { id: 'red', libelle: { fr: 'Rouge', en: 'Red' }, couleur: '#FFD6D6' },
  { id: 'pink', libelle: { fr: 'Rose', en: 'Pink' }, couleur: '#F9D9EE' },
  { id: 'purple', libelle: { fr: 'Violet', en: 'Purple' }, couleur: '#E6DCF7' },
  { id: 'blue', libelle: { fr: 'Bleu', en: 'Blue' }, couleur: '#D6E8FA' },
  { id: 'green', libelle: { fr: 'Vert', en: 'Green' }, couleur: '#D8F0DA' },
  { id: 'grey', libelle: { fr: 'Gris', en: 'Grey' }, couleur: '#E7EAED' }
];

/** Text color of a colored note (dark, readable on every hue). */
export const NOTE_TEXT_COLOR = '#0D1C26';

/** A copy of the palette (the caller may change it freely). */
export function noteColors(): NoteColor[] {
  return PALETTE.map((color) => ({
    id: color.id,
    libelle: { ...color.libelle },
    couleur: color.couleur
  }));
}

/** The hue of a palette id, or null (default, or an unknown value). */
export function noteHueOf(id: unknown): string | null {
  const color = PALETTE.find((entry) => entry.id === id);

  return color ? color.couleur : null;
}

/** Whether `id` names a hue of the palette. */
export function isNoteColor(id: unknown): id is string {
  return noteHueOf(id) !== null;
}

/** Why a note color call was refused (`NoteColorError.code`). */
export type NoteColorErrorCode =
  'aucun-modele' |
  'lecture-seule' |
  'note-inconnue' |
  'couleur-inconnue';

/**
 * A refused note color call. Test `error.name === 'NoteColorError'` or
 * `error.code`, never the message (French, for people).
 */
export class NoteColorError extends Error {

  readonly code: NoteColorErrorCode;

  constructor(code: NoteColorErrorCode, message: string) {
    super(message);

    this.name = 'NoteColorError';
    this.code = code;
  }
}
