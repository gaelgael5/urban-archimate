import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

import { UrbanArchimateEditor } from '../../src/editor/UrbanArchimateEditor.ts';

import {
  MODELES,
  hydrate,
  toolbox,
  drop,
  allowedRelations,
  delegates
} from '../../site/hote.ts';

function createContainer() {
  const container = document.createElement('div');
  container.style.width = '1400px';
  container.style.height = '800px';
  document.body.appendChild(container);
  return container;
}

describe('page de démonstration — l\'hôte boutique en ligne', () => {

  let container, editor;

  beforeEach(() => {
    container = createContainer();
  });

  afterEach(() => {
    editor?.destroy();
    editor = null;
    container.remove();
  });

  it('hydrate les deux modèles d\'exemple et le composant les charge sans avertissement', async () => {
    expect(MODELES.length).toBe(2);

    for (const chemin of MODELES) {
      const hydrated = hydrate(chemin);

      const localContainer = createContainer();
      const localEditor = new UrbanArchimateEditor({
        container: localContainer, delegates: delegates()
      });

      const { warnings } = await localEditor.load(hydrated);
      expect(warnings, chemin).toEqual([]);

      localEditor.destroy();
      localContainer.remove();
    }
  });

  it('la boîte à outils de la démo fournit groupes, libellés, icônes et clés', () => {
    const groupes = toolbox();

    expect(groupes.length).toBe(5);

    // the generic tools (mock-up): one per element type, typed
    const maquette = groupes.find((groupe) => groupe.id === 'maquette');
    expect(maquette.outils.length).toBe(10);
    expect(maquette.outils.find((outil) => outil.cle === 'GENERIQUE-PROCESSUS-DE-VENTE').generique)
      .toEqual({ type: 'processus-de-vente', archimate: 'BusinessProcess' });

    const jonctions = groupes.find((groupe) => groupe.id === 'jonctions');
    expect(jonctions.outils.map((outil) => outil.cle)).toEqual(
      [ 'JCT-MODE-LIVRAISON', 'JCT-SYNCHRO' ]);

    const outils = groupes.flatMap((groupe) => groupe.outils);
    expect(outils.length).toBeGreaterThanOrEqual(12);

    for (const outil of outils) {
      expect(outil.cle).toBeTruthy();
      expect(outil.libelle).toBeTruthy();
      expect(outil.icone).toContain('<svg');
    }
  });

  it('maquette : relations permises par type, rattachement par le choix de la page', async () => {
    const choose = vi.fn(async (generique, candidats) => candidats[ 0 ].cle);
    const demoDelegates = delegates(choose);

    expect(demoDelegates.allowedGenericRelations(
      { type: 'processus-de-vente', archimate: 'BusinessProcess' },
      { type: 'document-metier', archimate: 'BusinessObject', cle: 'OBJ-COMMANDE' }
    ).map((type) => type.type)).toEqual([ 'acces' ]);

    const result = await demoDelegates.attach(
      { type: 'processus-de-vente', archimate: 'BusinessProcess', nom: 'Évaluer' });

    expect(choose).toHaveBeenCalledTimes(1);
    expect(choose.mock.calls[ 0 ][ 1 ].every((objet) => objet.type === 'processus-de-vente')).toBe(true);
    expect(result.objet.data.type).toBe('processus-de-vente');

    // without a chooser, the page offers no attach
    expect(delegates().attach).toBeUndefined();
  });

  it('« + » des onglets : la page demande la vue dans sa fenêtre (délégué addView)', async () => {
    const ask = vi.fn(async () => ({ nom: 'Flux colis', pointDeVue: 'application-cooperation' }));

    expect(await delegates(undefined, ask).addView({ vues: [] }))
      .toEqual({ nom: 'Flux colis', pointDeVue: 'application-cooperation' });
    expect(ask).toHaveBeenCalledTimes(1);

    // without an asker, the component keeps its own form
    expect(delegates().addView).toBeUndefined();
  });

  it('poser un objet depuis la boîte appelle le délégué de la démo et l\'affiche (critère 2)', async () => {
    const demoDelegates = delegates();
    const dropSpy = vi.fn(demoDelegates.drop);
    demoDelegates.drop = dropSpy;

    editor = new UrbanArchimateEditor({ container, delegates: demoDelegates });
    await editor.load(hydrate(MODELES[0]));

    // OBJ-FACTURE n'est pas dans le modèle métier : on le pose
    container.querySelector('.ua-outil[data-cle="OBJ-FACTURE"]').click();

    const canvasHost = container.querySelector('.ua-canvas');
    const rect = canvasHost.getBoundingClientRect();
    canvasHost.dispatchEvent(new MouseEvent('click', {
      bubbles: true, clientX: rect.left + 500, clientY: rect.top + 500
    }));
    await new Promise((r) => setTimeout(r, 30));

    expect(dropSpy).toHaveBeenCalledTimes(1);
    expect(dropSpy).toHaveBeenCalledWith('OBJ-FACTURE');

    const registry = editor.getDiagram().get('elementRegistry');
    const shape = registry.getAll().find(
      (element) => element.businessObject?.hostKey === 'OBJ-FACTURE');

    expect(shape).toBeTruthy();
    expect(shape.name).toBe('Facture');
  });

  it('tracer une relation et la remplir : elle apparaît dans « nouvelles relations » (critère 3)', async () => {
    editor = new UrbanArchimateEditor({ container, delegates: delegates() });
    await editor.load(hydrate(MODELES[0]));

    // la démo autorise acces entre un processus et un document métier
    const permis = allowedRelations('PRC-PREPARATION', 'OBJ-COMMANDE');
    expect(permis.map((type) => type.type)).toEqual([ 'acces' ]);

    const promise = editor.connectNodes(
      'n-VUE-PARCOURS-N-PREP', 'n-VUE-PARCOURS-N-CMD');
    await new Promise((r) => setTimeout(r, 10));

    const form = container.querySelector('.ua-grille form');
    form.querySelector('input[name="cle"]').value = 'REL-PREPARATION-LIT-COMMANDE';
    form.querySelector('input[name="nom"]').value = 'Lit la commande';
    form.querySelector('select[data-archimate="acces"]').value = 'Read';
    form.dispatchEvent(new Event('input', { bubbles: true }));
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await promise;

    const { nouvellesRelations } = editor.save();

    expect(nouvellesRelations).toEqual([ {
      cle: 'REL-PREPARATION-LIT-COMMANDE',
      type: 'acces',
      source: 'PRC-PREPARATION',
      cible: 'OBJ-COMMANDE',
      nom: 'Lit la commande',
      proprietes: { acces: 'Read' }
    } ]);
  });

  it('déplacer un nœud ne change que le graphique affiché (critère 4)', async () => {
    editor = new UrbanArchimateEditor({ container, delegates: delegates() });
    await editor.load(hydrate(MODELES[1]));

    const base = editor.save();

    const diagram = editor.getDiagram();
    const registry = diagram.get('elementRegistry');
    diagram.get('modeling').moveShape(
      registry.get('n-VUE-COUCHES-N-SERVEUR'), { x: 40, y: 20 });

    const { modele, graphique } = editor.save();

    expect(modele).toEqual(base.modele);
    expect(graphique.vues['VUE-COUCHES'].noeuds['N-SERVEUR'])
      .toEqual({ x: 360, y: 640, l: 200, h: 80 });
  });

  it('le délégué de pose de la démo refuse une clé inconnue', () => {
    expect(() => drop('OBJ-INCONNU')).toThrow(/OBJ-INCONNU/);
  });
});
