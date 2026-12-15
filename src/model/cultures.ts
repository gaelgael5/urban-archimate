/**
 * Cultures of a model (ticket 131fe275): the BCP 47 codes of the
 * model (`cultures`), the culture the drawing shows
 * (`culture_affichee`) and the labels by culture, then by object key
 * (`libelles`).
 *
 * The labels live in the model only: the host objects
 * (`CartographyObject.nom`) and the names given by the rules are never
 * changed. Everything here is pure: the editor keeps the live state on
 * the hydrated model and draws, saves and exports through these rules.
 */

import type {
  CultureCode,
  CultureLabels,
  Model,
  ObjectKey
} from '../contract/types.ts';

/**
 * A BCP 47 code as the component accepts it: a language of 2 or 3
 * letters, then subtags (`en-GB`, `de`, `pt-BR`, `zh-Hant-TW`,
 * `es-419`). The same pattern as `#/$defs/culture` in
 * `hydrated-model.schema.json`. Codes compare exactly as written.
 */
export const CULTURE_PATTERN = /^[A-Za-z]{2,3}(-[A-Za-z0-9]{1,8})*$/;

/** What a culture call can be refused for. */
export type CultureErrorCode =
  'cultures-invalides' |
  'culture-inconnue' |
  'objet-inconnu' |
  'libelle-invalide' |
  'lecture-seule' |
  'aucun-modele';

/**
 * A refused culture call. Test `error.name === 'CultureError'` or
 * `error.code`, never the message (French, for people).
 */
export class CultureError extends Error {

  readonly code: CultureErrorCode;

  constructor(code: CultureErrorCode, message: string) {
    super(message);

    this.name = 'CultureError';
    this.code = code;
  }
}

/** The part of a model that carries the cultures. */
export interface CultureState {
  cultures?: CultureCode[];
  culture_affichee?: CultureCode;
  libelles?: CultureLabels;
}

/** True for a code the component accepts. */
export function isCultureCode(value: unknown): value is CultureCode {
  return typeof value === 'string' && CULTURE_PATTERN.test(value);
}

/**
 * A list of cultures as `setCultures` takes it: an array of distinct
 * BCP 47 codes. Returns a copy; anything else is refused.
 */
export function checkCultureList(value: unknown): CultureCode[] {
  if (!Array.isArray(value)) {
    throw new CultureError('cultures-invalides',
      'setCultures : un tableau de codes de culture est attendu');
  }

  const seen = new Set<string>();

  for (const code of value) {
    if (!isCultureCode(code)) {
      throw new CultureError('cultures-invalides',
        `setCultures : « ${ String(code) } » n'est pas un code de culture BCP 47 (en-GB, de, pt-BR…)`);
    }

    if (seen.has(code)) {
      throw new CultureError('cultures-invalides',
        `setCultures : la culture « ${ code } » est en double`);
    }

    seen.add(code);
  }

  return [ ...value ];
}

/** Refuses a culture that is not one of the cultures of the model. */
export function checkKnownCulture(
    state: CultureState,
    culture: unknown,
    call: string
): CultureCode {
  if (typeof culture !== 'string' || !(state.cultures || []).includes(culture)) {
    const known = (state.cultures || []).join(', ') || 'aucune';

    throw new CultureError('culture-inconnue',
      `${ call } : « ${ String(culture) } » n'est pas une culture du modèle (${ known })`);
  }

  return culture;
}

/**
 * The culture the drawing shows: `culture_affichee` when it is one of
 * `cultures`, null otherwise (the original labels).
 */
export function displayedCulture(state: CultureState): CultureCode | null {
  const culture = state.culture_affichee;

  return culture !== undefined && (state.cultures || []).includes(culture)
    ? culture
    : null;
}

/** The label of an object in a culture, if it has a usable one. */
export function labelIn(
    state: CultureState,
    culture: CultureCode,
    cle: ObjectKey
): string | undefined {
  const texte = state.libelles?.[ culture ]?.[ cle ];

  return typeof texte === 'string' && texte.trim() ? texte : undefined;
}

