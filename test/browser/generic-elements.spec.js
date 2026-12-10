import { describe, it, expect, afterEach, vi } from 'vitest';

import { UrbanArchimateEditor } from '../../src/editor/UrbanArchimateEditor.ts';
import { clearClip } from '../../src/editor/clipboard.ts';

/**
 * Generic elements (mock-up, ticket 00608057): a typed box attached to
 * no object, and links drawn only. The model of the tests:
 * - VUE-1: EL-A (processus) and EL-B (processus), a generic
 *   « Évaluer » (processus) and a drawn link EL-A → « Évaluer »;
 * - VUE-2: empty.
 */
const TYPES = [
  { chemin: 'types/processus.schema.yaml',
    data: { title: 'Processus', 'x-archimate': 'BusinessProcess' } },
  { chemin: 'types/application.schema.yaml',
    data: { title: 'Application', 'x-archimate': 'ApplicationComponent' } },
  { chemin: 'types/declenchement.schema.yaml',
    data: { title: 'Déclenchement', 'x-archimate': 'Triggering' } }
];

const objet = (cle, nom, type = 'processus') => ({
  chemin: `objets/${ cle }.yaml`,
  data: { cle, type, nom }
});

function model() {
  return {
    id: 'MOD-MAQUETTE',
    nom: 'Maquette',
    regles: { chemin: 'regles.yaml', data: { lang: 'fr', defaut: { name: '$.nom' } } },
    graphique: {
      chemin: 'graphique.yaml',
      data: {
        vues: {
          'VUE-1': {
            noeuds: {
              NA: { x: 0, y: 0, l: 150, h: 60 },
              NB: { x: 0, y: 300, l: 150, h: 60 },
              NG: { x: 400, y: 0, l: 160, h: 70 }
            }
          }
        }
      }
    },
    types: structuredClone(TYPES),
    documents: [ objet('EL-A', 'Commande'), objet('EL-B', 'Paiement') ],
    elements: [ 'EL-A', 'EL-B' ],
    relationships: [],
    vues: [
      {
        id: 'VUE-1',
        nom: 'Parcours',
        noeuds: [
          { id: 'NA', element: 'EL-A' },
          { id: 'NB', element: 'EL-B' },
          { id: 'NG', generique: { type: 'processus', archimate: 'BusinessProcess', nom: 'Évaluer' } }
        ],
        connexions: [
          { id: 'CG', de: 'NA', vers: 'NG',
            generique: { type: 'declenchement', archimate: 'Triggering', nom: 'puis' } }
        ]
      },
      { id: 'VUE-2', nom: 'Brouillon', noeuds: [], connexions: [] }
    ]
  };
}

const DECLENCHEMENT = {
  type: 'declenchement',
  archimate: 'Triggering',
  libelle: 'Déclenchement',
  schema: TYPES[ 2 ].data
};

function createContainer() {
  const container = document.createElement('div');
  container.style.width = '1200px';
  container.style.height = '800px';
  document.body.appendChild(container);
  return container;
}

const tick = (ms = 20) => new Promise((resolve) => setTimeout(resolve, ms));

