import { describe, it, expect, afterEach } from 'vitest';

import { UrbanArchimateEditor } from '../../src/editor/UrbanArchimateEditor.ts';
import { midpointAt } from '../../src/editor/connection-labels.ts';

function createContainer() {
  const container = document.createElement('div');
  container.style.width = '1200px';
  container.style.height = '800px';
  document.body.appendChild(container);
  return container;
}

/**
 * EL-A relié à EL-B par un accès nommé « écrit » (Write), et à EL-C
 * par un déclenchement sans nom. Le schéma d'accès porte, ou non,
 * `x-etiquettes` selon le test.
 */
function model({ etiquettes } = {}) {
  const acces = { title: 'Accès', 'x-archimate': 'Access' };

  if (etiquettes) {
    acces[ 'x-etiquettes' ] = etiquettes;
  }

  return {
    id: 'MOD-ETIQ',
    nom: 'Étiquettes',
    regles: {
      chemin: 'regles.yaml',
      data: {
        lang: 'fr',
        defaut: { name: '$.nom' },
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
              NB: { x: 420, y: 40, l: 150, h: 60 },
              NC: { x: 420, y: 220, l: 150, h: 60 }
            }
          }
        }
      }
    },
    types: [
      { chemin: 'types/processus.schema.yaml',
        data: { title: 'Processus', 'x-archimate': 'BusinessProcess' } },
      { chemin: 'types/acces.schema.yaml', data: acces },
      { chemin: 'types/declenchement.schema.yaml',
        data: { title: 'Déclenchement', 'x-archimate': 'Triggering' } }
    ],
    documents: [
      { chemin: 'objets/el-a.yaml',
        data: { cle: 'EL-A', type: 'processus', nom: 'Prise' } },
      { chemin: 'objets/el-b.yaml',
        data: { cle: 'EL-B', type: 'processus', nom: 'Préparation' } },
      { chemin: 'objets/el-c.yaml',
        data: { cle: 'EL-C', type: 'processus', nom: 'Livraison' } },
      { chemin: 'objets/rel-ab.yaml',
        data: { cle: 'REL-AB', type: 'acces', source: 'EL-A', cible: 'EL-B',
          nom: 'écrit', proprietes: { acces: 'Write' } } },
      { chemin: 'objets/rel-ac.yaml',
        data: { cle: 'REL-AC', type: 'declenchement',
          source: 'EL-A', cible: 'EL-C' } }
    ],
    elements: [ 'EL-A', 'EL-B', 'EL-C' ],
    relationships: [ 'REL-AB', 'REL-AC' ],
    vues: [ {
      id: 'VUE-1', nom: 'Vue',
      noeuds: [
        { id: 'NA', element: 'EL-A' },
        { id: 'NB', element: 'EL-B' },
        { id: 'NC', element: 'EL-C' } ],
      connexions: [
        { id: 'C1', relationship: 'REL-AB', de: 'NA', vers: 'NB' },
        { id: 'C2', relationship: 'REL-AC', de: 'NA', vers: 'NC' } ]
    } ]
  };
}

