import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

import { UrbanArchimateEditor } from '../../src/editor/UrbanArchimateEditor.ts';

function createContainer() {
  const container = document.createElement('div');
  container.style.width = '1200px';
  container.style.height = '800px';
  document.body.appendChild(container);
  return container;
}

/** Deux éléments posés, aucun type de relation connu du composant. */
function model() {
  return {
    id: 'MOD-CONNECT',
    nom: 'Connect',
    regles: {
      chemin: 'regles.yaml',
      data: { lang: 'fr', defaut: { name: '$.nom' } }
    },
    graphique: {
      chemin: 'graphique.yaml',
      data: {
        vues: {
          'VUE-X': {
            noeuds: {
              NA: { x: 40, y: 40, l: 150, h: 60 },
              NB: { x: 360, y: 40, l: 150, h: 60 }
            }
          }
        }
      }
    },
    types: [
      { chemin: 'types/application.schema.yaml',
        data: { title: 'Application', 'x-archimate': 'ApplicationComponent' } }
    ],
    documents: [
      { chemin: 'objets/el-a.yaml',
        data: { cle: 'EL-A', type: 'application', nom: 'Boutique' } },
      { chemin: 'objets/el-b.yaml',
        data: { cle: 'EL-B', type: 'application', nom: 'Paiement' } }
    ],
    elements: [ 'EL-A', 'EL-B' ],
    relationships: [],
    vues: [ {
      id: 'VUE-X',
      nom: 'Essai',
      noeuds: [ { id: 'NA', element: 'EL-A' }, { id: 'NB', element: 'EL-B' } ],
      connexions: []
    } ]
  };
}

const SCHEMA_FLUX = { title: 'Flux', 'x-archimate': 'Flow' };
const BLOC_FLUX = { type: 'flux', name: '$.nom' };

const RELATION_EXISTANTE = {
  chemin: 'objets/rel-ab.yaml',
  data: { cle: 'REL-AB', type: 'flux', source: 'EL-A', cible: 'EL-B',
    nom: 'commande' }
};

// la source et la cible sont l'inverse du geste : posée dans son sens
const RELATION_INVERSE = {
  chemin: 'objets/rel-ba.yaml',
  data: { cle: 'REL-BA', type: 'flux', source: 'EL-B', cible: 'EL-A',
    nom: 'accusé' }
};

describe('délégué connect — la création de relation part chez l\'hôte', () => {

  let container, editor;

  afterEach(() => {
    editor?.destroy();
    editor = null;
    container.remove();
  });

  async function build(connect) {
    container = createContainer();
    editor = new UrbanArchimateEditor({ container, delegates: { connect } });
    await editor.load(model());
  }

  it('deux relations existantes rendues : deux connexions, aucun panneau, rien dans nouvellesRelations', async () => {
    const connect = vi.fn(async () => ({
      relations: [ RELATION_EXISTANTE, RELATION_INVERSE ],
      schemasType: [ { chemin: 'types/flux.schema.yaml', data: SCHEMA_FLUX } ],
      regles: [ BLOC_FLUX ]
    }));

    await build(connect);
    await editor.connectNodes('n-VUE-X-NA', 'n-VUE-X-NB');

    expect(connect).toHaveBeenCalledWith('EL-A', 'EL-B');

    // aucun panneau interne
    expect(container.querySelector('.ua-grille form')).toBeFalsy();

    const registry = editor.getDiagram().get('elementRegistry');
    const connexions = registry.getAll().filter(
      (element) => element.waypoints && element.businessObject?.hostKey);

    expect(connexions.map((c) => c.businessObject.hostKey).sort())
      .toEqual([ 'REL-AB', 'REL-BA' ]);

    // le sens est celui de la relation, pas du geste
    const inverse = connexions.find(
      (c) => c.businessObject.hostKey === 'REL-BA');
    expect(inverse.source.businessObject.hostKey).toBe('EL-B');
    expect(inverse.target.businessObject.hostKey).toBe('EL-A');

    const { modele, nouvellesRelations } = editor.save();
    expect(nouvellesRelations).toEqual([]);
    expect(modele.relationships.sort()).toEqual([ 'REL-AB', 'REL-BA' ]);
    expect(modele.documents).toContain('objets/rel-ab.yaml');
  });

  it('une relation déjà posée entre ces nœuds n\'est pas dupliquée', async () => {
    const connect = vi.fn(async () => ({
      relations: [ RELATION_EXISTANTE ],
      schemasType: [ { chemin: 'types/flux.schema.yaml', data: SCHEMA_FLUX } ],
      regles: [ BLOC_FLUX ]
    }));

    await build(connect);
    await editor.connectNodes('n-VUE-X-NA', 'n-VUE-X-NB');
    await editor.connectNodes('n-VUE-X-NA', 'n-VUE-X-NB');

    const registry = editor.getDiagram().get('elementRegistry');
    const connexions = registry.getAll().filter(
      (element) => element.waypoints &&
        element.businessObject?.hostKey === 'REL-AB');

    expect(connexions.length).toBe(1);
  });

  it('une relation nouvelle (sans chemin) ressort dans nouvellesRelations', async () => {
    const nouvelle = {
      data: { cle: 'REL-NEUVE', type: 'flux', source: 'EL-A', cible: 'EL-B',
        nom: 'tout neuf' }
    };

    const connect = vi.fn(async () => ({
      relations: [ nouvelle ],
      schemasType: [ { chemin: 'types/flux.schema.yaml', data: SCHEMA_FLUX } ],
      regles: [ BLOC_FLUX ]
    }));

    await build(connect);
    await editor.connectNodes('n-VUE-X-NA', 'n-VUE-X-NB');

    const { modele, nouvellesRelations } = editor.save();

    expect(nouvellesRelations.map((relation) => relation.cle))
      .toEqual([ 'REL-NEUVE' ]);
    expect(modele.relationships).toContain('REL-NEUVE');
    // pas de document : l'hôte n'a pas encore écrit le fichier
    expect(modele.documents.some((chemin) => chemin.includes('neuve')))
      .toBe(false);
  });

  it('null annule : aucune connexion, aucun événement changed', async () => {
    const connect = vi.fn(async () => null);

    await build(connect);

    const changed = [];
    editor.on('changed', (event) => changed.push(event));

    await editor.connectNodes('n-VUE-X-NA', 'n-VUE-X-NB');

    const registry = editor.getDiagram().get('elementRegistry');
    expect(registry.getAll().some(
      (element) => element.waypoints && element.businessObject?.hostKey))
      .toBe(false);
    expect(changed).toEqual([]);
  });
});

