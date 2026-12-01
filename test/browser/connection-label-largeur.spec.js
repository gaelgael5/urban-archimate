import { describe, it, expect, afterEach } from 'vitest';

import { UrbanArchimateEditor } from '../../src/editor/UrbanArchimateEditor.ts';
import {
  LARGEUR_MAX,
  LARGEUR_MIN,
  clampLargeur
} from '../../src/editor/connection-labels.ts';

function createContainer() {
  const container = document.createElement('div');
  container.style.width = '1200px';
  container.style.height = '800px';
  document.body.appendChild(container);
  return container;
}

const NOM_LONG =
  'Se compose de Service client, retour d\'expérience et amélioration continue';

/** EL-A relié à EL-B par un accès au nom très long. */
function model({ etiquettes } = {}) {
  const acces = { title: 'Accès', 'x-archimate': 'Access' };

  if (etiquettes) {
    acces[ 'x-etiquettes' ] = etiquettes;
  }

  return {
    id: 'MOD-LARG',
    nom: 'Largeur des étiquettes',
    regles: {
      chemin: 'regles.yaml',
      data: {
        lang: 'fr',
        defaut: { name: '$.nom' },
        relationships: [ { type: 'acces', name: '$.nom' } ]
      }
    },
    graphique: {
      chemin: 'graphique.yaml',
      data: {
        vues: {
          'VUE-1': {
            noeuds: {
              NA: { x: 40, y: 40, l: 150, h: 60 },
              NB: { x: 620, y: 40, l: 150, h: 60 }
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
          nom: NOM_LONG } }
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

describe('largeur des étiquettes (ticket 5c8e4728)', () => {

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

  it('sans réglage : le texte long s\'habille à 90 px, sur plusieurs lignes', async () => {
    const registry = await build();

    const label = registry.get('c-VUE-1-C1_label_0');
    expect(label.width).toBeLessThanOrEqual(90);
    expect(label.height).toBeGreaterThan(40); // plusieurs lignes
  });

  it('largeur du type : toutes les étiquettes de ce rang font cette largeur (critère 2)', async () => {
    const registry = await build({
      etiquettes: [ { valeur: '$.nom', largeur: 250 } ]
    });

    const label = registry.get('c-VUE-1-C1_label_0');

    expect(label.width).toBe(250);
    // moins de lignes qu'à 90 px
    expect(label.height).toBeLessThan(60);
  });

  it('bornes : hors limites ramenée dedans, illisible ignorée, sans erreur', async () => {
    expect(clampLargeur(1000)).toBe(LARGEUR_MAX);
    expect(clampLargeur(10)).toBe(LARGEUR_MIN);
    expect(clampLargeur('abc')).toBeUndefined();
    expect(clampLargeur(-5)).toBeUndefined();
    expect(clampLargeur('250')).toBe(250);

    const registry = await build({
      etiquettes: [ { valeur: '$.nom', largeur: 1000 } ]
    });
    expect(registry.get('c-VUE-1-C1_label_0').width).toBe(LARGEUR_MAX);
  });

  it('élargie à la souris : le texte se recoupe, la largeur s\'enregistre et revient (critère 1)', async () => {
    const registry = await build();
    const modeling = editor.getDiagram().get('modeling');

    const label = registry.get('c-VUE-1-C1_label_0');
    const avant = { height: label.height };

    modeling.resizeShape(label, {
      x: label.x, y: label.y, width: 300, height: label.height });

    // largeur appliquée, hauteur remesurée (moins de lignes)
    expect(label.width).toBe(300);
    expect(label.height).toBeLessThan(avant.height);

    const sauvegarde = editor.save();
    const libelle = sauvegarde.graphique.vues[ 'VUE-1' ].connexions.C1.libelle;
    expect(libelle.largeur).toBe(300);

    // rechargement : même largeur, même position
    const rechargement = model();
    rechargement.graphique.data = sauvegarde.graphique;

    const container2 = createContainer();
    const editor2 = new UrbanArchimateEditor({ container: container2 });

    try {
      await editor2.load(rechargement);
      const rechargee = editor2.getDiagram()
        .get('elementRegistry').get('c-VUE-1-C1_label_0');

      expect(rechargee.width).toBe(300);
      expect(Math.abs(rechargee.x - label.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(rechargee.y - label.y)).toBeLessThanOrEqual(1);
    } finally {
      editor2.destroy();
      container2.remove();
    }
  });

  it('revenue à la largeur par défaut, l\'entrée disparaît', async () => {
    const registry = await build();
    const modeling = editor.getDiagram().get('modeling');

    const label = registry.get('c-VUE-1-C1_label_0');
    const largeurDefaut = label.width;

    modeling.resizeShape(label, {
      x: label.x, y: label.y, width: 300, height: label.height });
    expect(editor.save().graphique.vues[ 'VUE-1' ].connexions?.C1?.libelle
      ?.largeur).toBe(300);

    modeling.resizeShape(label, {
      x: label.x, y: label.y, width: largeurDefaut, height: label.height });

    const connexion =
      editor.save().graphique.vues[ 'VUE-1' ].connexions?.C1;
    expect(connexion?.libelle?.largeur).toBeUndefined();
  });

  it('la largeur posée à la souris l\'emporte sur celle du type', async () => {
    const registry = await build({
      etiquettes: [ { valeur: '$.nom', largeur: 200 } ]
    });
    const modeling = editor.getDiagram().get('modeling');

    const label = registry.get('c-VUE-1-C1_label_0');
    modeling.resizeShape(label, {
      x: label.x, y: label.y, width: 320, height: label.height });

    const sauvegarde = editor.save();
    expect(sauvegarde.graphique.vues[ 'VUE-1' ].connexions.C1.libelle.largeur)
      .toBe(320);

    const rechargement = model({
      etiquettes: [ { valeur: '$.nom', largeur: 200 } ]
    });
    rechargement.graphique.data = sauvegarde.graphique;

    const container2 = createContainer();
    const editor2 = new UrbanArchimateEditor({ container: container2 });

    try {
      await editor2.load(rechargement);
      expect(editor2.getDiagram().get('elementRegistry')
        .get('c-VUE-1-C1_label_0').width).toBe(320);
    } finally {
      editor2.destroy();
      container2.remove();
    }
  });

  it('annuler et refaire un redimensionnement : graphique exact', async () => {
    const registry = await build();
    const diagram = editor.getDiagram();
    const modeling = diagram.get('modeling');
    const commandStack = diagram.get('commandStack');

    const label = registry.get('c-VUE-1-C1_label_0');
    const avant = editor.save().graphique;

    modeling.resizeShape(label, {
      x: label.x, y: label.y, width: 300, height: label.height });
    const apres = editor.save().graphique;

    commandStack.undo();
    expect(editor.save().graphique).toEqual(avant);

    commandStack.redo();
    expect(editor.save().graphique).toEqual(apres);
  });

  it('déplacer une étiquette élargie garde sa largeur enregistrée', async () => {
    const registry = await build();
    const modeling = editor.getDiagram().get('modeling');

    const label = registry.get('c-VUE-1-C1_label_0');
    modeling.resizeShape(label, {
      x: label.x, y: label.y, width: 300, height: label.height });
    modeling.moveShape(label, { x: 25, y: -30 });

    const libelle =
      editor.save().graphique.vues[ 'VUE-1' ].connexions.C1.libelle;
    expect(libelle.largeur).toBe(300);
    expect(typeof libelle.dx).toBe('number');
  });
});
