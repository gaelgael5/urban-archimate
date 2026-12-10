import { describe, it, expect, afterEach } from 'vitest';

import mermaid11 from 'mermaid';
import mermaid10 from 'mermaid10';

import '../../src/index.ts';
import { exportMermaid, exportPlantUml } from '../../src/export/text.ts';

/** One schema per ArchiMate type used by the reference view. */
const TYPES = {
  capacite: 'Capability',
  processus: 'BusinessProcess',
  application: 'ApplicationComponent',
  serveur: 'Node',
  equipement: 'Equipment',
  objectif: 'Goal',
  chantier: 'WorkPackage',
  lieu: 'Location',
  jonction: 'Junction',
  donnee: 'DataObject',
  acces: 'Access',
  flux: 'Flow',
  service: 'Serving'
};

const OBJECTS = [
  [ 'CAP', 'capacite', 'Vendre en ligne' ],
  [ 'PRC', 'processus', 'Prendre la "commande" [web]' ],
  [ 'APP', 'application', 'Boutique\nen ligne' ],
  [ 'SRV', 'serveur', 'Serveur web' ],
  [ 'EQP', 'equipement', 'Terminal de caisse' ],
  [ 'OBJ', 'objectif', 'Réduire les délais' ],
  [ 'CHT', 'chantier', 'Refonte du catalogue' ],
  [ 'LIE', 'lieu', 'Entrepôt de Lyon' ],
  [ 'JCT', 'jonction', 'ou' ],
  [ 'DON', 'donnee', 'Commandes' ]
];

/** The reference view of the ticket: every layer, a junction, a frame, a note, a read access. */
function referenceModel() {
  const documents = OBJECTS.map(([ cle, type, nom ]) => ({
    chemin: `objets/${ cle }.yaml`,
    data: type === 'jonction'
      ? { cle, type, nom, proprietes: { jonction: 'Or' } }
      : { cle, type, nom }
  }));

  documents.push(
    { chemin: 'objets/r1.yaml', data: { cle: 'R1', type: 'acces', source: 'APP', cible: 'DON', nom: 'lit', proprietes: { acces: 'Read' } } },
    { chemin: 'objets/r2.yaml', data: { cle: 'R2', type: 'flux', source: 'PRC', cible: 'JCT', nom: 'puis' } },
    { chemin: 'objets/r3.yaml', data: { cle: 'R3', type: 'service', source: 'APP', cible: 'PRC', nom: '' } }
  );

  return {
    id: 'MOD-REF',
    nom: 'Référence des exports',
    regles: {
      chemin: 'regles.yaml',
      data: {
        lang: 'fr',
        defaut: { name: '$.nom' },
        relationships: [ { type: 'acces', name: '$.nom', accessType: '$.proprietes.acces' } ]
      }
    },
    graphique: {
      chemin: 'graphique.yaml',
      data: {
        vues: {
          'VUE-REF': {
            noeuds: Object.fromEntries([
              ...OBJECTS.map(([ cle ], index) =>
                [ `N-${ cle }`, { x: 40 + (index % 4) * 220, y: 40 + Math.floor(index / 4) * 160, l: 160, h: 70 } ]),
              [ 'N-CADRE', { x: 40, y: 560, l: 600, h: 200 } ],
              [ 'N-NOTE', { x: 700, y: 560, l: 200, h: 80 } ]
            ])
          }
        }
      }
    },
    types: Object.entries(TYPES).map(([ type, archimate ]) => ({
      chemin: `types/${ type }.schema.yaml`,
      data: { title: type, 'x-archimate': archimate }
    })),
    documents,
    elements: OBJECTS.map(([ cle ]) => cle),
    relationships: [ 'R1', 'R2', 'R3' ],
    vues: [ {
      id: 'VUE-REF',
      nom: 'Toutes les couches',
      noeuds: [
        ...OBJECTS.filter(([ cle ]) => cle !== 'LIE' && cle !== 'EQP')
          .map(([ cle ]) => ({ id: `N-${ cle }`, element: cle })),
        {
          id: 'N-CADRE',
          cadre: 'Site « physique »',
          enfants: [
            { id: 'N-LIE', element: 'LIE' },
            { id: 'N-EQP', element: 'EQP' }
          ]
        },
        { id: 'N-NOTE', note: 'À confirmer avec la logistique' }
      ],
      connexions: [
        { id: 'C1', relationship: 'R1', de: 'N-APP', vers: 'N-DON' },
        { id: 'C2', relationship: 'R2', de: 'N-PRC', vers: 'N-JCT' },
        { id: 'C3', relationship: 'R3', de: 'N-APP', vers: 'N-PRC' }
      ]
    } ]
  };
}