describe('étiquettes des relations', () => {

  let container, editor;

  afterEach(() => {
    editor?.destroy();
    editor = null;
    container?.remove();
  });

  async function build(options, editorOptions = {}) {
    container = createContainer();
    editor = new UrbanArchimateEditor({ container, ...editorOptions });
    await editor.load(model(options));
    return editor.getDiagram().get('elementRegistry');
  }

  it('sans configuration : le nom de la relation au milieu de la flèche, rien sans nom (critère 1)', async () => {
    const registry = await build();

    const etiquette = registry.get('c-VUE-1-C1_label_0');
    expect(etiquette).toBeTruthy();
    expect(etiquette.name).toBe('écrit');
    expect(registry.getGraphics(etiquette).textContent).toContain('écrit');

    // la relation sans nom n'a pas d'étiquette
    expect(registry.get('c-VUE-1-C2_label_0')).toBeFalsy();
  });

  it('x-etiquettes : plusieurs étiquettes, couleurs, valeurs vides ignorées (critère 2)', async () => {
    const registry = await build({
      etiquettes: [
        { valeur: '$.nom' },
        { valeur: '$.proprietes.acces', couleur: '#b3261e' },
        { valeur: '$.proprietes.absente' }
      ]
    });

    const nom = registry.get('c-VUE-1-C1_label_0');
    const acces = registry.get('c-VUE-1-C1_label_1');

    expect(nom.name).toBe('écrit');
    expect(acces.name).toBe('Write');

    // la couleur configurée s'applique au texte de la seconde
    const texte = registry.getGraphics(acces).querySelector('text');
    expect(getComputedStyle(texte).fill).toBe('rgb(179, 38, 30)');

    // la valeur absente n'a pas créé d'étiquette
    expect(registry.get('c-VUE-1-C1_label_2')).toBeFalsy();

    // elles s'empilent : la seconde est sous la première
    expect(acces.y).toBeGreaterThan(nom.y);
  });

  it('déplacer une étiquette : enregistrée, rechargée au même endroit, modèle intact (critères 3 et 7)', async () => {
    const registry = await build();
    const modeling = editor.getDiagram().get('modeling');
    const commandStack = editor.getDiagram().get('commandStack');

    const avant = editor.save();
    expect(avant.graphique.vues[ 'VUE-1' ].connexions?.C1?.libelle)
      .toBeUndefined();

    const etiquette = registry.get('c-VUE-1-C1_label_0');
    const connexion = registry.get('c-VUE-1-C1');
    const milieu = midpointAt(connexion.waypoints);
    const centreAvant = {
      x: etiquette.x + etiquette.width / 2,
      y: etiquette.y + etiquette.height / 2
    };

    modeling.moveShape(etiquette, { x: 30, y: 20 });

    const apres = editor.save();
    expect(apres.modele).toEqual(avant.modele);

    const libelle = apres.graphique.vues[ 'VUE-1' ].connexions.C1.libelle;
    expect(libelle.position).toBe(0.5);
    // le texte se mesure à la police près : le centre s'arrondit au pixel
    expect(Math.abs(libelle.dx - (centreAvant.x + 30 - milieu.x)))
      .toBeLessThanOrEqual(1);
    expect(Math.abs(libelle.dy - (centreAvant.y + 20 - milieu.y)))
      .toBeLessThanOrEqual(1);

    // annuler puis refaire redonne exactement le même graphique
    commandStack.undo();
    expect(editor.save().graphique).toEqual(avant.graphique);
    commandStack.redo();
    expect(editor.save().graphique).toEqual(apres.graphique);

    // rechargement : l'étiquette revient où elle était
    const container2 = createContainer();
    const editor2 = new UrbanArchimateEditor({ container: container2 });

    try {
      const rechargement = model();
      rechargement.graphique.data = apres.graphique;
      await editor2.load(rechargement);

      const rechargee = editor2.getDiagram()
        .get('elementRegistry').get('c-VUE-1-C1_label_0');
      expect(Math.abs(rechargee.x - etiquette.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(rechargee.y - etiquette.y)).toBeLessThanOrEqual(1);
    } finally {
      editor2.destroy();
      container2.remove();
    }
  });

  it('les étiquettes suivent la ligne quand un bout bouge (critère 4)', async () => {
    const registry = await build({
      etiquettes: [ { valeur: '$.nom' }, { valeur: '$.proprietes.acces' } ]
    });
    const modeling = editor.getDiagram().get('modeling');

    const nom = registry.get('c-VUE-1-C1_label_0');
    const acces = registry.get('c-VUE-1-C1_label_1');
    const avant = { nom: nom.y, acces: acces.y };

    modeling.moveShape(registry.get('n-VUE-1-NA'), { x: 0, y: 120 });

    // la ligne est descendue : les deux étiquettes aussi
    expect(nom.y).toBeGreaterThan(avant.nom);
    expect(acces.y).toBeGreaterThan(avant.acces);
  });

  it('updateObject recalcule les étiquettes (critère 5)', async () => {
    const registry = await build({
      etiquettes: [ { valeur: '$.nom' }, { valeur: '$.proprietes.acces' } ]
    });

    editor.updateObject({
      cle: 'REL-AB', type: 'acces', source: 'EL-A', cible: 'EL-B',
      nom: 'lit', proprietes: { acces: 'Read' } });

    expect(registry.get('c-VUE-1-C1_label_0').name).toBe('lit');
    expect(registry.get('c-VUE-1-C1_label_1').name).toBe('Read');
    expect(registry.getGraphics(registry.get('c-VUE-1-C1_label_1'))
      .textContent).toContain('Read');
  });

  it('en lecture seule, les étiquettes s\'affichent aux positions enregistrées (critère 6)', async () => {
    const options = {
      etiquettes: [ { valeur: '$.nom', couleur: '#0b6e6a' } ]
    };
    const donnees = model(options);
    donnees.graphique.data.vues[ 'VUE-1' ].connexions = {
      C1: { libelle: { position: 0.5, dx: 40, dy: -30 } }
    };

    container = createContainer();
    editor = new UrbanArchimateEditor({ container, readOnly: true });
    await editor.load(donnees);

    const registry = editor.getDiagram().get('elementRegistry');
    const etiquette = registry.get('c-VUE-1-C1_label_0');

    expect(etiquette).toBeTruthy();
    expect(etiquette.name).toBe('écrit');

    const connexion = registry.get('c-VUE-1-C1');
    const mid = connexion.waypoints[ 0 ];
    void mid;

    // le décalage enregistré est appliqué (dy -30 : au-dessus du défaut)
    expect(etiquette.y + etiquette.height / 2)
      .toBeLessThan(connexion.waypoints[ 0 ].y);
  });
});
