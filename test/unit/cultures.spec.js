import { describe, it, expect } from 'vitest';

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { load as parseYaml } from 'js-yaml';

import {
  CultureError,
  checkCultureList,
  checkKnownCulture,
  displayedCulture,
  displayedName,
  exchangeNames,
  labelsOf,
  savedCultureKeys
} from '../../src/model/cultures.ts';

import { validateHydratedModel } from '../../src/model/validate.ts';
import { exportExchange } from '../../src/exchange/export.ts';

const exampleYaml = readFileSync(
  join(import.meta.dirname, '../../examples/boutique/modele-hydrate.yaml'),
  'utf8');

const XSD_DIR = join(import.meta.dirname, '../fixtures/xsd');

/** The example with English as culture: one element, one relation. */
function withCultures(extra = {}) {
  return {
    ...parseYaml(exampleYaml),
    cultures: [ 'en-GB', 'de' ],
    culture_affichee: 'en-GB',
    libelles: {
      'en-GB': {
        'APP-BOUTIQUE': 'Online shop',
        'REL-BOUTIQUE-ECRIT-COMMANDE': 'writes'
      },
      de: { 'APP-BOUTIQUE': 'Webshop' }
    },
    ...extra
  };
}

describe('cultures — fonctions du modèle', () => {

  it('checkCultureList : codes BCP 47, sans doublon, copie', () => {
    const list = [ 'fr', 'en-GB' ];
    const checked = checkCultureList(list);

    expect(checked).toEqual([ 'fr', 'en-GB' ]);
    expect(checked).not.toBe(list);

    for (const wrong of [ 'fr', [ 'fr', 'fr' ], [ 'français' ], [ '' ], [ 12 ] ]) {
      let error;
      try {
        checkCultureList(wrong);
      } catch (caught) {
        error = caught;
      }

      expect(error).toBeInstanceOf(CultureError);
      expect(error.code).toBe('cultures-invalides');
    }
  });

  it('checkKnownCulture : une culture hors de `cultures` est refusée, erreur typée', () => {
    const state = { cultures: [ 'en-GB' ] };

    expect(checkKnownCulture(state, 'en-GB', 'test')).toBe('en-GB');
    expect(() => checkKnownCulture(state, 'de', 'test')).toThrow(CultureError);

    try {
      checkKnownCulture(state, 'de', 'test');
    } catch (error) {
      expect(error.code).toBe('culture-inconnue');
      expect(error.name).toBe('CultureError');
    }
  });

  it('displayedName : traduit, original marqué, ou original sans marque', () => {
    const state = withCultures();

    expect(displayedName(state, 'APP-BOUTIQUE', 'Boutique'))
      .toEqual({ texte: 'Online shop', nonTraduit: false });
    expect(displayedName(state, 'API-CATALOGUE', 'Catalogue'))
      .toEqual({ texte: 'Catalogue', nonTraduit: true });

    // sans culture affichée : l'original, sans marque
    expect(displayedName({ ...state, culture_affichee: undefined }, 'API-CATALOGUE', 'Catalogue'))
      .toEqual({ texte: 'Catalogue', nonTraduit: false });

    // une culture affichée inconnue retombe sur l'original
    expect(displayedCulture({ ...state, culture_affichee: 'it' })).toBe(null);
  });

  it('labelsOf : les libellés d\'un objet, dans l\'ordre des cultures', () => {
    expect(labelsOf(withCultures(), 'APP-BOUTIQUE'))
      .toEqual({ 'en-GB': 'Online shop', de: 'Webshop' });
    expect(labelsOf(withCultures(), 'API-CATALOGUE')).toEqual({});
  });

  it('savedCultureKeys : déterministe, purge les objets et cultures retirés', () => {
    const state = withCultures({
      libelles: {
        de: { 'APP-BOUTIQUE': 'Webshop', 'Z-RETIRE': 'weg' },
        'en-GB': { 'REL-BOUTIQUE-ECRIT-COMMANDE': 'writes', 'APP-BOUTIQUE': 'Online shop' },
        it: { 'APP-BOUTIQUE': 'Negozio' }
      }
    });

    const saved = savedCultureKeys(state,
      new Set([ 'APP-BOUTIQUE', 'REL-BOUTIQUE-ECRIT-COMMANDE' ]));

    // cultures dans leur ordre, clés triées, sans l'objet retiré ni « it »
    expect(JSON.stringify(saved)).toBe(JSON.stringify({
      cultures: [ 'en-GB', 'de' ],
      culture_affichee: 'en-GB',
      libelles: {
        'en-GB': { 'APP-BOUTIQUE': 'Online shop', 'REL-BOUTIQUE-ECRIT-COMMANDE': 'writes' },
        de: { 'APP-BOUTIQUE': 'Webshop' }
      }
    }));

    // sans les clés : rien
    expect(savedCultureKeys({}, new Set([ 'APP-BOUTIQUE' ]))).toEqual({});
  });

  it('exchangeNames : la culture affichée d\'abord, l\'original, puis les autres', () => {
    const state = withCultures();

    expect(exchangeNames(state, 'APP-BOUTIQUE', 'Boutique', 'fr')).toEqual([
      { lang: 'en-GB', texte: 'Online shop' },
      { lang: 'fr', texte: 'Boutique' },
      { lang: 'de', texte: 'Webshop' }
    ]);

    // pas de libellé dans la culture affichée : l'original d'abord
    expect(exchangeNames(state, 'API-CATALOGUE', 'Catalogue', 'fr'))
      .toEqual([ { lang: 'fr', texte: 'Catalogue' } ]);

    // une langue déjà écrite n'est pas répétée (sans casse)
    expect(exchangeNames(state, 'APP-BOUTIQUE', 'Shop', 'EN-gb')).toEqual([
      { lang: 'en-GB', texte: 'Online shop' },
      { lang: 'de', texte: 'Webshop' }
    ]);

    // sans cultures : l'original seul, comme avant
    expect(exchangeNames({}, 'APP-BOUTIQUE', 'Boutique', 'fr'))
      .toEqual([ { lang: 'fr', texte: 'Boutique' } ]);
  });
});

