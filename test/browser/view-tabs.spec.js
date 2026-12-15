import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { userEvent } from 'vitest/browser';

import { load as parseYaml } from 'js-yaml';

import { UrbanArchimateEditor } from '../../src/editor/UrbanArchimateEditor.ts';

import exampleYaml from '../../examples/boutique/modele-hydrate.yaml?raw';

function createContainer() {
  const container = document.createElement('div');
  container.style.width = '1400px';
  container.style.height = '800px';
  document.body.appendChild(container);
  return container;
}

/** The boutique example, plus a second view placing APP-BOUTIQUE. */
function modelWithTwoViews() {
  const model = parseYaml(exampleYaml);

  model.vues.push({
    id: 'VUE-B',
    nom: 'Vue B',
    point_de_vue: 'organisation',
    noeuds: [ { id: 'NB1', element: 'APP-BOUTIQUE' } ]
  });

  model.graphique.data.vues['VUE-B'] = {
    noeuds: { NB1: { x: 60, y: 80, l: 150, h: 60 } }
  };

  return model;
}

const DROP = {
  'OBJ-FACTURE': {
    objet: {
      chemin: 'cartographie/objets/document-metier/obj-facture.yaml',
      data: { cle: 'OBJ-FACTURE', type: 'document-metier', nom: 'Facture' }
    }
  },
  'OBJ-PANIER': {
    objet: {
      chemin: 'cartographie/objets/document-metier/obj-panier.yaml',
      data: { cle: 'OBJ-PANIER', type: 'document-metier', nom: 'Panier' }
    }
  }
};

describe('gérer les vues d\'un modèle', () => {

  let container, editor, toolboxDelegate;

  beforeEach(async () => {
    container = createContainer();

    toolboxDelegate = vi.fn(async () => [ {
      id: 'objets',
      libelle: 'Objets',
      outils: [
        { cle: 'OBJ-FACTURE', libelle: 'Facture' },
        { cle: 'OBJ-PANIER', libelle: 'Panier' }
      ]
    } ]);

    editor = new UrbanArchimateEditor({
      container,
      delegates: {
        toolbox: toolboxDelegate,
        drop: async (cle) => DROP[ cle ]
      }
    });

    await editor.load(modelWithTwoViews());
  });

  afterEach(() => {
    editor.destroy();
    container.remove();
  });

  async function poser(cle, x, y) {
    container.querySelector(`.ua-outil[data-cle="${ cle }"]`).click();
    const canvasHost = container.querySelector('.ua-canvas');
    const rect = canvasHost.getBoundingClientRect();
    canvasHost.dispatchEvent(new MouseEvent('click', {
      bubbles: true, clientX: rect.left + x, clientY: rect.top + y
    }));
    await new Promise((r) => setTimeout(r, 30));
  }

  it('la barre d\'onglets liste les vues avec leur point de vue ; cliquer change de vue', async () => {
    const onglets = [ ...container.querySelectorAll('.ua-vue-onglet') ];
    expect(onglets.map((o) => o.dataset.vueId)).toEqual([
      'VUE-COOPERATION', 'VUE-B' ]);

    expect(onglets[0].textContent).toContain('Coopération applicative');
    expect(onglets[0].textContent).toContain('application-cooperation');
    expect(onglets[0].classList.contains('ua-vue-active')).toBe(true);

    // changer de vue par le clic
    onglets[1].querySelector('.ua-vue-nom').click();
    await new Promise((r) => setTimeout(r, 30));

    const registry = editor.getDiagram().get('elementRegistry');
    expect(registry.get('n-VUE-B-NB1')).toBeTruthy();
    expect(registry.get('n-VUE-COOPERATION-N1')).toBeFalsy();
    expect(editor.currentVue.id).toBe('VUE-B');
  });

  it('au changement de vue, la boîte à outils est redemandée à l\'hôte avec le point de vue (critère 4)', async () => {
    toolboxDelegate.mockClear();

    await editor.setCurrentVue('VUE-B');

    expect(toolboxDelegate).toHaveBeenCalledTimes(1);
    expect(toolboxDelegate).toHaveBeenCalledWith(expect.objectContaining({
      pointDeVue: 'organisation',
      vueId: 'VUE-B'
    }));
  });

  it('ajouter « Vue métier », y poser deux objets, enregistrer : deux vues de plus et leurs entrées graphiques (critère 1)', async () => {
    await editor.addVue('Vue métier', 'business-process-cooperation');

    expect(editor.currentVue.nom).toBe('Vue métier');

    await poser('OBJ-FACTURE', 300, 200);
    await poser('OBJ-PANIER', 600, 200);

    const { modele, graphique } = editor.save();

    expect(modele.vues.map((v) => v.id)).toEqual([
      'VUE-COOPERATION', 'VUE-B', 'VUE-VUE-METIER' ]);

    const nouvelle = modele.vues[2];
    expect(nouvelle.nom).toBe('Vue métier');
    expect(nouvelle.point_de_vue).toBe('business-process-cooperation');
    expect(nouvelle.noeuds.map((n) => n.element)).toEqual([
      'OBJ-FACTURE', 'OBJ-PANIER' ]);

    expect(Object.keys(graphique.vues).sort()).toEqual([
      'VUE-B', 'VUE-COOPERATION', 'VUE-VUE-METIER' ]);
  });

  it('supprimer une vue dont un objet figure aussi dans une autre : l\'objet reste retenu (critère 2)', async () => {
    await editor.deleteVue('VUE-B');

    const { modele, graphique } = editor.save();

    expect(modele.vues.map((v) => v.id)).toEqual([ 'VUE-COOPERATION' ]);
    expect(modele.elements).toContain('APP-BOUTIQUE');

    // l'entrée graphique de la vue supprimée disparaît
    expect(Object.keys(graphique.vues)).toEqual([ 'VUE-COOPERATION' ]);
  });

  it('supprimer la dernière vue où figure un objet : il sort du modèle à l\'enregistrement (critère 3)', async () => {
    // OBJ-COMMANDE et API-CATALOGUE ne figurent que dans VUE-COOPERATION
    await editor.deleteVue('VUE-COOPERATION');

    const { modele } = editor.save();

    expect(modele.elements).toEqual([ 'APP-BOUTIQUE' ]);
    expect(modele.relationships).toEqual([]);
    expect(modele.documents).toEqual([
      'cartographie/objets/application/app-boutique.yaml' ]);

    // la vue restante est affichée
    expect(editor.currentVue.id).toBe('VUE-B');
  });

  it('renommer une vue ; suppression en deux temps dans la barre', async () => {
    editor.renameVue('VUE-B', 'Vue organisation');

    expect(editor.save().modele.vues[1].nom).toBe('Vue organisation');
    expect(container.textContent).toContain('Vue organisation');

    // suppression : premier clic = confirmation, second = suppression
    const onglet = [ ...container.querySelectorAll('.ua-vue-onglet') ]
      .find((o) => o.dataset.vueId === 'VUE-B');
    const bouton = onglet.querySelector('.ua-vue-supprimer');

    bouton.click();
    expect(bouton.textContent).toContain('Confirmer');
    expect(editor.save().modele.vues.length).toBe(2);

    bouton.click();
    await new Promise((r) => setTimeout(r, 30));

    expect(editor.save().modele.vues.length).toBe(1);
  });
});