const elements = [];

afterEach(() => {
  while (elements.length) {
    elements.pop().remove();
  }
});

async function loadedElement() {
  const element = document.createElement('urban-archimate');
  element.setAttribute('style', 'width:1200px;height:800px');
  document.body.appendChild(element);
  elements.push(element);
  await element.loadModel(referenceModel());
  return element;
}

let renderCount = 0;

/** Renders with a real Mermaid; throws on a syntax or shape error. */
async function renderWith(mermaid, text) {
  mermaid.initialize({ startOnLoad: false, securityLevel: 'strict' });
  await mermaid.parse(text);
  const { svg } = await mermaid.render(`ua-test-${ ++renderCount }`, text);
  return svg;
}

describe('exports Mermaid et PlantUML d\'une vue (ticket 23100303)', () => {

  it('les capacités annoncent mermaid (11, 10) et plantuml (1.2023+)', async () => {
    const { formats } = await document.createElement('urban-archimate').getExportCapabilities();
    const mermaid = formats.find((format) => format.id === 'mermaid');
    const plantuml = formats.find((format) => format.id === 'plantuml');

    expect(mermaid.versions.map((version) => version.id)).toEqual([ '11', '10' ]);
    expect(mermaid.genres.map((genre) => genre.id)).toEqual([ 'flowchart' ]);
    expect(mermaid.extension).toBe('mmd');
    expect(plantuml.versions.map((version) => version.id)).toEqual([ '1.2023+' ]);
    expect(plantuml.genres.map((genre) => genre.id)).toEqual([ 'archimate' ]);
    expect(plantuml.extension).toBe('puml');
  });

  it('Mermaid 11 se rend avec Mermaid 11 : une forme par genre, une classe par couche', async () => {
    const element = await loadedElement();
    const result = await element.exportDiagram({ format: 'mermaid' });

    expect(result.version).toBe('11');
    expect(result.filename).toBe('reference-des-exports.mmd');
    expect(result.content).toMatch(/^%% .*\nflowchart LR\n/);
    expect(result.content).toContain('@{ shape: rounded');
    expect(result.content).toContain('@{ shape: circle');
    expect(result.content).toMatch(/subgraph f_N_CADRE \[/);
    for (const layer of [ 'strategie', 'metier', 'application', 'technologie',
      'physique', 'motivation', 'implementation', 'autre', 'jonction' ]) {
      expect(result.content).toContain(`classDef ${ layer } `);
    }

    // dotted access, solid flow
    expect(result.content).toMatch(/e_N_APP -\.->\|"Access"\| e_N_DON/);
    expect(result.content).toMatch(/e_N_PRC -->\|"Flow"\| j_N_JCT/);

    const svg = await renderWith(mermaid11, result.content);
    expect(svg).toContain('Serveur web');
    expect(svg).toContain('Réduire les délais');
  });

  it('Mermaid 10 se rend avec Mermaid 10 (formes classiques seulement)', async () => {
    const element = await loadedElement();
    const result = await element.exportDiagram({ format: 'mermaid', version: '10' });

    expect(result.version).toBe('10');
    expect(result.content).not.toContain('@{');

    const svg = await renderWith(mermaid10, result.content);
    expect(svg).toContain('Entrepôt de Lyon');
  });

  it('libellés avec guillemets, crochets, retours à la ligne, accents : texte valide et fidèle', async () => {
    const element = await loadedElement();
    const result = await element.exportDiagram({ format: 'mermaid' });

    // Mermaid's SVG holds HTML labels (unclosed <br>): read it as HTML
    const svg = await renderWith(mermaid11, result.content);
    const holder = document.createElement('div');
    holder.innerHTML = svg;
    const text = holder.textContent;

    expect(text).toContain('Prendre la "commande" [web]');
    expect(text).toContain('Boutique');
    expect(text).toContain('en ligne');
    expect(text).toContain('Site « physique »');
  });

  it('PlantUML : bibliothèque ArchiMate, macros par couche, accès en lecture, jonction, cadre', async () => {
    const element = await loadedElement();
    const result = await element.exportDiagram({ format: 'plantuml' });
    const lines = result.content.split('\n');

    expect(result.filename).toBe('reference-des-exports.puml');
    expect(lines[ 0 ]).toBe('@startuml');
    expect(lines[ 1 ]).toBe('!include <archimate/Archimate>');
    expect(result.content.trimEnd().endsWith('@enduml')).toBe(true);

    for (const expected of [
      'Strategy_Capability(e_N_CAP, "Vendre en ligne")',
      'Business_Process(e_N_PRC, "Prendre la \'commande\' [web]")',
      'Application_Component(e_N_APP, "Boutique\\nen ligne")',
      'Technology_Node(e_N_SRV, "Serveur web")',
      'Motivation_Goal(e_N_OBJ, "Réduire les délais")',
      'Implementation_WorkPackage(e_N_CHT, "Refonte du catalogue")',
      'Application_DataObject(e_N_DON, "Commandes")',
      'Junction_Or(j_N_JCT, " ")',
      'Grouping(f_N_CADRE, "Site « physique »") {',
      '  Other_Location(e_N_LIE, "Entrepôt de Lyon")',
      '  Physical_Equipment(e_N_EQP, "Terminal de caisse")',
      'Rel_Access_r(e_N_APP, e_N_DON, "lit")',
      'Rel_Flow(e_N_PRC, j_N_JCT, "puis")',
      'Rel_Serving(e_N_APP, e_N_PRC, "")'
    ]) {
      expect(lines, expected).toContain(expected);
    }
  });

  it('la note est sautée et comptée ; les compteurs disent ce qui est exporté', async () => {
    const element = await loadedElement();

    for (const format of [ 'mermaid', 'plantuml' ]) {
      const result = await element.exportDiagram({ format });
      expect(result.counts.exported, format).toEqual({ element: 10, cadre: 1, relation: 3 });
      expect(result.counts.skipped, format).toEqual({ note: 1 });
      expect(result.warnings.map((warning) => warning.code)).toContain('EXPORT_NOTE_SKIPPED');
      expect(result.content).not.toContain('logistique');
    }
  });

  it('une relation dont l\'objet a disparu est sautée et comptée, le reste s\'exporte', () => {
    const model = referenceModel();
    model.documents = model.documents.filter((doc) => doc.data.cle !== 'DON');
    const vue = model.vues[ 0 ];

    for (const result of [ exportMermaid(model, vue, '11'), exportPlantUml(model, vue) ]) {
      expect(result.counts.skipped.relation).toBe(1);
      expect(result.counts.skipped.element).toBe(1);
      expect(result.counts.exported.relation).toBe(2);
      expect(result.warnings.map((warning) => warning.code))
        .toEqual(expect.arrayContaining([ 'EXPORT_NODE_UNRESOLVED', 'EXPORT_RELATION_UNRESOLVED' ]));
    }
  });

  it('version 9 et genre sequenceDiagram refusés ; vue non affichée exportée sans changer la vue', async () => {
    const element = await loadedElement();

    const version = await element.exportDiagram({ format: 'mermaid', version: '9' }).catch((error) => error);
    expect(version.code).toBe('EXPORT_VERSION_UNKNOWN');

    const genre = await element.exportDiagram({ format: 'mermaid', genre: 'sequenceDiagram' }).catch((error) => error);
    expect(genre.code).toBe('EXPORT_GENRE_UNKNOWN');

    await element.editor.addVue('Autre vue');
    const autre = element.editor.currentVue.id;
    await element.setCurrentVue(autre);

    const result = await element.exportDiagram({ format: 'plantuml', view: 'VUE-REF' });
    expect(result.content).toContain('Technology_Node');
    expect(element.editor.currentVue.id).toBe(autre);

    // the empty view: a valid file, the EXPORT_EMPTY warning
    const vide = await element.exportDiagram({ format: 'mermaid' });
    expect(vide.warnings.map((warning) => warning.code)).toContain('EXPORT_EMPTY');
    await renderWith(mermaid11, vide.content);
  });

  it('deux appels identiques, le même texte ; marche sur un élément jamais attaché', async () => {
    const detached = document.createElement('urban-archimate');
    await detached.loadModel(referenceModel());

    const first = await detached.exportDiagram({ format: 'plantuml' });
    const second = await detached.exportDiagram({ format: 'plantuml' });
    expect(second.content).toBe(first.content);

    const attached = await (await loadedElement()).exportDiagram({ format: 'plantuml' });
    expect(attached.content).toBe(first.content);
  });
});