describe('délégué connect — un lien dessiné seulement (generique) à la place des relations', () => {

  let container, editor, warn;

  const LIEN = { type: 'flux', archimate: 'Flow', nom: 'Envoie le panier' };

  afterEach(() => {
    warn?.mockRestore();
    editor?.destroy();
    editor = null;
    container.remove();
  });

  async function build(connect) {
    container = createContainer();
    editor = new UrbanArchimateEditor({ container, delegates: { connect } });
    await editor.load(model());
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  }

  const liens = () => editor.getDiagram().get('elementRegistry').getAll().filter(
    (element) => element.waypoints && element.businessObject?.hostGeneric);

  const erreur = () => container.querySelector('.ua-toolbox-erreur')?.textContent || '';

  it('pose le lien dans le sens du geste, sélectionné ; save() le rend avec generique, rien dans nouvellesRelations', async () => {
    const connect = vi.fn(async () => ({
      generique: LIEN,
      schemasType: [ { chemin: 'types/flux.schema.yaml', data: SCHEMA_FLUX } ]
    }));

    await build(connect);

    const changed = [];
    editor.on('changed', (event) => changed.push(event.scope));

    // le geste va de Paiement (NB) vers Boutique (NA)
    await editor.connectNodes('n-VUE-X-NB', 'n-VUE-X-NA');

    expect(connect).toHaveBeenCalledWith('EL-B', 'EL-A');
    expect(container.querySelector('.ua-grille form')).toBeFalsy();

    const [ lien ] = liens();
    expect(liens()).toHaveLength(1);
    expect(lien.type).toBe('Flow');
    expect(lien.source.businessObject.hostKey).toBe('EL-B');
    expect(lien.target.businessObject.hostKey).toBe('EL-A');
    expect(lien.businessObject.relationshipRef.name).toBe('Envoie le panier');
    expect(lien.businessObject.hostKey).toBeUndefined();
    expect(editor.getDiagram().get('selection').get()).toEqual([ lien ]);
    expect(changed.length).toBeGreaterThan(0);

    const { modele, nouvellesRelations } = editor.save();
    expect(nouvellesRelations).toEqual([]);
    expect(modele.relationships).toEqual([]);
    expect(modele.vues[ 0 ].connexions).toEqual([
      { id: expect.any(String), de: 'NB', vers: 'NA', generique: LIEN }
    ]);

    // exporté comme les liens dessinés existants : une relation de son type
    const mermaid = await editor.exportDiagram({ format: 'mermaid' });
    expect(mermaid.content).toContain('|"Flow"|');
    expect(mermaid.counts.exported.relation).toBe(1);

    expect(warn).not.toHaveBeenCalled();
  });

  it('Ctrl+Z le retire, Ctrl+Y le remet', async () => {
    await build(vi.fn(async () => ({ generique: LIEN })));
    await editor.connectNodes('n-VUE-X-NA', 'n-VUE-X-NB');

    const commandStack = editor.getDiagram().get('commandStack');
    expect(liens()).toHaveLength(1);

    commandStack.undo();
    expect(liens()).toHaveLength(0);
    expect(editor.save().modele.vues[ 0 ].connexions || []).toEqual([]);

    commandStack.redo();
    expect(liens()).toHaveLength(1);
    expect(editor.save().modele.vues[ 0 ].connexions[ 0 ].generique).toEqual(LIEN);
  });

  it('relations ET generique : rien n\'est posé, avertissement en console', async () => {
    await build(vi.fn(async () => ({ relations: [ RELATION_EXISTANTE ], generique: LIEN })));
    await editor.connectNodes('n-VUE-X-NA', 'n-VUE-X-NB');

    const registry = editor.getDiagram().get('elementRegistry');
    expect(registry.getAll().some((element) => element.waypoints)).toBe(false);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[ 0 ][ 0 ])).toMatch(/à la fois/);
  });

  it('ni relations ni generique : rien n\'est posé, avertissement ; une liste vide annule sans avertissement', async () => {
    const connect = vi.fn(async () => ({}));

    await build(connect);
    await editor.connectNodes('n-VUE-X-NA', 'n-VUE-X-NB');

    const registry = editor.getDiagram().get('elementRegistry');
    expect(registry.getAll().some((element) => element.waypoints)).toBe(false);
    expect(warn).toHaveBeenCalledTimes(1);

    connect.mockImplementation(async () => ({ relations: [] }));
    await editor.connectNodes('n-VUE-X-NA', 'n-VUE-X-NB');
    expect(registry.getAll().some((element) => element.waypoints)).toBe(false);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('{ relations: [], generique } pose le lien', async () => {
    await build(vi.fn(async () => ({ relations: [], generique: LIEN })));
    await editor.connectNodes('n-VUE-X-NA', 'n-VUE-X-NB');

    expect(liens()).toHaveLength(1);
  });

  it('type ArchiMate non permis entre les deux extrémités, ou inconnu : rien n\'est posé, message', async () => {
    const connect = vi.fn(async () => ({ generique: { type: 'acces', archimate: 'Access' } }));

    await build(connect);
    await editor.connectNodes('n-VUE-X-NA', 'n-VUE-X-NB');

    expect(liens()).toHaveLength(0);
    expect(erreur()).toContain('Access');
    expect(erreur()).toContain('Boutique');
    expect(erreur()).toContain('Paiement');

    connect.mockImplementation(async () => ({ generique: { type: 'x', archimate: 'Bidule' } }));
    await editor.connectNodes('n-VUE-X-NA', 'n-VUE-X-NB');
    expect(liens()).toHaveLength(0);
    expect(erreur()).toContain('Bidule');

    connect.mockImplementation(async () => ({ generique: { type: '', archimate: 'Flow' } }));
    await editor.connectNodes('n-VUE-X-NA', 'n-VUE-X-NB');
    expect(liens()).toHaveLength(0);
    expect(erreur()).toMatch(/sans type/);

    // un lien permis efface le message
    connect.mockImplementation(async () => ({ generique: LIEN }));
    await editor.connectNodes('n-VUE-X-NA', 'n-VUE-X-NB');
    expect(liens()).toHaveLength(1);
    expect(erreur()).toBe('');
  });

  it('le message d\'erreur d\'une relation refusée reste affiché (il n\'est plus effacé par la fin de l\'attente)', async () => {
    await build(vi.fn(async () => ({
      relations: [ { data: { cle: 'REL-ZB', type: 'flux', source: 'EL-Z', cible: 'EL-B' } } ]
    })));
    await editor.connectNodes('n-VUE-X-NA', 'n-VUE-X-NB');

    expect(erreur()).toContain('« EL-Z » n\'est pas dans la vue');
    expect(container.querySelector('.ua-toolbox-occupe')).toBeFalsy();
  });

  it('« Associer à une relation » refuse un lien dessiné seulement : le lien reste, avertissement', async () => {
    const connect = vi.fn(async () => ({ generique: LIEN }));

    await build(connect);
    await editor.connectNodes('n-VUE-X-NA', 'n-VUE-X-NB');

    const [ lien ] = liens();
    await editor.associateLink(lien.businessObject.hostConnexionId);

    expect(liens()).toEqual([ lien ]);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[ 0 ][ 0 ])).toMatch(/Associer à une relation/);

    // des relations l'associent comme avant
    connect.mockImplementation(async () => ({
      relations: [ RELATION_EXISTANTE ],
      schemasType: [ { chemin: 'types/flux.schema.yaml', data: SCHEMA_FLUX } ],
      regles: [ BLOC_FLUX ]
    }));
    await editor.associateLink(lien.businessObject.hostConnexionId);

    expect(liens()).toHaveLength(0);
    expect(editor.save().modele.relationships).toEqual([ 'REL-AB' ]);
  });
});