describe('éléments génériques (maquette)', () => {

  let container, editor;

  afterEach(() => {
    editor?.destroy();
    editor = null;
    container?.remove();
    clearClip();
  });

  async function build(delegates = {}, options = {}, transform = (m) => m) {
    container = createContainer();
    editor = new UrbanArchimateEditor({ container, delegates, ...options });
    await editor.load(transform(model()));
  }

  const diagram = () => editor.getDiagram();
  const registry = () => diagram().get('elementRegistry');
  const shape = (id) => registry().get(id);
  const commandStack = () => diagram().get('commandStack');
  const grille = () => container.querySelector('.ua-grille');

  const vue = (modele, id = 'VUE-1') => modele.vues.find((v) => v.id === id);

  const drawnLinks = () => registry().getAll().filter((element) =>
    element.waypoints && element.businessObject?.hostGeneric);

  it('un modèle avec élément générique et lien dessiné se recharge à l\'identique', async () => {
    await build();

    const first = editor.save();

    expect(vue(first.modele).noeuds).toContainEqual(
      { id: 'NG', generique: { type: 'processus', archimate: 'BusinessProcess', nom: 'Évaluer' } });
    expect(vue(first.modele).connexions).toEqual([
      { id: 'CG', de: 'NA', vers: 'NG',
        generique: { type: 'declenchement', archimate: 'Triggering', nom: 'puis' } }
    ]);

    // never a relation, never an element of the model
    expect(first.modele.elements).toEqual([ 'EL-A', 'EL-B' ]);
    expect(first.modele.relationships).toEqual([]);
    expect(first.nouvellesRelations).toEqual([]);

    // reload what was saved: same model, same graphics
    const reloaded = {
      ...model(),
      elements: first.modele.elements,
      relationships: first.modele.relationships,
      vues: first.modele.vues,
      graphique: { chemin: 'graphique.yaml', data: first.graphique }
    };
    editor.destroy();
    container.remove();
    container = createContainer();
    editor = new UrbanArchimateEditor({ container });
    await editor.load(reloaded);

    const second = editor.save();
    expect(second.modele).toEqual(first.modele);
    expect(second.graphique).toEqual(first.graphique);
  });

  it('il est reconnaissable : trait pointillé et marque « maquette », dans le dessin et l\'export SVG', async () => {
    await build();

    const gfx = registry().getGraphics('n-VUE-1-NG');
    expect(gfx.querySelector('.djs-visual > *').getAttribute('style') || '')
      .toContain('stroke-dasharray');
    expect(gfx.querySelector('.ua-marque-maquette').textContent).toBe('maquette');

    // a real object carries no mark
    expect(registry().getGraphics('n-VUE-1-NA').querySelector('.ua-marque-maquette')).toBeFalsy();

    const { content } = await editor.exportDiagram({ format: 'svg' });
    expect(content).toContain('maquette');
    expect(content).toContain('stroke-dasharray');
  });

  it('l\'outil générique pose un élément nommé d\'après l\'outil, sans délégué de pose', async () => {
    const drop = vi.fn();

    await build({
      drop,
      toolbox: () => [ {
        id: 'maquette',
        libelle: 'Maquette',
        outils: [ { cle: 'GEN-APPLICATION', libelle: 'Application',
          generique: { type: 'application', archimate: 'ApplicationComponent' } } ]
      } ]
    });

    await tick(50);

    const outil = container.querySelector('.ua-outil[data-kind="generic"]');
    expect(outil.classList.contains('ua-outil-generique')).toBe(true);

    outil.click();

    const canvasHost = container.querySelector('.ua-canvas');
    const rect = canvasHost.getBoundingClientRect();
    canvasHost.dispatchEvent(new MouseEvent('click', {
      bubbles: true, clientX: rect.left + 700, clientY: rect.top + 400
    }));
    await tick();

    expect(drop).not.toHaveBeenCalled();

    const noeuds = vue(editor.save().modele).noeuds.filter((n) => n.generique);
    expect(noeuds).toHaveLength(2);
    expect(noeuds[ 1 ].generique).toEqual(
      { type: 'application', archimate: 'ApplicationComponent', nom: 'Application' });

    // one undo removes it
    commandStack().undo();
    expect(vue(editor.save().modele).noeuds.filter((n) => n.generique)).toHaveLength(1);
  });

  it('renommer un élément générique est annulable', async () => {
    await build();

    diagram().get('modeling').updateLabel(shape('n-VUE-1-NG'), 'Analyser');

    expect(vue(editor.save().modele).noeuds.find((n) => n.id === 'NG').generique.nom)
      .toBe('Analyser');

    commandStack().undo();

    expect(vue(editor.save().modele).noeuds.find((n) => n.id === 'NG').generique.nom)
      .toBe('Évaluer');
  });

  it('la sélection le signale et la grille propose « Rattacher à un objet »', async () => {
    const selections = [];

    await build({ attach: () => null });
    editor.on('selection', (event) => selections.push(event));

    diagram().get('selection').select(shape('n-VUE-1-NG'));

    expect(selections.at(-1)).toMatchObject({
      cle: undefined, viewElementId: 'NG', kind: 'node', generique: true
    });

    expect(grille().querySelector('.ua-grille-generique').textContent)
      .toBe('Élément générique (maquette)');
    expect(grille().textContent).toContain('Évaluer');

    const bouton = [ ...grille().querySelectorAll('.ua-grille-actions button') ]
      .find((b) => b.textContent === 'Rattacher à un objet');
    expect(bouton.disabled).toBe(false);

    // the drawn link: « Lien dessiné seulement »
    diagram().get('selection').select(drawnLinks()[ 0 ]);
    expect(grille().querySelector('.ua-grille-generique').textContent)
      .toBe('Lien dessiné seulement');
  });

  it('sans délégué attach, le bouton est grisé et dit pourquoi', async () => {
    await build();

    diagram().get('selection').select(shape('n-VUE-1-NG'));

    const bouton = grille().querySelector('.ua-grille-actions button');
    expect(bouton.disabled).toBe(true);
    expect(bouton.title).toContain('l\'hôte');
  });

  it('relier un élément générique : types donnés par allowedGenericRelations, lien dessiné seulement', async () => {
    const allowedGenericRelations = vi.fn(() => [ DECLENCHEMENT ]);
    const allowedRelations = vi.fn(() => []);

    await build({ allowedGenericRelations, allowedRelations });

    const done = editor.connectNodes('n-VUE-1-NG', 'n-VUE-1-NB');
    await tick();

    expect(allowedRelations).not.toHaveBeenCalled();
    expect(allowedGenericRelations).toHaveBeenCalledWith(
      { type: 'processus', archimate: 'BusinessProcess' },
      { type: 'processus', archimate: 'BusinessProcess', cle: 'EL-B' });

    const form = grille().querySelector('form');
    expect(form.textContent).toContain('Lien dessiné seulement');
    expect([ ...form.querySelector('select[name="type"]').options ].map((o) => o.value))
      .toEqual([ 'declenchement' ]);

    form.querySelector('input[name="nom"]').value = 'ensuite';
    form.querySelector('.ua-bouton-valider').click();
    await done;

    const { modele, nouvellesRelations } = editor.save();
    const connexions = vue(modele).connexions;

    expect(connexions).toHaveLength(2);
    expect(connexions[ 1 ]).toMatchObject({
      de: 'NG', vers: 'NB',
      generique: { type: 'declenchement', archimate: 'Triggering', nom: 'ensuite' }
    });
    expect(connexions[ 1 ].relationship).toBeUndefined();
    expect(nouvellesRelations).toEqual([]);
    expect(modele.relationships).toEqual([]);

    // its label is drawn
    const link = drawnLinks().find((c) => c.source === shape('n-VUE-1-NG'));
    expect(link.labels.map((label) => label.name)).toEqual([ 'ensuite' ]);

    // one undo removes the link and its label
    commandStack().undo();
    expect(vue(editor.save().modele).connexions).toHaveLength(1);
    expect(registry().get(`${ link.id }_label_0`)).toBeFalsy();
  });

  it('le geste « relier » part d\'un élément générique (pad contextuel, fin du geste)', async () => {
    const allowedGenericRelations = vi.fn(() => [ DECLENCHEMENT ]);

    await build({ allowedGenericRelations });

    const entries = diagram().get('contextPad').getEntries(shape('n-VUE-1-NG'));
    expect(Object.keys(entries).sort()).toEqual([ 'connect', 'remove' ]);

    diagram().get('eventBus').fire('connect.end', {
      context: {
        canExecute: true,
        source: shape('n-VUE-1-NG'),
        target: shape('n-VUE-1-NB'),
        connectionStart: { x: 0, y: 0 }
      },
      x: 0, y: 0
    });
    await tick();

    expect(allowedGenericRelations).toHaveBeenCalledTimes(1);
    expect(grille().querySelector('form')).toBeTruthy();
    grille().querySelector('.ua-bouton-annuler').click();

    // a drawn link keeps its two ends
    const rules = diagram().get('rules');
    expect(rules.allowed('connection.reconnect', {
      connection: drawnLinks()[ 0 ], source: shape('n-VUE-1-NB'), target: shape('n-VUE-1-NG')
    })).toBe(false);
  });

  it('sans délégué allowedGenericRelations, un élément générique ne se relie pas', async () => {
    await build({ allowedRelations: () => [ DECLENCHEMENT ] });

    await editor.connectNodes('n-VUE-1-NG', 'n-VUE-1-NB');

    expect(grille().querySelector('form')).toBeFalsy();
    expect(vue(editor.save().modele).connexions).toHaveLength(1);
    expect(container.querySelector('.ua-toolbox-erreur')?.textContent || '')
      .toContain('éléments génériques');
  });

  it('rattacher à un objet : l\'objet prend la place, les liens restent, annulable', async () => {
    const attach = vi.fn(async () => ({
      objet: objet('EL-E', 'Évaluation'),
      schemaType: TYPES[ 0 ]
    }));

    await build({ attach });

    const avant = shape('n-VUE-1-NG');
    const bounds = { x: avant.x, y: avant.y, width: avant.width, height: avant.height };
    const baseline = editor.save();

    expect(await editor.attachGeneric('NG')).toBe(true);

    expect(attach).toHaveBeenCalledWith(
      { type: 'processus', archimate: 'BusinessProcess', nom: 'Évaluer' },
      expect.objectContaining({ vueId: 'VUE-1' }));

    const apres = shape('n-VUE-1-NG');
    expect(apres).toBe(avant);
    expect({ x: apres.x, y: apres.y, width: apres.width, height: apres.height }).toEqual(bounds);
    expect(apres.name).toBe('Évaluation');
    expect(registry().getGraphics(apres).querySelector('.ua-marque-maquette')).toBeFalsy();

    const { modele } = editor.save();
    expect(vue(modele).noeuds).toContainEqual({ id: 'NG', element: 'EL-E' });
    expect(modele.elements).toContain('EL-E');
    expect(modele.documents).toContain('objets/EL-E.yaml');

    // the drawn link stays, it now starts at EL-A and ends at EL-E
    const [ link ] = drawnLinks();
    expect(link.target).toBe(apres);
    expect(link.businessObject.relationshipRef.target).toBe(apres.businessObject.elementRef);
    expect(vue(modele).connexions[ 0 ]).toMatchObject({ id: 'CG', de: 'NA', vers: 'NG' });

    // one undo: the generic element is back, as it was
    commandStack().undo();

    const annule = editor.save();
    expect(annule.modele).toEqual(baseline.modele);
    expect(annule.graphique).toEqual(baseline.graphique);
    expect(registry().getGraphics(avant).querySelector('.ua-marque-maquette')).toBeTruthy();

    commandStack().redo();
    expect(vue(editor.save().modele).noeuds).toContainEqual({ id: 'NG', element: 'EL-E' });
  });

  it('rattacher : l\'hôte annule (null), ou rend un objet d\'un autre type ArchiMate — rien ne change', async () => {
    let answer = null;
    await build({ attach: async () => answer });

    const baseline = editor.save();

    expect(await editor.attachGeneric('NG')).toBe(false);
    expect(editor.save().modele).toEqual(baseline.modele);

    answer = { objet: objet('APP-X', 'Boutique', 'application'), schemaType: TYPES[ 1 ] };

    await expect(editor.attachGeneric('NG')).rejects.toThrow(/ApplicationComponent/);
    expect(editor.save().modele).toEqual(baseline.modele);
    expect(commandStack().canUndo()).toBe(false);
  });

  it('associer un lien dessiné à une relation : elle prend sa place, annulable', async () => {
    const relation = {
      cle: 'REL-AE', type: 'declenchement', source: 'EL-A', cible: 'EL-E', nom: 'déclenche'
    };
    const connect = vi.fn(async () => ({
      relations: [ { data: relation } ],
      schemasType: [ TYPES[ 2 ] ],
      regles: [ { type: 'declenchement', name: '$.nom' } ]
    }));

    await build({
      connect,
      attach: async () => ({ objet: objet('EL-E', 'Évaluation'), schemaType: TYPES[ 0 ] })
    });

    // an end is still generic: not associable yet
    await expect(editor.associateLink('CG')).rejects.toThrow(/extrémités/);

    await editor.attachGeneric('NG');

    const [ link ] = drawnLinks();
    const path = link.waypoints.map((point) => ({ x: point.x, y: point.y }));
    const afterAttach = editor.save();

    await editor.associateLink('CG');

    expect(connect).toHaveBeenCalledWith('EL-A', 'EL-E');
    expect(drawnLinks()).toHaveLength(0);

    const placed = registry().getAll().find((element) =>
      element.waypoints && element.businessObject?.hostKey === 'REL-AE');
    expect(placed.waypoints.map((point) => ({ x: point.x, y: point.y }))).toEqual(path);

    const { modele, nouvellesRelations } = editor.save();
    expect(vue(modele).connexions).toHaveLength(1);
    expect(vue(modele).connexions[ 0 ]).toMatchObject({ relationship: 'REL-AE', de: 'NA', vers: 'NG' });
    expect(nouvellesRelations).toEqual([ relation ]);

    // one undo: the drawn link is back
    commandStack().undo();

    const annule = editor.save();
    expect(annule.modele).toEqual(afterAttach.modele);
    expect(annule.nouvellesRelations).toEqual([]);
    expect(drawnLinks()).toHaveLength(1);
  });

  it('associer par la grille : le formulaire de nouvelle relation remplace le lien dessiné', async () => {
    // the relation type shows two labels: its name and a literal
    const withLabels = (m) => {
      m.types[ 2 ].data[ 'x-etiquettes' ] = [ { valeur: '$.nom' }, { valeur: 'à créer' } ];
      return m;
    };

    await build({
      allowedRelations: () => [ DECLENCHEMENT ],
      attach: async () => ({ objet: objet('EL-E', 'Évaluation'), schemaType: TYPES[ 0 ] })
    }, {}, withLabels);

    await editor.attachGeneric('NG');

    diagram().get('selection').select(drawnLinks()[ 0 ]);

    const bouton = [ ...grille().querySelectorAll('.ua-grille-actions button') ]
      .find((b) => b.textContent === 'Associer à une relation');
    expect(bouton.disabled).toBe(false);

    bouton.click();
    await tick();

    const form = grille().querySelector('form');
    const cle = form.querySelector('input[name="cle"]');
    cle.value = 'REL-AE';
    form.querySelector('input[name="nom"]').value = 'déclenche';
    cle.dispatchEvent(new Event('input', { bubbles: true }));
    form.querySelector('.ua-bouton-valider').click();
    await tick();

    expect(drawnLinks()).toHaveLength(0);

    // the labels of its type, read from the new relation itself
    const placed = registry().getAll().find((element) =>
      element.waypoints && element.businessObject?.hostKey === 'REL-AE');
    expect(placed.labels.map((label) => label.name)).toEqual([ 'déclenche', 'à créer' ]);

    const { modele, nouvellesRelations } = editor.save();
    expect(vue(modele).connexions).toEqual([
      expect.objectContaining({ relationship: 'REL-AE', de: 'NA', vers: 'NG' })
    ]);
    expect(nouvellesRelations.map((r) => r.cle)).toEqual([ 'REL-AE' ]);

    commandStack().undo();
    expect(drawnLinks()).toHaveLength(1);
    expect(editor.save().nouvellesRelations).toEqual([]);
  });

  it('les exports texte et Open Group marquent la maquette', async () => {
    await build();

    const mermaid = await editor.exportDiagram({ format: 'mermaid' });
    expect(mermaid.content).toContain('maquette');
    expect(mermaid.content).toContain('stroke-dasharray');
    // the drawn link: a relation of its type, not marked
    expect(mermaid.content).toContain('|"Triggering"|');

    const plantuml = await editor.exportDiagram({ format: 'plantuml' });
    expect(plantuml.content).toContain('«maquette»');

    const exchange = editor.exportExchange();
    expect(exchange).toContain('maquette');
    expect(exchange).toContain('Évaluer');
  });

  it('copier-coller : l\'élément générique et son lien sont collés comme nouveaux', async () => {
    await build();

    diagram().get('selection').select([ shape('n-VUE-1-NA'), shape('n-VUE-1-NG') ]);
    expect(editor.copy()).toBe(3);

    await editor.setCurrentVue('VUE-2');
    const report = await editor.paste();

    expect(report.placed).toEqual([ 'EL-A' ]);
    expect(report.generics).toBe(2);

    const brouillon = vue(editor.save().modele, 'VUE-2');
    expect(brouillon.noeuds.filter((n) => n.generique).map((n) => n.generique)).toEqual([
      { type: 'processus', archimate: 'BusinessProcess', nom: 'Évaluer' }
    ]);
    expect(brouillon.connexions.map((c) => c.generique)).toEqual([
      { type: 'declenchement', archimate: 'Triggering', nom: 'puis' }
    ]);

    // one undo removes the whole paste
    commandStack().undo();
    expect(vue(editor.save().modele, 'VUE-2').noeuds || []).toEqual([]);
  });

  it('en lecture seule : affiché, sans action', async () => {
    await build({ attach: () => null }, { readOnly: true });

    diagram().get('selection').select(shape('n-VUE-1-NG'));

    expect(grille().querySelector('.ua-grille-generique')).toBeTruthy();
    expect(grille().querySelector('.ua-grille-actions')).toBeFalsy();
    await expect(editor.attachGeneric('NG')).rejects.toThrow(/lecture seule/);
  });
});
