import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

// la feuille du composant, pour tester les états pilotés par le CSS
import '../../assets/urban-archimate-ui.css';

import { UrbanArchimateEditor } from '../../src/editor/UrbanArchimateEditor.ts';

import exampleYaml from '../../examples/boutique/modele-hydrate.yaml?raw';

const ICONE_SVG = '<svg viewBox="0 0 16 16"><rect width="16" height="16"/></svg>';

function buildToolbox() {
  const groupes = [
    {
      id: 'objets-application',
      libelle: 'Objets — Application',
      outils: [
        { cle: 'APP-PAIEMENT', libelle: 'Application Paiement', icone: ICONE_SVG },
        { cle: 'APP-STOCK', libelle: 'Application Stock', icone: ICONE_SVG },
        { cle: 'API-PAIEMENT', libelle: 'API Paiement', icone: ICONE_SVG },
        { cle: 'API-STOCK', libelle: 'API Stock', icone: ICONE_SVG }
      ]
    },
    {
      id: 'objets-metier',
      libelle: 'Objets — Métier',
      outils: [
        { cle: 'OBJ-FACTURE', libelle: 'Facture', icone: ICONE_SVG },
        { cle: 'OBJ-CLIENT', libelle: 'Client', icone: ICONE_SVG },
        { cle: 'OBJ-PANIER', libelle: 'Panier', icone: ICONE_SVG },
        { cle: 'OBJ-LIVRAISON', libelle: 'Livraison', icone: ICONE_SVG }
      ]
    },
    {
      id: 'relations-existantes',
      libelle: 'Relations existantes',
      outils: [
        { cle: 'REL-BOUTIQUE-LIT-FACTURE', libelle: 'Boutique lit Facture', icone: ICONE_SVG },
        { cle: 'REL-BOUTIQUE-ECRIT-COMMANDE', libelle: 'Boutique écrit Commande', icone: ICONE_SVG },
        { cle: 'REL-ERREUR', libelle: 'Relation en erreur', icone: ICONE_SVG },
        { cle: 'OBJ-ERREUR', libelle: 'Objet en erreur', icone: ICONE_SVG }
      ]
    }
  ];

  const objets = {
    'OBJ-FACTURE': {
      objet: {
        chemin: 'cartographie/objets/document-metier/obj-facture.yaml',
        data: { cle: 'OBJ-FACTURE', type: 'document-metier', nom: 'Facture' }
      }
    },
    'REL-BOUTIQUE-LIT-FACTURE': {
      objet: {
        chemin: 'cartographie/objets/acces/rel-boutique-lit-facture.yaml',
        data: {
          cle: 'REL-BOUTIQUE-LIT-FACTURE',
          type: 'acces',
          source: 'APP-BOUTIQUE',
          cible: 'OBJ-FACTURE',
          nom: 'Lit la facture',
          proprietes: { acces: 'Read' }
        }
      }
    }
  };

  return { groupes, objets };
}

function createContainer() {
  const container = document.createElement('div');
  container.style.width = '1200px';
  container.style.height = '800px';
  document.body.appendChild(container);
  return container;
}

function clickCanvas(container, offsetX = 300, offsetY = 300) {
  const canvasHost = container.querySelector('.ua-canvas');
  const rect = canvasHost.getBoundingClientRect();

  canvasHost.dispatchEvent(new MouseEvent('click', {
    bubbles: true,
    clientX: rect.left + offsetX,
    clientY: rect.top + offsetY
  }));

  // the placement flow is asynchronous (drop delegate)
  return new Promise((resolve) => setTimeout(resolve, 20));
}