describe('cultures — schéma et validation', () => {

  it('un modèle avec cultures est valide, sans avertissement', () => {
    const { errors, warnings } = validateHydratedModel(withCultures());

    expect(errors).toEqual([]);
    expect(warnings.filter((w) => w.code === 'culture-affichee-inconnue')).toEqual([]);
  });

  it('un code de culture mal formé est une erreur de schéma', () => {
    for (const model of [
      withCultures({ cultures: [ 'en GB' ] }),
      withCultures({ culture_affichee: 'anglais!' }),
      withCultures({ libelles: { 'en GB': { 'APP-BOUTIQUE': 'x' } } }),
      withCultures({ libelles: { 'en-GB': { 'APP-BOUTIQUE': 12 } } }),
      withCultures({ cultures: [ 'en-GB', 'en-GB' ] })
    ]) {
      expect(validateHydratedModel(model).errors
        .some((e) => e.code === 'schema')).toBe(true);
    }
  });

  it('culture_affichee hors de cultures : avertissement, pas une erreur', () => {
    const { errors, warnings } = validateHydratedModel(withCultures({ culture_affichee: 'it' }));

    expect(errors).toEqual([]);
    expect(warnings.some((w) => w.code === 'culture-affichee-inconnue')).toBe(true);
  });
});

describe('cultures — échange Open Group', () => {

  it('un `name` par langue, la culture affichée en premier', () => {
    const xml = exportExchange(withCultures());

    expect(xml).toContain(
      '      <name xml:lang="en-GB">Online shop</name>\n' +
      '      <name xml:lang="fr">Boutique en ligne</name>\n' +
      '      <name xml:lang="de">Webshop</name>');
    expect(xml).toContain(
      '      <name xml:lang="en-GB">writes</name>\n' +
      '      <name xml:lang="fr">');
  });

  it('sans cultures : identique à l\'export d\'avant', () => {
    const { cultures, culture_affichee, libelles, ...sans } = withCultures();

    expect(cultures && culture_affichee && libelles).toBeTruthy();
    expect(exportExchange(sans)).toBe(exportExchange(parseYaml(exampleYaml)));
    expect(exportExchange(sans)).not.toContain('xml:lang="en-GB"');
  });

  it('reste valide contre le XSD 3.1 officiel', () => {
    try {
      execFileSync('xmllint', [ '--version' ], { stdio: 'ignore' });
    } catch {
      console.warn('xmllint absent : validation XSD sautée');
      return;
    }

    const dir = mkdtempSync(join(tmpdir(), 'ua-cultures-'));
    const file = join(dir, 'model.xml');
    writeFileSync(file, exportExchange(withCultures()));

    const output = execFileSync('xmllint', [
      '--noout', '--schema', join(XSD_DIR, 'archimate3_Diagram.xsd'), file
    ], {
      encoding: 'utf8',
      stdio: [ 'ignore', 'pipe', 'pipe' ],
      env: { ...process.env, XML_CATALOG_FILES: join(XSD_DIR, 'catalog.xml') }
    });

    expect(output).toBe('');
  });
});