describe('« + » confié à l\'hôte : le délégué addView', () => {

  let container, editor, toolboxDelegate;

  async function create({ addView, readOnly = false } = {}) {
    container = createContainer();
    toolboxDelegate = vi.fn(async () => []);
    editor = new UrbanArchimateEditor({
      container,
      readOnly,
      delegates: { toolbox: toolboxDelegate, ...(addView ? { addView } : {}) }
    });
    await editor.load(modelWithTwoViews());
  }

  /** A real mouse click on « + » (a dispatched event would not prove the gesture). */
  async function clickPlus() {
    await userEvent.click(container.querySelector('.ua-vue-ajouter'));
    await new Promise((r) => setTimeout(r, 30));
  }

  const views = () => editor.save().modele.vues.map((v) => v.id);

  afterEach(() => {
    editor.destroy();
    container.remove();
  });

  it('le délégué est appelé une fois, avec les vues ; le formulaire texte n\'apparaît pas (critère 1)', async () => {
    const addView = vi.fn(async () => null);
    await create({ addView });

    await clickPlus();

    expect(addView).toHaveBeenCalledTimes(1);
    expect(addView).toHaveBeenCalledWith({ vues: [
      { id: 'VUE-COOPERATION', nom: 'Coopération applicative', point_de_vue: 'application-cooperation' },
      { id: 'VUE-B', nom: 'Vue B', point_de_vue: 'organisation' }
    ] });
    expect(container.querySelector('.ua-vue-ajout-formulaire')).toBeNull();
  });

  it('la vue rendue est créée et ouverte, avec son point de vue ; la boîte à outils suit (critère 2)', async () => {
    const changed = vi.fn();
    await create({ addView: async () => ({ nom: 'Flux colis', pointDeVue: 'application-cooperation' }) });
    editor.on('changed', changed);
    toolboxDelegate.mockClear();

    await clickPlus();

    expect(editor.currentVue.nom).toBe('Flux colis');
    const nouvelle = editor.save().modele.vues.find((v) => v.nom === 'Flux colis');
    expect(nouvelle.point_de_vue).toBe('application-cooperation');
    expect(toolboxDelegate).toHaveBeenCalledWith(expect.objectContaining({
      pointDeVue: 'application-cooperation', vueId: nouvelle.id }));
    expect(changed).toHaveBeenCalled();
  });

  it('null : aucune vue créée, aucun « changed » (critère 3)', async () => {
    const changed = vi.fn();
    await create({ addView: () => null });
    editor.on('changed', changed);

    await clickPlus();

    expect(views()).toEqual([ 'VUE-COOPERATION', 'VUE-B' ]);
    expect(changed).not.toHaveBeenCalled();
  });

  it('délégué en erreur ou réponse mal formée : rien n\'est créé, l\'erreur est dite, la barre reste utilisable (critère 4)', async () => {
    let answer = () => { throw new Error('fenêtre indisponible'); };
    await create({ addView: async () => answer() });

    await clickPlus();
    expect(views()).toEqual([ 'VUE-COOPERATION', 'VUE-B' ]);
    expect(container.textContent).toContain('fenêtre indisponible');

    answer = () => ({ nom: '   ' });
    await clickPlus();
    expect(views()).toEqual([ 'VUE-COOPERATION', 'VUE-B' ]);
    expect(container.textContent).toContain('« nom » doit être un texte non vide');

    // la barre répond encore : une bonne réponse ajoute la vue
    answer = () => ({ nom: 'Vue C' });
    await clickPlus();
    expect(views()).toEqual([ 'VUE-COOPERATION', 'VUE-B', 'VUE-VUE-C' ]);
    expect(editor.save().modele.vues[2].point_de_vue).toBeUndefined();
  });

  it('deux clics pendant que la fenêtre de l\'hôte est ouverte : une seule demande', async () => {
    let close;
    const addView = vi.fn(() => new Promise((resolve) => { close = resolve; }));
    await create({ addView });

    await clickPlus();
    await clickPlus();
    expect(addView).toHaveBeenCalledTimes(1);

    close({ nom: 'Unique' });
    await new Promise((r) => setTimeout(r, 30));
    expect(views()).toEqual([ 'VUE-COOPERATION', 'VUE-B', 'VUE-UNIQUE' ]);
  });

  it('sans le délégué : le formulaire de la barre, comme avant (critère 5)', async () => {
    await create();

    await clickPlus();

    expect(container.querySelector('.ua-vue-ajout-formulaire')).not.toBeNull();
  });

  it('lecture seule : le délégué n\'est jamais appelé (critère 6)', async () => {
    const addView = vi.fn(async () => ({ nom: 'Interdite' }));
    await create({ addView, readOnly: true });

    const plus = container.querySelector('.ua-vue-ajouter');
    if (plus && plus.getClientRects().length > 0) {
      await clickPlus();
    }

    expect(addView).not.toHaveBeenCalled();
    expect(views()).toEqual([ 'VUE-COOPERATION', 'VUE-B' ]);
  });
});

