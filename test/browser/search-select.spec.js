import { describe, it, expect, afterEach } from 'vitest';

import '../../src/index.ts';

/**
 * Two views. VUE-1 places EL-A twice, EL-B, EL-E (no name), a note,
 * the relation REL-AB, and EL-LOIN far to the right; VUE-2 places EL-A,
 * EL-C and EL-D. EL-X is retained but placed in no view.
 */
function twoViewModel() {
  const objet = (cle, nom) => ({
    chemin: `objets/${ cle }.yaml`,
    data: nom === undefined ? { cle, type: 'processus' } : { cle, type: 'processus', nom }
  });

  return {
    id: 'MOD-RECHERCHE',
    nom: 'Recherche',
    regles: { chemin: 'regles.yaml', data: { lang: 'fr', defaut: { name: '$.nom' } } },
    graphique: {
      chemin: 'graphique.yaml',
      data: {
        vues: {
          'VUE-1': {
            noeuds: {
              NA: { x: 0, y: 0, l: 150, h: 60 },
              NA2: { x: 0, y: 200, l: 150, h: 60 },
              NB: { x: 300, y: 0, l: 150, h: 60 },
              NE: { x: 300, y: 200, l: 150, h: 60 },
              NNOTE: { x: 600, y: 0, l: 150, h: 60 },
              NLOIN: { x: 6000, y: 3000, l: 150, h: 60 }
            }
          },
          'VUE-2': {
            noeuds: {
              N2A: { x: 0, y: 0, l: 150, h: 60 },
              N2C: { x: 300, y: 0, l: 150, h: 60 },
              N2D: { x: 600, y: 0, l: 150, h: 60 }
            }
          }
        }
      }
    },
    types: [
      { chemin: 'types/processus.schema.yaml',
        data: { title: 'Processus', 'x-archimate': 'BusinessProcess' } },
      { chemin: 'types/declenchement.schema.yaml',
        data: { title: 'Déclenchement', 'x-archimate': 'Triggering' } }
    ],
    documents: [
      objet('EL-A', 'Début de la commande'),
      objet('EL-B', 'Fin'),
      objet('EL-C', 'Écran de PAIEMENT'),
      objet('EL-D', 'Paiement en ligne'),
      objet('EL-E'),
      objet('EL-LOIN', 'Archivage'),
      objet('EL-X', 'Paiement oublié'),
      { chemin: 'objets/REL-AB.yaml',
        data: { cle: 'REL-AB', type: 'declenchement', source: 'EL-A', cible: 'EL-B', nom: 'Déclenche' } }
    ],
    elements: [ 'EL-A', 'EL-B', 'EL-C', 'EL-D', 'EL-E', 'EL-LOIN', 'EL-X' ],
    relationships: [ 'REL-AB' ],
    vues: [
      {
        id: 'VUE-1', nom: 'Vue 1',
        noeuds: [
          { id: 'NA', element: 'EL-A' },
          { id: 'NA2', element: 'EL-A' },
          { id: 'NB', element: 'EL-B' },
          { id: 'NE', element: 'EL-E' },
          { id: 'NNOTE', note: 'Paiement à revoir' },
          { id: 'NLOIN', element: 'EL-LOIN' }
        ],
        connexions: [ { id: 'C1', relationship: 'REL-AB', de: 'NA', vers: 'NB' } ]
      },
      {
        id: 'VUE-2', nom: 'Vue 2',
        noeuds: [
          { id: 'N2A', element: 'EL-A' },
          { id: 'N2C', element: 'EL-C' },
          { id: 'N2D', element: 'EL-D' }
        ]
      }
    ]
  };
}

const elements = [];

afterEach(() => {
  while (elements.length) {
    elements.pop().remove();
  }
});

async function shown(model = twoViewModel(), { readOnly = false } = {}) {
  const element = document.createElement('urban-archimate');
  element.setAttribute('style', 'display:block;width:1200px;height:800px');

  if (readOnly) {
    element.setAttribute('read-only', '');
  }

  document.body.appendChild(element);
  elements.push(element);

  if (model) {
    await element.loadModel(model);
  }

  return element;
}