/** What the drawing shows for an object name. */
export interface DisplayedName {

  /** The text to draw. */
  texte: string;

  /**
   * A culture is displayed and the object has no label in it: the
   * original label is drawn, with the « non traduit » mark.
   */
  nonTraduit: boolean;
}

/**
 * The name to draw for an object: its label in the displayed culture,
 * or its original name (marked « non traduit » when a culture is
 * displayed).
 */
export function displayedName(
    state: CultureState,
    cle: ObjectKey | undefined,
    original: string | undefined
): DisplayedName {
  const culture = displayedCulture(state);
  const texte = original || '';

  if (culture === null || cle === undefined) {
    return { texte, nonTraduit: false };
  }

  const traduit = labelIn(state, culture, cle);

  return traduit !== undefined
    ? { texte: traduit, nonTraduit: false }
    : { texte, nonTraduit: true };
}

/**
 * The labels of an object, by culture, in the order of `cultures`
 * (cultures without a label for it are left out).
 */
export function labelsOf(
    state: CultureState,
    cle: ObjectKey
): Record<CultureCode, string> {
  const labels: Record<CultureCode, string> = {};

  for (const culture of state.cultures || []) {
    const texte = labelIn(state, culture, cle);

    if (texte !== undefined) {
      labels[ culture ] = texte;
    }
  }

  return labels;
}

/** A name of the exchange format: a text and its language. */
export interface LangName {
  lang: string;
  texte: string;
}

/**
 * The names of an object in the Open Group exchange format, one per
 * language: the label of the displayed culture first (when the object
 * has one), then the original name in the language of the model
 * (`lang`), then the labels of the other cultures in their order. A
 * language already written is skipped (compared without case). Without
 * cultures: the original name only, as before.
 */
export function exchangeNames(
    state: CultureState,
    cle: ObjectKey | undefined,
    original: string,
    lang: string
): LangName[] {
  const names: LangName[] = [];
  const written = new Set<string>();

  const add = (language: string, texte: string | undefined) => {
    const key = language.toLowerCase();

    if (texte !== undefined && !written.has(key)) {
      written.add(key);
      names.push({ lang: language, texte });
    }
  };

  const displayed = displayedCulture(state);

  if (cle && displayed !== null) {
    add(displayed, labelIn(state, displayed, cle));
  }

  add(lang, original);

  for (const culture of (cle && state.cultures) || []) {
    add(culture, labelIn(state, culture, cle!));
  }

  return names;
}

const compareKeys = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * The culture keys `save()` writes, deterministic: `cultures` as is;
 * `culture_affichee` only when it is one of them; `libelles` in the
 * order of `cultures`, keys sorted, without the labels of an object
 * no longer in the model (`retained`) or of a culture no longer in
 * `cultures`, and without empty entries. A model without these keys
 * gets none.
 */
export function savedCultureKeys(
    state: CultureState,
    retained: Set<ObjectKey>
): Pick<Model, 'cultures' | 'culture_affichee' | 'libelles'> {
  const saved: Pick<Model, 'cultures' | 'culture_affichee' | 'libelles'> = {};

  if (state.cultures !== undefined) {
    saved.cultures = [ ...state.cultures ];
  }

  const culture = displayedCulture(state);

  if (culture !== null) {
    saved.culture_affichee = culture;
  }

  const libelles: CultureLabels = {};

  for (const code of state.cultures || []) {
    const entries = Object.keys(state.libelles?.[ code ] || {})
      .filter((cle) => retained.has(cle))
      .sort(compareKeys)
      .map((cle) => [ cle, labelIn(state, code, cle) ] as const)
      .filter(([ , texte ]) => texte !== undefined);

    if (entries.length) {
      libelles[ code ] = Object.fromEntries(entries) as Record<ObjectKey, string>;
    }
  }

  if (Object.keys(libelles).length) {
    saved.libelles = libelles;
  }

  return saved;
}
