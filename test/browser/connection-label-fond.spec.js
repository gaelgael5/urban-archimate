import { describe, it, expect, afterEach } from 'vitest';

import { UrbanArchimateEditor } from '../../src/editor/UrbanArchimateEditor.ts';
import {
  defaultGeometries,
  labelMarges,
  midpointAt
} from '../../src/editor/connection-labels.ts';

function createContainer() {
  const container = document.createElement('div');
  container.style.width = '1200px';
  container.style.height = '800px';
  document.body.appendChild(container);
  return container;
}

/** EL-A relié à EL-B par un accès « écrit » (Write). */
function model({ etiquettes } = {}) {
  const acces = { title: 'Accès', 'x-archimate': 'Access' };

  if (etiquettes) {
    acces[ 'x-etiquettes' ] = etiquettes;
  }

  return {
    id: 'MOD-FOND',
    nom: 'Fond et marges',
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
              NB: { x: 420, y: 40, l: 150, h: 60 }
            }
          }
        }
      }
    },
    types: [
      { chemin: 'types/processus.schema.yaml',
        data: { title: 'Processus', 'x-archimate': 'BusinessProcess' } },
      { chemin: 'types/acces.schema.yaml', data: acces }
    ],
    documents: [
      { chemin: 'objets/el-a.yaml',
        data: { cle: 'EL-A', type: 'processus', nom: 'Prise' } },
      { chemin: 'objets/el-b.yaml',
        data: { cle: 'EL-B', type: 'processus', nom: 'Préparation' } },
      { chemin: 'objets/rel-ab.yaml',
        data: { cle: 'REL-AB', type: 'acces', source: 'EL-A', cible: 'EL-B',
          nom: 'écrit', proprietes: { acces: 'Write' } } }
    ],
    elements: [ 'EL-A', 'EL-B' ],
    relationships: [ 'REL-AB' ],
    vues: [ {
      id: 'VUE-1', nom: 'Vue',
      noeuds: [
        { id: 'NA', element: 'EL-A' },
        { id: 'NB', element: 'EL-B' } ],
      connexions: [
        { id: 'C1', relationship: 'REL-AB', de: 'NA', vers: 'NB' } ]
    } ]
  };
}