/** Events of the given names dispatched by the element, in order. */
function recorder(element, names) {
  const events = [];

  for (const name of names) {
    element.addEventListener(name, (event) => events.push({ name, detail: event.detail }));
  }

  return events;
}

const canvasOf = (element) => element.editor.getDiagram().get('canvas');
const selectedOf = (element) => element.editor.getDiagram().get('selection').get();
const currentVueOf = (element) => element.editor.currentVue.id;

describe('search(texte) — chercher les objets par leur nom', () => {

  it('trouve sans tenir compte de la casse ni des accents, rend clé et libellé', async () => {
    const element = await shown();

    expect(element.search('paiement')).toEqual([
      { cle: 'EL-D', libelle: 'Paiement en ligne' },
      { cle: 'EL-C', libelle: 'Écran de PAIEMENT' }
    ]);

    expect(element.search('  ÉCRAN   de ')).toEqual([
      { cle: 'EL-C', libelle: 'Écran de PAIEMENT' }
    ]);

    expect(element.search('introuvable')).toEqual([]);
  });

  it('met d\'abord les libellés qui commencent par le texte, puis l\'ordre alphabétique', async () => {
    const element = await shown();

    // « de » : Début… et Déclenche commencent par « de » (dans l'ordre
    // alphabétique) ; Écran de… le contient seulement
    expect(element.search('de').map((match) => match.cle)).toEqual([
      'EL-A', 'REL-AB', 'EL-C'
    ]);
  });

  it('un texte vide liste tous les objets placés : relations comprises, ni notes ni objets non placés', async () => {
    const element = await shown();

    const tous = element.search('');

    expect(tous.map((match) => match.cle)).toEqual([
      'EL-LOIN', 'EL-A', 'REL-AB', 'EL-C', 'EL-E', 'EL-B', 'EL-D'
    ]);

    // sans nom : le libellé est la clé
    expect(tous).toContainEqual({ cle: 'EL-E', libelle: 'EL-E' });

    // EL-X est retenu mais placé dans aucune vue ; la note n'a pas de clé
    expect(element.search('oublié')).toEqual([]);
    expect(element.search('à revoir')).toEqual([]);
  });

  it('suit l\'état vivant : un objet renommé par updateObject est trouvé sous son nouveau nom', async () => {
    const element = await shown();

    element.editor.updateObject({ cle: 'EL-B', type: 'processus', nom: 'Clôture' });

    expect(element.search('clot')).toEqual([ { cle: 'EL-B', libelle: 'Clôture' } ]);
    expect(element.search('fin')).toEqual([]);
  });

  it('ne change rien : ni vue, ni sélection, ni événement', async () => {
    const element = await shown();
    const events = recorder(element, [ 'changed', 'selection', 'vue-changed' ]);
    const viewbox = canvasOf(element).viewbox();

    element.search('paiement');
    element.search('');

    expect(events).toEqual([]);
    expect(selectedOf(element)).toEqual([]);
    expect(canvasOf(element).viewbox()).toEqual(viewbox);
  });

  it('sans modèle ou sur un élément jamais attaché : liste vide ; texte non chaîne refusé', async () => {
    const vide = await shown(null);
    expect(vide.search('a')).toEqual([]);

    const detache = document.createElement('urban-archimate');
    await detache.loadModel(twoViewModel());
    expect(detache.search('paiement')).toEqual([]);

    expect(() => vide.search(42)).toThrow(TypeError);
  });
});

