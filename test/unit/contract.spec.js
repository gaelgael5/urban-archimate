import { describe, it, expect } from 'vitest';

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { load as parseYaml } from 'js-yaml';

import { loadHydratedModel } from '../../src/model/load.ts';
import { validateHydratedModel } from '../../src/model/validate.ts';
import { dehydrateModel } from '../../src/model/dehydrate.ts';
import { ModelValidationError } from '../../src/model/errors.ts';

const exampleYaml = readFileSync(
  join(import.meta.dirname, '../../examples/boutique/modele-hydrate.yaml'),
  'utf8');

function exampleModel() {
  return parseYaml(exampleYaml);
}

describe('contract — hydrated model validation', () => {

  it('accepts the repository example', () => {
    const { model, warnings } = loadHydratedModel(exampleYaml);

    expect(model.id).toBe('MOD-BOUTIQUE-APPLICATIF');
    expect(warnings).toEqual([]);
  });

  it('refuses a retained key absent from the documents', () => {
    const model = exampleModel();
    model.elements.push('OBJ-FANTOME');

    expect(() => loadHydratedModel(model)).toThrow(ModelValidationError);

    try {
      loadHydratedModel(model);
    } catch (error) {
      const codes = error.issues.map((issue) => issue.code);
      expect(codes).toContain('cle-retenue-sans-document');
      expect(error.message).toContain('OBJ-FANTOME');
    }
  });

  it('refuses a relationship whose target is not retained', () => {
    const model = exampleModel();
    // drop OBJ-COMMANDE from retained elements (and its node from the view
    // so only the relationship control fires)
    model.elements = model.elements.filter((cle) => cle !== 'OBJ-COMMANDE');
    model.documents = model.documents.filter(
      (doc) => doc.data.cle !== 'OBJ-COMMANDE');
    model.vues[0].noeuds = model.vues[0].noeuds.filter((n) => n.id !== 'N3');
    model.vues[0].connexions = [];
    delete model.graphique.data.vues['VUE-COOPERATION'].connexions;

    try {
      loadHydratedModel(model);
      expect.unreachable('le modèle aurait dû être refusé');
    } catch (error) {
      const codes = error.issues.map((issue) => issue.code);
      expect(codes).toContain('relation-extremite-non-retenue');
      expect(error.message).toContain('REL-BOUTIQUE-ECRIT-COMMANDE');
    }
  });

  it('refuses a connection that references an unknown node', () => {
    const model = exampleModel();
    model.vues[0].connexions[0].vers = 'N-INCONNU';

    try {
      loadHydratedModel(model);
      expect.unreachable('le modèle aurait dû être refusé');
    } catch (error) {
      const codes = error.issues.map((issue) => issue.code);
      expect(codes).toContain('connexion-noeud-inconnu');
      expect(error.message).toContain('N-INCONNU');
    }
  });

  it('refuses a document none of whose objects is retained', () => {
    const model = exampleModel();
    model.documents.push({
      chemin: 'cartographie/objets/application/app-orpheline.yaml',
      data: { cle: 'APP-ORPHELINE', type: 'application', nom: 'Orpheline' }
    });

    try {
      loadHydratedModel(model);
      expect.unreachable('le modèle aurait dû être refusé');
    } catch (error) {
      const codes = error.issues.map((issue) => issue.code);
      expect(codes).toContain('document-sans-objet-retenu');
      expect(error.message).toContain('app-orpheline.yaml');
    }
  });

  it('reports (without refusing) a graphics entry without a matching node', () => {
    const model = exampleModel();
    model.graphique.data.vues['VUE-COOPERATION'].noeuds['N-FANTOME'] =
      { x: 0, y: 0, l: 10, h: 10 };

    const { warnings } = validateHydratedModel(model);

    expect(warnings.some((w) => w.code === 'graphique-noeud-inconnu')).toBe(true);
  });

  it('refuses a malformed key via the JSON Schema', () => {
    const model = exampleModel();
    model.elements[0] = 'minuscules-interdites';

    const { errors } = validateHydratedModel(model);
    expect(errors.some((e) => e.code === 'schema')).toBe(true);
  });

  it('accepte un élément générique et un lien dessiné seulement (maquette)', () => {
    const model = exampleModel();
    const vue = model.vues[ 0 ];

    vue.noeuds.push({ id: 'NG',
      generique: { type: 'application', archimate: 'ApplicationComponent', nom: 'Futur outil' } });
    vue.connexions.push({ id: 'CG', de: 'N1', vers: 'NG',
      generique: { type: 'flux', archimate: 'Flow' } });

    const { errors } = validateHydratedModel(model);
    expect(errors).toEqual([]);
  });

  it('refuse un générique sans type ArchiMate, et une connexion à la fois relation et lien dessiné', () => {
    const model = exampleModel();
    const vue = model.vues[ 0 ];

    vue.noeuds.push({ id: 'NG', generique: { type: 'application' } });
    vue.connexions[ 0 ].generique = { type: 'flux', archimate: 'Flow' };

    const { errors } = validateHydratedModel(model);
    const schemaErrors = errors.filter((e) => e.code === 'schema');

    expect(schemaErrors.length).toBeGreaterThan(0);
  });

  it('refuse une relation posée sur un élément générique, et un lien dessiné qui touche une note', () => {
    const model = exampleModel();
    const vue = model.vues[ 0 ];

    vue.noeuds.push({ id: 'NG',
      generique: { type: 'donnees', archimate: 'DataObject', nom: 'Commande' } });

    // the relation REL-BOUTIQUE-ECRIT-COMMANDE now ends on the generic
    vue.connexions[ 0 ].vers = 'NG';
    vue.connexions.push({ id: 'CG', de: 'N4', vers: 'N1',
      generique: { type: 'flux', archimate: 'Flow' } });

    const { errors } = validateHydratedModel(model);
    const codes = errors.map((e) => e.code);

    expect(codes).toContain('connexion-relation-generique');
    expect(codes).toContain('connexion-generique-extremite');
  });

  it('accepte libelles (rangs >= 1) et x-etiquettes, refuse le rang 0 et les clés inconnues', () => {
    // la position d'une 2e étiquette déplacée, produite par le composant
    const valide = exampleModel();
    const vueId = Object.keys(valide.graphique.data.vues)[0];
    const vue = valide.graphique.data.vues[vueId];
    const connexionId = Object.keys(vue.connexions || { C1: {} })[0] || 'C1';
    vue.connexions = vue.connexions || {};
    vue.connexions[connexionId] = {
      ...(vue.connexions[connexionId] || {}),
      libelles: { 1: { position: 0.5, dx: 12, dy: -20 } }
    };
    valide.types[0].data['x-etiquettes'] = [
      { valeur: '$.nom' }, { valeur: '$.proprietes.acces', couleur: '#b3540f' }
    ];

    expect(validateHydratedModel(valide).errors).toEqual([]);

    // le rang 0 appartient à `libelle`, pas à `libelles`
    const rangZero = exampleModel();
    rangZero.graphique.data.vues[vueId].connexions = {
      [connexionId]: { libelles: { 0: { dx: 1 } } }
    };
    expect(validateHydratedModel(rangZero).errors
      .some((e) => e.code === 'schema')).toBe(true);

    // une clé inconnue dans une géométrie d'étiquette est refusée
    const cleInconnue = exampleModel();
    cleInconnue.graphique.data.vues[vueId].connexions = {
      [connexionId]: { libelle: { dx: 1, rotation: 45 } }
    };
    expect(validateHydratedModel(cleInconnue).errors
      .some((e) => e.code === 'schema')).toBe(true);
  });

  it('accepte la place d\'un bout le long de son côté, refuse une place sans côté ou hors de 0..1 (b59e8c9e)', () => {
    const avec = (geometrie) => {
      const modele = exampleModel();
      modele.graphique.data.vues[ 'VUE-COOPERATION' ].connexions.C1 = geometrie;
      return validateHydratedModel(modele).errors;
    };

    expect(avec({
      ancre_source: 'droite', place_source: 0.25,
      ancre_cible: 'gauche', place_cible: 1
    })).toEqual([]);

    expect(avec({ place_cible: 0.5 }).some((e) => e.code === 'schema')).toBe(true);
    expect(avec({ ancre_source: 'bas', place_source: 1.2 })
      .some((e) => e.code === 'schema')).toBe(true);
  });

  it('accepte la place du cartouche de légende, montré ou masqué ; masquee ne vaut que true', () => {
    const avec = (legende) => {
      const modele = exampleModel();
      modele.graphique.data.vues[ 'VUE-COOPERATION' ].legende = legende;
      return validateHydratedModel(modele).errors;
    };

    expect(avec({ x: 600, y: 20 })).toEqual([]);
    expect(avec({ x: 600, y: 20, masquee: true })).toEqual([]);
    expect(avec({ x: 600, y: 20, masquee: false }).some((e) => e.code === 'schema')).toBe(true);
    expect(avec({ masquee: true }).some((e) => e.code === 'schema')).toBe(true);
  });
});

describe('contract — dehydration (save)', () => {

  it('returns the model without data, identical to the stored form', () => {
    const { model } = loadHydratedModel(exampleYaml);

    const dehydrated = dehydrateModel(model);

    expect(dehydrated).toEqual({
      id: 'MOD-BOUTIQUE-APPLICATIF',
      nom: 'Boutique — vue applicative',
      description: 'Ce que la boutique expose et ce qu\'elle manipule.',
      regles: 'cartographie/regles/standard.rules.yaml',
      graphique: 'cartographie/modeles/boutique-applicatif.graphique.yaml',
      documents: [
        'cartographie/objets/application/app-boutique.yaml',
        'cartographie/objets/interface-applicative/api-catalogue.yaml',
        'cartographie/objets/document-metier/obj-commande.yaml',
        'cartographie/objets/acces/rel-boutique-ecrit-commande.yaml'
      ],
      elements: [ 'APP-BOUTIQUE', 'API-CATALOGUE', 'OBJ-COMMANDE' ],
      relationships: [ 'REL-BOUTIQUE-ECRIT-COMMANDE' ],
      vues: model.vues
    });

    // no `data` anywhere
    expect(JSON.stringify(dehydrated)).not.toContain('"data"');
  });

});