describe('boîte à outils fournie par l\'hôte', () => {

  let container, editor, toolboxDelegate, dropDelegate;

  beforeEach(async () => {
    container = createContainer();

    const { groupes, objets } = buildToolbox();

    toolboxDelegate = vi.fn(async () => groupes);
    dropDelegate = vi.fn(async (cle) => {
      if (!objets[ cle ]) {
        throw new Error(`objet inconnu côté hôte : ${ cle }`);
      }
      return objets[ cle ];
    });

    editor = new UrbanArchimateEditor({
      container,
      delegates: { toolbox: toolboxDelegate, drop: dropDelegate }
    });

    await editor.load(exampleYaml);
  });

  afterEach(() => {
    editor.destroy();
    container.remove();
  });

  it('affiche les groupes et outils de l\'hôte avec libellé et icône ; la recherche filtre (critère 1)', () => {
    // le délégué a reçu le point de vue de la vue courante
    expect(toolboxDelegate).toHaveBeenCalledWith(expect.objectContaining({
      pointDeVue: 'application-cooperation',
      vueId: 'VUE-COOPERATION'
    }));

    const groupes = container.querySelectorAll('.ua-toolbox-groupe');
    // 3 groupes de l'hôte + le groupe « Vue » du composant
    expect(groupes.length).toBe(4);

    const outils = container.querySelectorAll('.ua-outil[data-kind="host"]');
    expect(outils.length).toBe(12);

    const facture = [ ...outils ].find((o) => o.dataset.cle === 'OBJ-FACTURE');
    expect(facture.textContent).toContain('Facture');
    expect(facture.querySelector('.ua-outil-icone svg')).toBeTruthy();

    // recherche
    const recherche = container.querySelector('.ua-toolbox-recherche');
    recherche.value = 'paiement';
    recherche.dispatchEvent(new Event('input'));

    const visibles = container.querySelectorAll('.ua-outil');
    expect(visibles.length).toBe(2);
    expect([ ...visibles ].every(
      (o) => o.textContent.toLowerCase().includes('paiement'))).toBe(true);
  });

  it('poser un outil appelle le délégué une fois avec la clé ; l\'élément apparaît avec le nom de la règle (critère 2)', async () => {
    const bouton = container.querySelector('.ua-outil[data-cle="OBJ-FACTURE"]');
    bouton.click();

    await clickCanvas(container);

    expect(dropDelegate).toHaveBeenCalledTimes(1);
    expect(dropDelegate).toHaveBeenCalledWith('OBJ-FACTURE');

    const registry = editor.getDiagram().get('elementRegistry');
    const shape = registry.getAll().find(
      (element) => element.businessObject &&
        element.businessObject.hostKey === 'OBJ-FACTURE');

    expect(shape).toBeTruthy();
    expect(shape.name).toBe('Facture');
    expect(shape.type).toBe('BusinessObject');

    // l'enregistrement reflète la pose
    const { modele } = editor.save();
    expect(modele.elements).toContain('OBJ-FACTURE');
    expect(modele.documents).toContain(
      'cartographie/objets/document-metier/obj-facture.yaml');
    expect(modele.vues[0].noeuds.some((n) => n.element === 'OBJ-FACTURE')).toBe(true);
  });

  it('masquer la boîte à outils la fait disparaître ; l\'icône sur le dessin la ramène', () => {
    const toolbox = container.querySelector('.ua-toolbox');
    const rouvrir = container.querySelector('.ua-canvas .ua-toolbox-rouvrir');

    // dépliée : panneau visible, icône de réouverture cachée
    expect(getComputedStyle(toolbox).display).not.toBe('none');
    expect(getComputedStyle(rouvrir).display).toBe('none');

    toolbox.querySelector('.ua-toolbox-replier').click();

    // repliée : plus de panneau du tout, l'icône flotte sur le dessin
    expect(getComputedStyle(toolbox).display).toBe('none');
    expect(getComputedStyle(rouvrir).display).not.toBe('none');

    rouvrir.click();

    expect(getComputedStyle(toolbox).display).not.toBe('none');
    expect(getComputedStyle(rouvrir).display).toBe('none');
  });

  it('la boîte est redemandée quand les éléments posés changent, avec leurs clés', async () => {
    // le chargement a déjà appelé le délégué, avec les clés posées
    const premierContexte = toolboxDelegate.mock.calls.at(-1)[ 0 ];
    expect(premierContexte.vueId).toBe('VUE-COOPERATION');
    expect(premierContexte.elementsVue).toContain('APP-BOUTIQUE');
    expect(premierContexte.elements).toContain('APP-BOUTIQUE');
    expect(premierContexte.elements).not.toContain('OBJ-FACTURE');

    const appelsAvant = toolboxDelegate.mock.calls.length;

    // poser un objet : la boîte est redemandée, sa clé dans le contexte
    container.querySelector('.ua-outil[data-cle="OBJ-FACTURE"]').click();
    await clickCanvas(container);
    await new Promise((resolve) => setTimeout(resolve, 400));

    expect(toolboxDelegate.mock.calls.length).toBe(appelsAvant + 1);
    const apresPose = toolboxDelegate.mock.calls.at(-1)[ 0 ];
    expect(apresPose.elements).toContain('OBJ-FACTURE');
    expect(apresPose.elementsVue).toContain('OBJ-FACTURE');

    // annuler la pose : redemandée sans la clé
    editor.getDiagram().get('commandStack').undo();
    await new Promise((resolve) => setTimeout(resolve, 400));

    const apresUndo = toolboxDelegate.mock.calls.at(-1)[ 0 ];
    expect(apresUndo.elements).not.toContain('OBJ-FACTURE');

    // un déplacement ne change pas l'ensemble : pas d'appel de plus
    const appels = toolboxDelegate.mock.calls.length;
    const registry = editor.getDiagram().get('elementRegistry');
    editor.getDiagram().get('modeling').moveShape(
      registry.get('n-VUE-COOPERATION-N1'), { x: 12, y: 8 });
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(toolboxDelegate.mock.calls.length).toBe(appels);

    // refreshToolbox force un appel immédiat
    await editor.refreshToolbox();
    expect(toolboxDelegate.mock.calls.length).toBe(appels + 1);
  });

  it('chaque groupe d\'outils se replie et se déplie par son en-tête, état conservé', async () => {
    const groupe = (id) => [ ...container.querySelectorAll('.ua-toolbox-groupe') ]
      .find((section) => section.querySelector('.ua-toolbox-groupe-titre')
        .textContent.includes(id));

    const application = groupe('Objets — Application');
    const entete = application.querySelector('.ua-toolbox-groupe-titre');
    const outil = application.querySelector('.ua-outil');

    // déplié au chargement, avec le nombre d'outils
    expect(entete.getAttribute('aria-expanded')).toBe('true');
    expect(entete.querySelector('.ua-toolbox-compte').textContent).toBe('4');
    expect(getComputedStyle(outil).display).not.toBe('none');

    // replier : ses outils disparaissent, les autres groupes restent
    entete.click();
    expect(entete.getAttribute('aria-expanded')).toBe('false');
    expect(getComputedStyle(outil).display).toBe('none');
    expect(getComputedStyle(
      groupe('Objets — Métier').querySelector('.ua-outil')).display)
      .not.toBe('none');

    // un filtre montre les outils correspondants même repliés
    const recherche = container.querySelector('.ua-toolbox-recherche');
    recherche.value = 'paiement';
    recherche.dispatchEvent(new Event('input'));

    const sousFiltre = groupe('Objets — Application');
    expect(getComputedStyle(sousFiltre.querySelector('.ua-outil')).display)
      .not.toBe('none');

    // en l'effaçant, le groupe retrouve son état replié
    recherche.value = '';
    recherche.dispatchEvent(new Event('input'));
    expect(getComputedStyle(
      groupe('Objets — Application').querySelector('.ua-outil')).display)
      .toBe('none');

    // un changement de vue renvoie les mêmes groupes : état conservé
    await editor.addVue('Essai', 'layered');
    const apres = groupe('Objets — Application');
    expect(apres.querySelector('.ua-toolbox-groupe-titre')
      .getAttribute('aria-expanded')).toBe('false');
  });

  it('mode accordéon : tous repliés au chargement, un seul ouvert à la fois', async () => {
    const { groupes, objets } = buildToolbox();
    const delegue = vi.fn(async () => groupes);
    const drop = vi.fn(async (cle) => objets[ cle ]);

    const container2 = createContainer();
    const editor2 = new UrbanArchimateEditor({
      container: container2,
      delegates: { toolbox: delegue, drop },
      toolboxAccordeon: true
    });

    try {
      await editor2.load(exampleYaml);

      const entetes = () => [ ...container2.querySelectorAll(
        '.ua-toolbox-groupe-titre') ];
      const ouverts = () => entetes().filter(
        (entete) => entete.getAttribute('aria-expanded') === 'true');
      const entete = (nom) => entetes().find(
        (element) => element.textContent.includes(nom));

      // au chargement, tout est replié
      expect(ouverts()).toEqual([]);

      // ouvrir « Application » puis « Métier » : un seul ouvert
      entete('Objets — Application').click();
      expect(ouverts().length).toBe(1);
      expect(ouverts()[ 0 ].textContent).toContain('Objets — Application');

      entete('Objets — Métier').click();
      expect(ouverts().length).toBe(1);
      expect(ouverts()[ 0 ].textContent).toContain('Objets — Métier');

      // replier le groupe ouvert : tout replié
      entete('Objets — Métier').click();
      expect(ouverts()).toEqual([]);

      // le groupe ouvert survit à un rafraîchissement des groupes
      entete('Objets — Application').click();
      await editor2.refreshToolbox();
      expect(ouverts().length).toBe(1);
      expect(ouverts()[ 0 ].textContent).toContain('Objets — Application');

      // le groupe ouvert disparaît des groupes : tout replié
      delegue.mockImplementation(async () => groupes.filter(
        (groupe) => groupe.id !== 'objets-application'));
      await editor2.refreshToolbox();
      expect(ouverts()).toEqual([]);

      // le filtre montre les correspondances malgré l'accordéon,
      // l'effacer rend l'état replié
      const recherche = container2.querySelector('.ua-toolbox-recherche');
      recherche.value = 'facture';
      recherche.dispatchEvent(new Event('input'));
      expect(container2.querySelectorAll('.ua-outil').length)
        .toBeGreaterThan(0);
      expect(getComputedStyle(
        container2.querySelector('.ua-outil')).display).not.toBe('none');

      recherche.value = '';
      recherche.dispatchEvent(new Event('input'));
      expect(ouverts()).toEqual([]);
    } finally {
      editor2.destroy();
      container2.remove();
    }
  });

  it('la boîte à outils se redimensionne par sa poignée', () => {
    const toolbox = container.querySelector('.ua-toolbox');
    const poignee = toolbox.nextElementSibling;
    expect(poignee.classList.contains('ua-poignee')).toBe(true);

    const avant = toolbox.getBoundingClientRect().width;

    poignee.dispatchEvent(new PointerEvent('pointerdown', {
      bubbles: true, button: 0, pointerId: 1, clientX: 300, clientY: 300
    }));
    window.dispatchEvent(new PointerEvent('pointermove', {
      bubbles: true, pointerId: 1, clientX: 380, clientY: 300
    }));
    window.dispatchEvent(new PointerEvent('pointerup', {
      bubbles: true, pointerId: 1, clientX: 380, clientY: 300
    }));

    expect(toolbox.getBoundingClientRect().width).toBeCloseTo(avant + 80, 0);
  });

  it('glisser-déposer un outil sur le dessin le pose à l\'endroit du dépôt', async () => {
    const bouton = container.querySelector('.ua-outil[data-cle="OBJ-FACTURE"]');
    const canvasHost = container.querySelector('.ua-canvas');
    const rect = canvasHost.getBoundingClientRect();
    const depot = { x: rect.left + 500, y: rect.top + 320 };

    const debut = bouton.getBoundingClientRect();
    bouton.dispatchEvent(new PointerEvent('pointerdown', {
      bubbles: true, button: 0, pointerId: 1,
      clientX: debut.left + 10, clientY: debut.top + 10
    }));

    // un premier mouvement franchit le seuil, un second suit le curseur
    for (const point of [
      { x: debut.left + 60, y: debut.top + 20 }, depot ]) {
      window.dispatchEvent(new PointerEvent('pointermove', {
        bubbles: true, pointerId: 1, clientX: point.x, clientY: point.y
      }));
    }

    // le fantôme accompagne le geste
    expect(container.querySelector('.ua-outil-fantome')).toBeTruthy();

    window.dispatchEvent(new PointerEvent('pointerup', {
      bubbles: true, pointerId: 1, clientX: depot.x, clientY: depot.y
    }));

    await new Promise((resolve) => setTimeout(resolve, 30));

    expect(container.querySelector('.ua-outil-fantome')).toBeFalsy();
    expect(dropDelegate).toHaveBeenCalledWith('OBJ-FACTURE');

    const registry = editor.getDiagram().get('elementRegistry');
    const shape = registry.getAll().find(
      (element) => element.businessObject &&
        element.businessObject.hostKey === 'OBJ-FACTURE');

    expect(shape).toBeTruthy();
  });

  it('le délégué échoue : rien n\'est posé et le message de l\'hôte s\'affiche (critère 3)', async () => {
    const registry = editor.getDiagram().get('elementRegistry');
    const avant = registry.getAll().length;

    container.querySelector('.ua-outil[data-cle="OBJ-ERREUR"]').click();
    await clickCanvas(container);

    expect(registry.getAll().length).toBe(avant);

    const statut = container.querySelector('.ua-toolbox-statut');
    expect(statut.textContent).toContain('objet inconnu côté hôte : OBJ-ERREUR');

    const { modele } = editor.save();
    expect(modele.elements).not.toContain('OBJ-ERREUR');
  });

  it('poser une relation existante dont la cible n\'est pas dans la vue : refusé, la cible est nommée (critère 4)', async () => {
    container.querySelector('.ua-outil[data-cle="REL-BOUTIQUE-LIT-FACTURE"]').click();
    await clickCanvas(container);

    const statut = container.querySelector('.ua-toolbox-statut');
    expect(statut.textContent).toContain('OBJ-FACTURE');
    expect(statut.textContent).toContain('n\'est pas dans la vue');

    const { modele } = editor.save();
    expect(modele.relationships).not.toContain('REL-BOUTIQUE-LIT-FACTURE');
  });

  it('poser une relation existante dont les deux extrémités sont dans la vue', async () => {
    // poser d'abord la facture
    container.querySelector('.ua-outil[data-cle="OBJ-FACTURE"]').click();
    await clickCanvas(container, 600, 400);

    // puis la relation existante
    container.querySelector('.ua-outil[data-cle="REL-BOUTIQUE-LIT-FACTURE"]').click();
    await clickCanvas(container, 300, 300);

    const registry = editor.getDiagram().get('elementRegistry');
    const connection = registry.getAll().find(
      (element) => element.businessObject &&
        element.businessObject.hostKey === 'REL-BOUTIQUE-LIT-FACTURE');

    expect(connection).toBeTruthy();
    expect(connection.type).toBe('Access');

    // la relation garde le sens d'accès de l'objet hôte
    expect(connection.businessObject.relationshipRef.accessType).toBe('Read');

    const { modele } = editor.save();
    expect(modele.relationships).toContain('REL-BOUTIQUE-LIT-FACTURE');
    expect(modele.vues[0].connexions.some(
      (c) => c.relationship === 'REL-BOUTIQUE-LIT-FACTURE')).toBe(true);
  });

  it('poser une note et un cadre n\'appelle pas le délégué (critère 5)', async () => {
    const outils = [ ...container.querySelectorAll('.ua-outil') ];

    outils.find((o) => o.dataset.kind === 'note').click();
    await clickCanvas(container, 200, 500);

    outils.find((o) => o.dataset.kind === 'cadre').click();
    await clickCanvas(container, 500, 500);

    expect(dropDelegate).not.toHaveBeenCalled();

    const { modele } = editor.save();
    const vue = modele.vues[0];

    expect(vue.noeuds.some((n) => n.note !== undefined && n.id !== 'N4')).toBe(true);
    expect(vue.noeuds.some((n) => n.cadre !== undefined)).toBe(true);
  });

  it('la palette de création libre n\'existe plus (pas de création d\'objet)', () => {
    expect(() => editor.getDiagram().get('palette')).toThrow();
  });
});