describe('select(cle) — sélectionner un objet sur le diagramme', () => {

  it('sélectionne toutes les places de l\'objet dans la vue affichée et émet selection', async () => {
    const element = await shown();
    const events = recorder(element, [ 'changed', 'selection', 'vue-changed' ]);

    await expect(element.select('EL-A')).resolves.toBe(true);

    const selected = selectedOf(element);
    expect(selected.map((shape) => shape.businessObject.hostNodeId).sort()).toEqual([ 'NA', 'NA2' ]);

    expect(events.map((event) => event.name)).toEqual([ 'selection' ]);
    expect(events[ 0 ].detail).toMatchObject({ cle: 'EL-A', kind: 'node', nombre: 2 });
  });

  it('sélectionne une relation par sa connexion', async () => {
    const element = await shown();
    const events = recorder(element, [ 'selection' ]);

    await expect(element.select('REL-AB')).resolves.toBe(true);

    expect(selectedOf(element).map((element) => element.businessObject.hostConnexionId)).toEqual([ 'C1' ]);
    expect(events[ 0 ].detail).toMatchObject({ cle: 'REL-AB', kind: 'connection', nombre: 1 });
  });

  it('ouvre la première vue qui place l\'objet quand la vue affichée ne le place pas', async () => {
    const element = await shown();
    const events = recorder(element, [ 'changed', 'selection', 'vue-changed' ]);

    await expect(element.select('EL-C')).resolves.toBe(true);

    expect(currentVueOf(element)).toBe('VUE-2');
    expect(selectedOf(element).map((shape) => shape.businessObject.hostNodeId)).toEqual([ 'N2C' ]);

    expect(events.map((event) => event.name)).toContain('vue-changed');
    expect(events.at(-1)).toMatchObject({ name: 'selection', detail: { cle: 'EL-C' } });
    expect(events.map((event) => event.name)).not.toContain('changed');

    // EL-A est placé dans VUE-2 aussi : on y reste
    await element.select('EL-A');
    expect(currentVueOf(element)).toBe('VUE-2');
    expect(selectedOf(element).map((shape) => shape.businessObject.hostNodeId)).toEqual([ 'N2A' ]);
  });

  it('amène dans l\'écran un objet hors de vue, sans changer le zoom', async () => {
    const element = await shown();
    const canvas = canvasOf(element);
    const zoom = canvas.zoom();

    await element.select('EL-LOIN');

    const viewbox = canvas.viewbox();
    const [ loin ] = selectedOf(element);

    expect(loin.x).toBeGreaterThanOrEqual(viewbox.x);
    expect(loin.y).toBeGreaterThanOrEqual(viewbox.y);
    expect(loin.x + loin.width).toBeLessThanOrEqual(viewbox.x + viewbox.width);
    expect(loin.y + loin.height).toBeLessThanOrEqual(viewbox.y + viewbox.height);
    expect(canvas.zoom()).toBeCloseTo(zoom, 5);
  });

  it('ne modifie pas le modèle : save() identique, aucun changed (lecture seule comprise)', async () => {
    for (const readOnly of [ false, true ]) {
      const element = await shown(twoViewModel(), { readOnly });
      const avant = JSON.stringify(element.save());
      const events = recorder(element, [ 'changed' ]);

      await element.select('EL-C');
      await element.select('REL-AB');

      expect(JSON.stringify(element.save())).toBe(avant);
      expect(events).toEqual([]);
    }
  });

  it('clé inconnue ou objet placé dans aucune vue : false, rien ne change', async () => {
    const element = await shown();
    await element.select('EL-B');

    const events = recorder(element, [ 'selection', 'vue-changed' ]);

    await expect(element.select('EL-INCONNU')).resolves.toBe(false);
    await expect(element.select('EL-X')).resolves.toBe(false);

    expect(events).toEqual([]);
    expect(currentVueOf(element)).toBe('VUE-1');
    expect(selectedOf(element).map((shape) => shape.businessObject.hostKey)).toEqual([ 'EL-B' ]);
  });

  it('sans modèle ou sur un élément jamais attaché : false ; clé non chaîne refusée', async () => {
    const vide = await shown(null);
    await expect(vide.select('EL-A')).resolves.toBe(false);

    const detache = document.createElement('urban-archimate');
    await detache.loadModel(twoViewModel());
    await expect(detache.select('EL-A')).resolves.toBe(false);

    await expect(vide.select(42)).rejects.toThrow(TypeError);
  });

  it('search puis select : le parcours d\'une boîte de recherche de l\'hôte', async () => {
    const element = await shown();

    const [ premier ] = element.search('archiv');
    await expect(element.select(premier.cle)).resolves.toBe(true);

    expect(selectedOf(element).map((shape) => shape.businessObject.hostKey)).toEqual([ 'EL-LOIN' ]);
  });
});
