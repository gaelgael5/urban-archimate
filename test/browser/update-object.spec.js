import { describe, it, expect, beforeEach, afterEach } from 'vitest';

import { UrbanArchimateEditor } from '../../src/editor/UrbanArchimateEditor.ts';

function createContainer() {
  const container = document.createElement('div');
  container.style.width = '1200px';
  container.style.height = '800px';
  document.body.appendChild(container);
  return container;
}

/** EL-A dans deux vues, relié à EL-B par un accès Write dans la première. */
function model() {
  return {
    id: 'MOD-MAJ',
    nom: 'Mise à jour',
    regles: {
      chemin: 'regles.yaml',
      data: {
        lang: 'fr',
        defaut: { name: '$.nom', documentation: '$.documentation' },
        relationships: [
          { type: 'acces', name: '$.nom', accessType: '$.proprietes.acces' }
        ]
      }
    },
    graphique: {
      chemin: 'graphique.yaml',
      data: {
        vues: {
          'VUE-1': {
            noeuds: {
              NA: { x: 40, y: 40, l: 150, h: 60 },
              NB: { x: 320, y: 40, l: 150, h: 60 }
            }
          },
          'VUE-2': {
            noeuds: { NA2: { x: 60, y: 60, l: 150, h: 60 } }
          }
        }
      }
    },
    types: [
      { chemin: 'types/processus.schema.yaml',
        data: { title: 'Processus', 'x-archimate': 'BusinessProcess' } },
      { chemin: 'types/document.schema.yaml',
        data: { title: 'Document', 'x-archimate': 'BusinessObject' } },
      { chemin: 'types/acces.schema.yaml',
        data: { title: 'Accès', 'x-archimate': 'Access' } }
    ],
    documents: [
      { chemin: 'objets/el-a.yaml',
        data: { cle: 'EL-A', type: 'processus', nom: 'Prise de commande' } },
      { chemin: 'objets/el-b.yaml',
        data: { cle: 'EL-B', type: 'document', nom: 'Commande' } },
      { chemin: 'objets/rel-ab.yaml',
        data: { cle: 'REL-AB', type: 'acces', source: 'EL-A', cible: 'EL-B',
          nom: 'écrit', proprietes: { acces: 'Write' } } }
    ],
    elements: [ 'EL-A', 'EL-B' ],
    relationships: [ 'REL-AB' ],
    vues: [
      {
        id: 'VUE-1', nom: 'Première',
        noeuds: [ { id: 'NA', element: 'EL-A' }, { id: 'NB', element: 'EL-B' } ],
        connexions: [
          { id: 'C1', relationship: 'REL-AB', de: 'NA', vers: 'NB' } ]
      },
      {
        id: 'VUE-2', nom: 'Seconde',
        noeuds: [ { id: 'NA2', element: 'EL-A' } ],
        connexions: []
      }
    ]
  };
}

describe('updateObject — l\'hôte transmet l\'objet modifié, le dessin suit', () => {

  let container, editor;

  beforeEach(async () => {
    container = createContainer();
    editor = new UrbanArchimateEditor({ container });
    await editor.load(model());
  });

  afterEach(() => {
    editor?.destroy();
    editor = null;
    container.remove();
  });

  it('renomme dans toutes les vues, sans toucher vue courante, sélection ni zoom (critère 1)', async () => {
    const diagram = editor.getDiagram();
    const registry = diagram.get('elementRegistry');
    const selection = diagram.get('selection');
    const canvas = diagram.get('canvas');

    selection.select(registry.get('n-VUE-1-NA'));
    const zoom = canvas.zoom();

    editor.updateObject({
      cle: 'EL-A', type: 'processus', nom: 'Prise de commande en ligne' });

    // la vue courante suit aussitôt
    const shape = registry.get('n-VUE-1-NA');
    expect(shape.name).toBe('Prise de commande en ligne');
    expect(registry.getGraphics(shape).textContent)
      .toContain('Prise de commande en ligne');

    // rien d'autre n'a bougé
    expect(selection.get()[ 0 ]).toBe(shape);
    expect(canvas.zoom()).toBe(zoom);

    // l'autre vue, reconstruite à l'ouverture, porte le nouveau nom
    await editor.setCurrentVue('VUE-2');
    const autre = editor.getDiagram().get('elementRegistry').get('n-VUE-2-NA2');
    expect(autre.name).toBe('Prise de commande en ligne');
  });

  it('une propriété traduite par les règles suit : acces Write → Read (critère 2)', () => {
    const registry = editor.getDiagram().get('elementRegistry');
    const connexion = registry.get('c-VUE-1-C1');

    expect(connexion.businessObject.relationshipRef.accessType).toBe('Write');

    editor.updateObject({
      cle: 'REL-AB', type: 'acces', source: 'EL-A', cible: 'EL-B',
      nom: 'lit', proprietes: { acces: 'Read' } });

    expect(connexion.businessObject.relationshipRef.accessType).toBe('Read');
    expect(connexion.name).toBe('lit');
  });

  it('n\'émet pas changed et save() rend la même chose (critère 3)', () => {
    const avant = editor.save();

    const changed = [];
    editor.on('changed', (event) => changed.push(event));

    editor.updateObject({ cle: 'EL-A', type: 'processus', nom: 'Autre nom' });

    expect(changed).toEqual([]);
    expect(editor.save()).toEqual(avant);
  });

  it('le panneau intégré d\'un objet sélectionné montre les nouvelles valeurs (critère 4)', () => {
    const diagram = editor.getDiagram();
    diagram.get('selection').select(
      diagram.get('elementRegistry').get('n-VUE-1-NA'));

    editor.updateObject({ cle: 'EL-A', type: 'processus', nom: 'Renommé' });

    expect(container.querySelector('.ua-grille').textContent)
      .toContain('Renommé');
  });

  it('refuse en nommant la clé, sans rien modifier (critère 5)', () => {
    const registry = editor.getDiagram().get('elementRegistry');

    // clé inconnue
    expect(() => editor.updateObject({
      cle: 'EL-X', type: 'processus', nom: 'X' })).toThrow(/EL-X/);

    // type figé
    expect(() => editor.updateObject({
      cle: 'EL-A', type: 'document', nom: 'A' })).toThrow(/EL-A/);

    // extrémités figées
    expect(() => editor.updateObject({
      cle: 'REL-AB', type: 'acces', source: 'EL-B', cible: 'EL-A',
      nom: 'inversée' })).toThrow(/REL-AB/);

    // clé mal formée
    expect(() => editor.updateObject({
      cle: 'el-a', type: 'processus', nom: 'minuscule' })).toThrow(/el-a/);

    // rien n'a bougé
    expect(registry.get('n-VUE-1-NA').name).toBe('Prise de commande');
  });

  it('fonctionne en lecture seule (critère 6)', async () => {
    const container2 = createContainer();
    const lecteur = new UrbanArchimateEditor({
      container: container2, readOnly: true });

    try {
      await lecteur.load(model());

      lecteur.updateObject({
        cle: 'EL-A', type: 'processus', nom: 'Vu en lecture' });

      const shape = lecteur.getDiagram()
        .get('elementRegistry').get('n-VUE-1-NA');
      expect(shape.name).toBe('Vu en lecture');
    } finally {
      lecteur.destroy();
      container2.remove();
    }
  });
});
