import { describe, it, expect, beforeEach, afterEach } from 'vitest';

import { UrbanArchimateEditor } from '../../src/editor/UrbanArchimateEditor.ts';

import tousElementsYaml from '../../examples/tous-elements/modele-hydrate.yaml?raw';

function createContainer() {
  const container = document.createElement('div');
  container.style.width = '1200px';
  container.style.height = '900px';
  document.body.appendChild(container);
  return container;
}

describe('affichage — toutes les vues ArchiMate 3.2', () => {

  let container, editor;

  beforeEach(() => {
    container = createContainer();
  });

  afterEach(() => {
    if (editor) {
      editor.destroy();
      editor = null;
    }
    container.remove();
  });

  it('affiche un élément de chaque type 3.2, toutes couches (critère 1)', async () => {
    editor = new UrbanArchimateEditor({ container });

    const { warnings } = await editor.load(tousElementsYaml);
    expect(warnings).toEqual([]);

    const registry = editor.getDiagram().get('elementRegistry');

    const expectedTypes = [
      // stratégie
      'Resource', 'Capability', 'ValueStream', 'CourseOfAction',
      // métier
      'BusinessActor', 'BusinessRole', 'BusinessCollaboration',
      'BusinessInterface', 'BusinessProcess', 'BusinessFunction',
      'BusinessInteraction', 'BusinessEvent', 'BusinessService',
      'BusinessObject', 'Contract', 'Representation', 'Product',
      // application
      'ApplicationComponent', 'ApplicationCollaboration',
      'ApplicationInterface', 'ApplicationFunction',
      'ApplicationInteraction', 'ApplicationProcess', 'ApplicationEvent',
      'ApplicationService', 'DataObject',
      // technologie
      'Node', 'Device', 'SystemSoftware', 'TechnologyCollaboration',
      'TechnologyInterface', 'Path', 'CommunicationNetwork',
      'TechnologyFunction', 'TechnologyProcess', 'TechnologyInteraction',
      'TechnologyEvent', 'TechnologyService', 'Artifact',
      // physique
      'DistributionNetwork', 'Equipment', 'Facility', 'Material',
      // motivation
      'Stakeholder', 'Driver', 'Assessment', 'Goal', 'Outcome',
      'Principle', 'Requirement', 'Constraint', 'Meaning', 'Value',
      // mise en œuvre et migration
      'WorkPackage', 'Deliverable', 'ImplementationEvent', 'Plateau', 'Gap',
      // composites
      'Grouping', 'Location',
      // jonctions
      'AndJunction', 'OrJunction'
    ];

    for (const type of expectedTypes) {
      const shape = registry.get(`n-VUE-TOUS-ELEMENTS-N-${ type.toUpperCase() }`);
      expect(shape, `élément ${ type } absent`).toBeTruthy();
      expect(shape.type).toBe(type);
      expect(
        registry.getGraphics(shape),
        `élément ${ type } non rendu`
      ).toBeTruthy();
    }
  });

  it('affiche chaque type de relation, jonction comprise (critère 2)', async () => {
    editor = new UrbanArchimateEditor({ container });
    await editor.load(tousElementsYaml);

    const registry = editor.getDiagram().get('elementRegistry');

    const relationTypes = [
      'Composition', 'Aggregation', 'Assignment', 'Realization',
      'Serving', 'Access', 'Influence', 'Triggering', 'Flow',
      'Specialization', 'Association'
    ];

    for (const type of relationTypes) {
      const connection = registry.get(
        `c-VUE-TOUS-ELEMENTS-C-${ type.toUpperCase() }`);
      expect(connection, `relation ${ type } absente`).toBeTruthy();
      expect(connection.type).toBe(type);
      expect(registry.getGraphics(connection)).toBeTruthy();
    }

    // la jonction : un cercle, relié de part et d'autre
    const junction = registry.get('n-VUE-TOUS-ELEMENTS-N-J-AND');
    expect(junction).toBeTruthy();
    expect(junction.type).toBe('AndJunction');

    const gfx = registry.getGraphics(junction);
    expect(gfx.querySelector('circle')).toBeTruthy();

    for (const id of [ 'C-J-1', 'C-J-2', 'C-J-3' ]) {
      expect(registry.get(`c-VUE-TOUS-ELEMENTS-${ id }`)).toBeTruthy();
    }
  });

  it('les connexions chargées s\'arrêtent au bord des formes, pas à leur centre', async () => {
    editor = new UrbanArchimateEditor({ container });
    await editor.load(tousElementsYaml);

    const registry = editor.getDiagram().get('elementRegistry');
    const connections = registry.filter(
      (element) => element.waypoints && element.source && element.target);

    expect(connections.length).toBeGreaterThan(0);

    const distance = (p1, p2) => Math.hypot(p1.x - p2.x, p1.y - p2.y);
    const centerOf = (shape) => ({
      x: shape.x + shape.width / 2, y: shape.y + shape.height / 2
    });

    for (const connection of connections) {
      const premier = connection.waypoints[0];
      const dernier = connection.waypoints[connection.waypoints.length - 1];

      // un ancrage croppé est posé sur le contour, jamais au centre
      expect(distance(premier, centerOf(connection.source)), connection.id)
        .toBeGreaterThan(5);
      expect(distance(dernier, centerOf(connection.target)), connection.id)
        .toBeGreaterThan(5);
    }
  });

  it('la zone de survol et de clic d\'une connexion chargée suit son trait recoupé', async () => {
    for (const readOnly of [ false, true ]) {
      editor = new UrbanArchimateEditor({ container, readOnly });
      await editor.load(tousElementsYaml);

      const registry = editor.getDiagram().get('elementRegistry');
      const connections = registry.filter(
        (element) => element.waypoints && element.source && element.target);
      const numbers = (value) => (value.match(/-?\d+(\.\d+)?/g) || []).map(Number).map(Math.round);

      expect(connections.length).toBeGreaterThan(0);

      for (const connection of connections) {
        const gfx = registry.getGraphics(connection);
        const hit = gfx.querySelector('.djs-hit');
        const drawn = gfx.querySelector(':scope > .djs-visual > path');

        // créée sur le tracé d'avant le recoupage, de centre à centre, elle
        // débordait dans les blocs : la souris dans un bloc attrapait la flèche
        expect(numbers(hit.getAttribute('d') || hit.getAttribute('points')), connection.id)
          .toEqual(numbers(drawn.getAttribute('d')));
      }

      editor.destroy();
      editor = null;
    }
  });

  it('note et cadre de regroupement s\'affichent', async () => {
    editor = new UrbanArchimateEditor({ container });
    await editor.load(tousElementsYaml);

    const registry = editor.getDiagram().get('elementRegistry');

    const note = registry.get('n-VUE-TOUS-ELEMENTS-N-NOTE');
    expect(note).toBeTruthy();
    expect(note.type).toBe('Label');

    const cadre = registry.get('n-VUE-TOUS-ELEMENTS-N-CADRE');
    expect(cadre).toBeTruthy();
    expect(cadre.type).toBe('Container');
    expect(cadre.name).toBe('Cadre de regroupement');
    expect(registry.getGraphics(cadre)).toBeTruthy();
  });

  it('un nœud positionné relativement suit son parent quand celui-ci bouge (critère 3)', async () => {
    editor = new UrbanArchimateEditor({ container });
    await editor.load(tousElementsYaml);

    const diagram = editor.getDiagram();
    const registry = diagram.get('elementRegistry');
    const modeling = diagram.get('modeling');

    const parent = registry.get('n-VUE-TOUS-ELEMENTS-N-IMBRIQUE-PARENT');
    const enfant = registry.get('n-VUE-TOUS-ELEMENTS-N-IMBRIQUE-ENFANT');

    const avant = { x: enfant.x, y: enfant.y };

    modeling.moveElements([ parent ], { x: 30, y: 40 });

    expect(enfant.x).toBe(avant.x + 30);
    expect(enfant.y).toBe(avant.y + 40);
  });

  it('le libellé d\'un conteneur reste lisible en haut, au-dessus de ses enfants', async () => {
    editor = new UrbanArchimateEditor({ container });

    await editor.load({
      id: 'MOD-CONTENEUR',
      nom: 'Conteneur',
      regles: { chemin: 'regles.yaml', data: { lang: 'fr', defaut: { name: '$.nom' } } },
      graphique: {
        chemin: 'graphique.yaml',
        data: {
          vues: {
            'VUE-C': {
              noeuds: {
                N1: { x: 40, y: 40, l: 320, h: 180 },
                N2: { relatif: 'N1', dx: 20, dy: 50, l: 140, h: 60 },
                N3: { x: 420, y: 40, l: 150, h: 60 }
              }
            }
          }
        }
      },
      documents: [
        { chemin: 'objets/app.yaml',
          data: { cle: 'APP-A', type: 'ApplicationComponent', nom: 'Boutique en ligne' } },
        { chemin: 'objets/api.yaml',
          data: { cle: 'API-B', type: 'ApplicationService', nom: 'API Catalogue' } },
        { chemin: 'objets/seul.yaml',
          data: { cle: 'APP-C', type: 'ApplicationComponent', nom: 'Sans enfant' } }
      ],
      elements: [ 'APP-A', 'API-B', 'APP-C' ],
      relationships: [],
      vues: [ {
        id: 'VUE-C',
        nom: 'Conteneur',
        noeuds: [
          { id: 'N1', element: 'APP-A', enfants: [ { id: 'N2', element: 'API-B' } ] },
          { id: 'N3', element: 'APP-C' }
        ],
        connexions: []
      } ]
    });

    const registry = editor.getDiagram().get('elementRegistry');

    const labelY = (nodeId) => {
      const shape = registry.get(nodeId);
      const texte = registry.getGraphics(shape).querySelector('text tspan');
      return { shape, y: Number(texte.getAttribute('y')) };
    };

    // le nom du conteneur est en haut du bloc, pas au centre (recouvert)
    const conteneur = labelY('n-VUE-C-N1');
    expect(conteneur.y).toBeLessThan(conteneur.shape.height / 3);

    // l'enfant commence à dy 50 : le libellé (en haut) est au-dessus de lui
    const enfant = registry.get('n-VUE-C-N2');
    expect(conteneur.shape.y + conteneur.y).toBeLessThan(enfant.y);

    // un élément sans enfant a lui aussi son libellé en haut
    const seul = labelY('n-VUE-C-N3');
    expect(seul.y).toBeLessThan(seul.shape.height / 3);
  });

  it('la barre de zoom : plus, moins, pourcentage et ajustement à la fenêtre', async () => {
    editor = new UrbanArchimateEditor({ container });
    await editor.load(tousElementsYaml);

    const canvas = editor.getDiagram().get('canvas');
    const barre = container.querySelector('.ua-zoom');
    expect(barre).toBeTruthy();

    const boutons = [ ...barre.querySelectorAll('.ua-zoom-bouton') ];
    const plus = boutons.find((bouton) => bouton.textContent === '+');
    const moins = boutons.find((bouton) => bouton.textContent === '−');
    const niveau = barre.querySelector('.ua-zoom-niveau');
    const ajuster = boutons.find((bouton) => bouton.textContent === '⤢');

    const avant = canvas.zoom();
    plus.click();
    expect(canvas.zoom()).toBeCloseTo(avant * 1.25, 5);
    expect(niveau.textContent).toBe(
      `${ Math.round(canvas.zoom() * 100) } %`);

    moins.click();
    expect(canvas.zoom()).toBeCloseTo(avant, 5);

    // revenir à 100 % en cliquant le pourcentage
    niveau.click();
    expect(canvas.zoom()).toBe(1);

    // ajuster à la fenêtre reprend toute la vue
    ajuster.click();
    expect(canvas.zoom()).toBeLessThan(1);
  });

  it('zoom, ajustement à la fenêtre et déplacement de la vue', async () => {
    editor = new UrbanArchimateEditor({ container });
    await editor.load(tousElementsYaml);

    const canvas = editor.getDiagram().get('canvas');

    canvas.zoom('fit-viewport');
    expect(canvas.zoom()).toBeGreaterThan(0);

    canvas.zoom(1.5);
    expect(canvas.zoom()).toBeCloseTo(1.5);

    const before = canvas.viewbox();
    canvas.scroll({ dx: 100, dy: 50 });
    const after = canvas.viewbox();
    expect(after.x).not.toBe(before.x);
  });

  it('une vue de 200 éléments s\'affiche et se déplace sans ralentissement visible (critère 4)', async () => {
    const documents = [];
    const elements = [];
    const noeuds = [];
    const geometries = {};

    for (let i = 0; i < 200; i++) {
      const cle = `EL-PERF-${ i }`;
      documents.push({
        chemin: `objets/application/el-perf-${ i }.yaml`,
        data: { cle, type: 'ApplicationComponent', nom: `Composant ${ i }` }
      });
      elements.push(cle);
      noeuds.push({ id: `N${ i }`, element: cle });
      geometries[ `N${ i }` ] = {
        x: 40 + (i % 14) * 170,
        y: 40 + Math.floor(i / 14) * 90,
        l: 150, h: 60
      };
    }

    const model = {
      id: 'MOD-PERF',
      nom: 'Performance',
      regles: {
        chemin: 'regles.yaml',
        data: { lang: 'fr', defaut: { name: '$.nom' } }
      },
      graphique: {
        chemin: 'graphique.yaml',
        data: { vues: { 'VUE-PERF': { noeuds: geometries } } }
      },
      documents,
      elements,
      vues: [ { id: 'VUE-PERF', nom: 'Performance', noeuds } ]
    };

    editor = new UrbanArchimateEditor({ container });

    const loadStart = performance.now();
    await editor.load(model);
    const loadDuration = performance.now() - loadStart;

    expect(loadDuration).toBeLessThan(5000);

    const canvas = editor.getDiagram().get('canvas');

    const scrollStart = performance.now();
    for (let i = 0; i < 20; i++) {
      canvas.scroll({ dx: 10, dy: 5 });
    }
    const scrollDuration = performance.now() - scrollStart;

    // 20 déplacements de vue doivent rester fluides
    expect(scrollDuration).toBeLessThan(1000);

    const registry = editor.getDiagram().get('elementRegistry');
    expect(registry.get('n-VUE-PERF-N199')).toBeTruthy();
  });
});