describe('onglets : renommer par un vrai double-clic à la souris (bug c835b3d3)', () => {

  let container, editor, events, toolboxDelegate;

  async function create({ readOnly = false } = {}) {
    container = createContainer();
    toolboxDelegate = vi.fn(async () => []);
    editor = new UrbanArchimateEditor({
      container, readOnly, delegates: { toolbox: toolboxDelegate }
    });
    await editor.load(modelWithTwoViews());

    events = [];
    editor.on('vue.changed', (detail) => events.push(detail));
    toolboxDelegate.mockClear();
  }

  afterEach(() => {
    editor.destroy();
    container.remove();
  });

  const label = (vueId) => container
    .querySelector(`.ua-vue-onglet[data-vue-id="${ vueId }"] .ua-vue-nom`);
  const field = () => container.querySelector('input.ua-vue-renommer');
  const settle = () => new Promise((resolve) => setTimeout(resolve, 80));
  const names = () => editor.save().modele.vues.map((vue) => vue.nom);

  // the gestures are real mouse input (Playwright), not dispatched
  // events: a dispatched `dblclick` is what let the defect through

  it('onglet actif : le champ s\'ouvre avec le nom ; Entrée renomme, Échap annule (critère 1)', async () => {
    await create();

    await userEvent.dblClick(label('VUE-COOPERATION'));
    await settle();

    expect(field()).not.toBeNull();
    expect(field().value).toBe('Coopération applicative');
    expect(document.activeElement).toBe(field());

    await userEvent.fill(field(), 'Coopération');
    await userEvent.keyboard('{Enter}');

    expect(field()).toBeNull();
    expect(names()).toEqual([ 'Coopération', 'Vue B' ]);
    expect(label('VUE-COOPERATION').textContent).toBe('Coopération');

    // Échap : rien ne change
    await userEvent.dblClick(label('VUE-COOPERATION'));
    await settle();
    await userEvent.fill(field(), 'Autre nom');
    await userEvent.keyboard('{Escape}');

    expect(field()).toBeNull();
    expect(names()).toEqual([ 'Coopération', 'Vue B' ]);
    expect(label('VUE-COOPERATION').textContent).toBe('Coopération');
    expect(events).toEqual([]);
  });

  it('onglet inactif : la vue s\'affiche et le champ s\'ouvre sur elle (critère 2)', async () => {
    await create();

    await userEvent.dblClick(label('VUE-B'));
    await settle();

    expect(editor.currentVue.id).toBe('VUE-B');
    expect(events).toEqual([ { vueId: 'VUE-B' } ]);
    expect(container.querySelector('.ua-vue-active').dataset.vueId).toBe('VUE-B');

    // le champ est sur l'onglet de la vue B, toujours ouvert une fois
    // la vue affichée
    expect(field()?.closest('.ua-vue-onglet').dataset.vueId).toBe('VUE-B');
    expect(field().value).toBe('Vue B');

    await userEvent.fill(field(), 'Vue organisation');
    await userEvent.keyboard('{Enter}');

    expect(names()).toEqual([ 'Coopération applicative', 'Vue organisation' ]);
  });

  it('un simple clic sur l\'onglet actif ne redessine rien et ne bouge pas la vue (critère 3)', async () => {
    await create();

    const canvas = editor.getDiagram().get('canvas');
    canvas.zoom(0.7);
    canvas.scroll({ dx: 35, dy: -20 });

    const viewbox = JSON.stringify(canvas.viewbox());
    const before = label('VUE-COOPERATION');

    await userEvent.click(before);
    await settle();

    expect(label('VUE-COOPERATION')).toBe(before);
    expect(JSON.stringify(canvas.viewbox())).toBe(viewbox);
    expect(events).toEqual([]);
    expect(toolboxDelegate).not.toHaveBeenCalled();
    expect(field()).toBeNull();
  });

  it('un simple clic sur un onglet inactif change de vue, sans champ (critère 4)', async () => {
    await create();

    await userEvent.click(label('VUE-B'));
    await settle();

    expect(editor.currentVue.id).toBe('VUE-B');
    expect(events).toEqual([ { vueId: 'VUE-B' } ]);
    expect(container.querySelector('.ua-vue-active').dataset.vueId).toBe('VUE-B');
    expect(field()).toBeNull();

    // et retour
    await userEvent.click(label('VUE-COOPERATION'));
    await settle();
    expect(editor.currentVue.id).toBe('VUE-COOPERATION');
  });

  it('quitter le champ (clic ailleurs) garde le nouveau nom', async () => {
    await create();

    await userEvent.dblClick(label('VUE-B'));
    await settle();
    await userEvent.fill(field(), 'Vue B bis');
    await userEvent.click(container.querySelector('.ua-canvas'));

    expect(field()).toBeNull();
    expect(names()).toEqual([ 'Coopération applicative', 'Vue B bis' ]);
  });

  it('champ ouvert, clic sur un autre onglet : le champ se ferme et la vue change', async () => {
    await create();

    await userEvent.dblClick(label('VUE-B'));
    await settle();
    expect(field()).not.toBeNull();

    await userEvent.click(label('VUE-COOPERATION'));
    await settle();

    expect(field()).toBeNull();
    expect(editor.currentVue.id).toBe('VUE-COOPERATION');
    expect(label('VUE-B').textContent).toBe('Vue B');
    expect(names()).toEqual([ 'Coopération applicative', 'Vue B' ]);
  });

  it('lecture seule : pas de champ de renommage, le changement de vue reste', async () => {
    await create({ readOnly: true });

    await userEvent.dblClick(label('VUE-B'));
    await settle();

    expect(field()).toBeNull();
    expect(editor.currentVue.id).toBe('VUE-B');
    expect(names()).toEqual([ 'Coopération applicative', 'Vue B' ]);
  });
});