describe('étiquettes : fond et marges (ticket b6df6e66)', () => {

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

  /** Décalage du centre d'une étiquette au milieu de sa ligne. */
  function dyOf(registry, labelId) {
    const label = registry.get(labelId);
    const milieu = midpointAt(registry.get('c-VUE-1-C1').waypoints);
    return label.y + label.height / 2 - milieu.y;
  }

  it('sans fond ni marges : positions de la 0.2.1, aucun rectangle (critère 1)', async () => {
    const registry = await build({
      etiquettes: [ { valeur: '$.nom' }, { valeur: '$.proprietes.acces' } ]
    });

    // l'empilement historique : -10 au-dessus du trait, +6 dessous
    expect(Math.abs(dyOf(registry, 'c-VUE-1-C1_label_0') - (-10)))
      .toBeLessThanOrEqual(1);
    expect(Math.abs(dyOf(registry, 'c-VUE-1-C1_label_1') - 6))
      .toBeLessThanOrEqual(1);

    for (const rang of [ 0, 1 ]) {
      const gfx = registry.getGraphics(
        registry.get(`c-VUE-1-C1_label_${ rang }`));
      expect(gfx.querySelector('.djs-visual rect')).toBeFalsy();
    }
  });

  it('fond : un rectangle derrière le texte, ajusté avec un petit retrait (critère 2)', async () => {
    const registry = await build({
      etiquettes: [ { valeur: '$.nom', fond: '#fde68a' } ]
    });

    const label = registry.get('c-VUE-1-C1_label_0');
    const gfx = registry.getGraphics(label);
    const rect = gfx.querySelector('.djs-visual rect');
    const texte = gfx.querySelector('text');

    expect(rect).toBeTruthy();
    expect(getComputedStyle(rect).fill).toBe('rgb(253, 230, 138)');

    // le rectangle occupe les bornes de l'étiquette…
    expect(Number(rect.getAttribute('width'))).toBe(label.width);
    expect(Number(rect.getAttribute('height'))).toBe(label.height);

    // …et le texte tient dedans, retrait compris
    const texteBox = texte.getBBox();
    expect(label.width).toBeGreaterThan(texteBox.width);
    expect(label.height).toBeGreaterThan(texteBox.height);
  });

  it('glisser par le fond, enregistrer, recharger : même endroit, fond compris (critère 3)', async () => {
    const registry = await build({
      etiquettes: [ { valeur: '$.nom', fond: '#fde68a' } ]
    });
    const modeling = editor.getDiagram().get('modeling');

    const label = registry.get('c-VUE-1-C1_label_0');

    // le rectangle EST l'étiquette : ses bornes sont celles du label,
    // donc glisser le label, c'est glisser le rectangle
    modeling.moveShape(label, { x: 35, y: -25 });
    const sauvegarde = editor.save();

    const rechargement = model({
      etiquettes: [ { valeur: '$.nom', fond: '#fde68a' } ]
    });
    rechargement.graphique.data = sauvegarde.graphique;

    const container2 = createContainer();
    const editor2 = new UrbanArchimateEditor({ container: container2 });

    try {
      await editor2.load(rechargement);
      const registry2 = editor2.getDiagram().get('elementRegistry');
      const rechargee = registry2.get('c-VUE-1-C1_label_0');

      expect(Math.abs(rechargee.x - label.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(rechargee.y - label.y)).toBeLessThanOrEqual(1);
      expect(registry2.getGraphics(rechargee).querySelector('.djs-visual rect'))
        .toBeTruthy();
    } finally {
      editor2.destroy();
      container2.remove();
    }
  });

  it('marges : la première monte, la deuxième descend, la troisième suit (critère 4)', async () => {
    const registry = await build({
      etiquettes: [
        { valeur: '$.nom', marge_basse: 8 },
        { valeur: '$.proprietes.acces', marge_haute: 6 },
        { valeur: 'fixe' }
      ]
    });

    // 0.2.1 : -10 / +6 / +22 ; avec les marges : -18 / +12 / +28
    expect(Math.abs(dyOf(registry, 'c-VUE-1-C1_label_0') - (-18)))
      .toBeLessThanOrEqual(1);
    expect(Math.abs(dyOf(registry, 'c-VUE-1-C1_label_1') - 12))
      .toBeLessThanOrEqual(1);
    expect(Math.abs(dyOf(registry, 'c-VUE-1-C1_label_2') - 28))
      .toBeLessThanOrEqual(1);
  });

  it('une étiquette déplacée garde sa place quand les marges changent ; les autres suivent (critère 5)', async () => {
    const registry = await build({
      etiquettes: [ { valeur: '$.nom' }, { valeur: '$.proprietes.acces' } ]
    });
    const modeling = editor.getDiagram().get('modeling');

    const deplacee = registry.get('c-VUE-1-C1_label_1');
    modeling.moveShape(deplacee, { x: 25, y: 40 });
    const sauvegarde = editor.save();
    const position = { x: deplacee.x, y: deplacee.y };

    // mêmes étiquettes, marges changées, graphique enregistré
    const rechargement = model({
      etiquettes: [
        { valeur: '$.nom', marge_basse: 8 },
        { valeur: '$.proprietes.acces', marge_haute: 6 }
      ]
    });
    rechargement.graphique.data = sauvegarde.graphique;

    const container2 = createContainer();
    const editor2 = new UrbanArchimateEditor({ container: container2 });

    try {
      await editor2.load(rechargement);
      const registry2 = editor2.getDiagram().get('elementRegistry');

      // la déplacée n'a pas bougé
      const rechargee = registry2.get('c-VUE-1-C1_label_1');
      expect(Math.abs(rechargee.x - position.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(rechargee.y - position.y)).toBeLessThanOrEqual(1);

      // la jamais-déplacée prend sa nouvelle place par défaut (-18)
      expect(Math.abs(dyOf(registry2, 'c-VUE-1-C1_label_0') - (-18)))
        .toBeLessThanOrEqual(1);
    } finally {
      editor2.destroy();
      container2.remove();
    }
  });

  it('une étiquette vide garde son emplacement, marges comprises (critère 6)', async () => {
    const registry = await build({
      etiquettes: [
        { valeur: '$.nom' },
        { valeur: '$.proprietes.absente', marge_haute: 5, marge_basse: 7 },
        { valeur: '$.proprietes.acces', marge_haute: 6 }
      ]
    });

    // la vide (rang 1) n'est pas dessinée…
    expect(registry.get('c-VUE-1-C1_label_1')).toBeFalsy();

    // …mais la suivante descend comme si elle y était :
    // dy(1) = 6 + 5 = 11, dy(2) = 11 + 16 + 7 + 6 = 40
    expect(Math.abs(dyOf(registry, 'c-VUE-1-C1_label_2') - 40))
      .toBeLessThanOrEqual(1);
  });

  it('valeurs illisibles : comptées comme absentes, chargement sans erreur (critère 7)', async () => {
    const registry = await build({
      etiquettes: [
        { valeur: '$.nom', fond: '', marge_haute: -4, marge_basse: 'abc' },
        { valeur: '$.proprietes.acces', marge_haute: 2.9 }
      ]
    });

    const label = registry.get('c-VUE-1-C1_label_0');
    expect(label).toBeTruthy();
    expect(registry.getGraphics(label).querySelector('.djs-visual rect')).toBeFalsy();

    // marges illisibles = 0 : positions de la 0.2.1 ; 2.9 → 2
    expect(Math.abs(dyOf(registry, 'c-VUE-1-C1_label_0') - (-10)))
      .toBeLessThanOrEqual(1);
    expect(Math.abs(dyOf(registry, 'c-VUE-1-C1_label_1') - 8))
      .toBeLessThanOrEqual(1);
  });

  it('en lecture seule, fond et marges s\'affichent de la même façon (critère 8)', async () => {
    const registry = await build({
      etiquettes: [
        { valeur: '$.nom', fond: '#fde68a', marge_basse: 8 }
      ]
    }, { readOnly: true });

    const label = registry.get('c-VUE-1-C1_label_0');
    expect(label).toBeTruthy();
    expect(registry.getGraphics(label).querySelector('.djs-visual rect')).toBeTruthy();
    expect(Math.abs(dyOf(registry, 'c-VUE-1-C1_label_0') - (-18)))
      .toBeLessThanOrEqual(1);
  });

  it('annuler et refaire un déplacement d\'étiquette avec fond : graphique exact (critère 9)', async () => {
    const registry = await build({
      etiquettes: [ { valeur: '$.nom', fond: '#fde68a' } ]
    });
    const modeling = editor.getDiagram().get('modeling');
    const commandStack = editor.getDiagram().get('commandStack');

    const avant = editor.save().graphique;

    modeling.moveShape(registry.get('c-VUE-1-C1_label_0'), { x: 30, y: 20 });
    const apres = editor.save().graphique;

    commandStack.undo();
    expect(editor.save().graphique).toEqual(avant);

    commandStack.redo();
    expect(editor.save().graphique).toEqual(apres);
  });
});

describe('labelMarges et defaultGeometries (unitaire)', () => {

  it('assainit les marges et cumule l\'empilement', () => {
    const marges = labelMarges({
      'x-etiquettes': [
        { valeur: 'a', marge_basse: 8 },
        { valeur: 'b', marge_haute: 6, marge_basse: 4 },
        { valeur: 'c', marge_haute: -3, marge_basse: 'abc' }
      ]
    });

    expect(marges).toEqual([
      { haute: 0, basse: 8 },
      { haute: 6, basse: 4 },
      { haute: 0, basse: 0 }
    ]);

    expect(defaultGeometries(marges, 3).map((g) => g.dy))
      .toEqual([ -18, 12, 32 ]);

    // sans marges : exactement la 0.2.1
    expect(defaultGeometries([], 3).map((g) => g.dy))
      .toEqual([ -10, 6, 22 ]);
  });
});
