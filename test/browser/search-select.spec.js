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

    expect(await element.search('paiement')).toEqual([
      { cle: 'EL-D', libelle: 'Paiement en ligne' },
      { cle: 'EL-C', libelle: 'Écran de PAIEMENT' }
    ]);

    expect(await element.search('  ÉCRAN   de ')).toEqual([
      { cle: 'EL-C', libelle: 'Écran de PAIEMENT' }
    ]);

    expect(await element.search('introuvable')).toEqual([]);
  });

  it('met d\'abord les libellés qui commencent par le texte, puis l\'ordre alphabétique', async () => {
    const element = await shown();

    // « de » : Début… et Déclenche commencent par « de » (dans l'ordre
    // alphabétique) ; Écran de… le contient seulement
    expect((await element.search('de')).map((match) => match.cle)).toEqual([
      'EL-A', 'REL-AB', 'EL-C'
    ]);
  });

  it('un texte vide liste tous les objets placés : relations comprises, ni notes ni objets non placés', async () => {
    const element = await shown();

    const tous = await element.search('');

    expect(tous.map((match) => match.cle)).toEqual([
      'EL-LOIN', 'EL-A', 'REL-AB', 'EL-C', 'EL-E', 'EL-B', 'EL-D'
    ]);

    // sans nom : le libellé est la clé
    expect(tous).toContainEqual({ cle: 'EL-E', libelle: 'EL-E' });

    // EL-X est retenu mais placé dans aucune vue ; la note n'a pas de clé
    expect(await element.search('oublié')).toEqual([]);
    expect(await element.search('à revoir')).toEqual([]);
  });

  it('suit l\'état vivant : un objet renommé par updateObject est trouvé sous son nouveau nom', async () => {
    const element = await shown();

    element.editor.updateObject({ cle: 'EL-B', type: 'processus', nom: 'Clôture' });

    expect(await element.search('clot')).toEqual([ { cle: 'EL-B', libelle: 'Clôture' } ]);
    expect(await element.search('fin')).toEqual([]);
  });

  it('ne change rien : ni vue, ni sélection, ni événement', async () => {
    const element = await shown();
    const events = recorder(element, [ 'changed', 'selection', 'vue-changed' ]);
    const viewbox = canvasOf(element).viewbox();

    await element.search('paiement');
    await element.search('');

    expect(events).toEqual([]);
    expect(selectedOf(element)).toEqual([]);
    expect(canvasOf(element).viewbox()).toEqual(viewbox);
  });

  it('sans modèle ou sur un élément jamais attaché : liste vide ; texte non chaîne rejeté', async () => {
    const vide = await shown(null);
    expect(await vide.search('a')).toEqual([]);

    const detache = document.createElement('urban-archimate');
    await detache.loadModel(twoViewModel());
    expect(await detache.search('paiement')).toEqual([]);

    await expect(vide.search(42)).rejects.toThrow(TypeError);
  });
});

describe('délégué search — l\'hôte reprend la recherche', () => {

  /** A search delegate that records its calls and answers `reponse`. */
  function espion(reponse = []) {
    const appels = [];
    const search = (texte, candidats) => {
      appels.push({ texte, candidats });
      return typeof reponse === 'function' ? reponse(texte, candidats) : reponse;
    };

    return { appels, search };
  }

  it('reçoit, une fois, tous les objets placés : trouvés d\'abord dans l\'ordre par défaut, puis les autres', async () => {
    const element = await shown();
    const { appels, search } = espion();
    element.delegates = { search };

    await element.search('paiement');

    expect(appels).toHaveLength(1);
    expect(appels[ 0 ].texte).toBe('paiement');

    const candidats = appels[ 0 ].candidats;

    expect(candidats.map(({ cle, trouve }) => [ cle, trouve ])).toEqual([
      [ 'EL-D', true ], [ 'EL-C', true ],
      [ 'EL-LOIN', false ], [ 'EL-A', false ], [ 'REL-AB', false ],
      [ 'EL-E', false ], [ 'EL-B', false ]
    ]);

    // garder les trouvés, dans l'ordre, redonne le résultat sans délégué
    const sansDelegue = await shown();
    expect((await sansDelegue.search('paiement')).map((match) => match.cle))
      .toEqual(candidats.filter((c) => c.trouve).map((c) => c.cle));

    // chaque candidat porte son libellé et ses données ; une relation, ses extrémités
    expect(candidats.find((c) => c.cle === 'REL-AB')).toEqual({
      cle: 'REL-AB',
      libelle: 'Déclenche',
      trouve: false,
      objet: { cle: 'REL-AB', type: 'declenchement', source: 'EL-A', cible: 'EL-B', nom: 'Déclenche' }
    });
    expect(candidats.find((c) => c.cle === 'EL-E')).toMatchObject({
      libelle: 'EL-E', objet: { cle: 'EL-E', type: 'processus' }
    });
  });

  it('texte vide : tous les candidats sont trouvés ; un délégué asynchrone est attendu', async () => {
    const element = await shown();
    const { appels, search } = espion(async () => [ 'EL-C' ]);
    element.delegates = { search };

    expect(await element.search('')).toEqual([ { cle: 'EL-C', libelle: 'Écran de PAIEMENT' } ]);
    expect(appels[ 0 ].candidats).toHaveLength(7);
    expect(appels[ 0 ].candidats.every((c) => c.trouve)).toBe(true);
  });

  it('rend les objets dans l\'ordre des clés rendues ; clés non placées et doublons ignorés', async () => {
    const element = await shown();
    element.delegates = espion([ 'EL-B', 'EL-INCONNU', 'EL-X', 'EL-A', 'EL-B' ]);

    expect(await element.search('paiement')).toEqual([
      { cle: 'EL-B', libelle: 'Fin' },
      { cle: 'EL-A', libelle: 'Début de la commande' }
    ]);
  });

  it('filtre sur les propriétés des objets reliés, que le composant ne connaît pas', async () => {
    const model = twoViewModel();
    model.documents.find((doc) => doc.data.cle === 'EL-B').data.proprietes = { responsable: 'X' };

    const element = await shown(model);

    // les objets trouvés reliés à un objet dont le responsable est X
    element.delegates = {
      search(texte, candidats) {
        const parCle = new Map(candidats.map((c) => [ c.cle, c.objet ]));
        const responsableX = (cle) => parCle.get(cle)?.proprietes?.responsable === 'X';
        const relieAX = (cle) => candidats.some(({ objet: r }) =>
          r.source && r.cible &&
          ((r.source === cle && responsableX(r.cible)) ||
           (r.cible === cle && responsableX(r.source))));

        return candidats.filter((c) => c.trouve && relieAX(c.cle)).map((c) => c.cle);
      }
    };

    expect(await element.search('')).toEqual([ { cle: 'EL-A', libelle: 'Début de la commande' } ]);
    expect(await element.search('paiement')).toEqual([]);

    // les données suivent l'état vivant : updateObject retire la propriété
    element.editor.updateObject({ cle: 'EL-B', type: 'processus', nom: 'Fin' });
    expect(await element.search('')).toEqual([]);
  });

  it('le délégué reçoit des copies : il ne peut pas modifier le modèle', async () => {
    const element = await shown();
    const avant = JSON.stringify(element.save());

    element.delegates = espion((texte, candidats) => {
      for (const candidat of candidats) {
        candidat.libelle = 'abîmé';
        candidat.objet.nom = 'abîmé';
        candidat.objet.source = 'EL-D';
      }

      return [ 'EL-B' ];
    });

    // le libellé rendu est celui du composant, pas celui du candidat modifié
    expect(await element.search('')).toEqual([ { cle: 'EL-B', libelle: 'Fin' } ]);

    element.delegates = {};
    expect(await element.search('fin')).toEqual([ { cle: 'EL-B', libelle: 'Fin' } ]);
    expect(JSON.stringify(element.save())).toBe(avant);
  });

  it('un rejet du délégué rejette la recherche ; une réponse qui n\'est pas un tableau de clés aussi', async () => {
    const element = await shown();

    element.delegates = { search: () => { throw new Error('index de l\'hôte indisponible'); } };
    await expect(element.search('a')).rejects.toThrow('index de l\'hôte indisponible');

    element.delegates = { search: async () => { throw new Error('délai dépassé'); } };
    await expect(element.search('a')).rejects.toThrow('délai dépassé');

    for (const reponse of [ null, undefined, 'EL-A', { cles: [ 'EL-A' ] }, [ 'EL-A', 3 ] ]) {
      element.delegates = { search: () => reponse };
      await expect(element.search('a')).rejects.toThrow(/délégué search/);
      await expect(element.search('a')).rejects.toBeInstanceOf(TypeError);
    }
  });

  it('sans modèle ou sur un élément jamais attaché : liste vide, délégué non appelé', async () => {
    const { appels, search } = espion([ 'EL-A' ]);

    const vide = await shown(null);
    vide.delegates = { search };
    expect(await vide.search('a')).toEqual([]);

    const detache = document.createElement('urban-archimate');
    detache.delegates = { search };
    await detache.loadModel(twoViewModel());
    expect(await detache.search('a')).toEqual([]);

    expect(appels).toEqual([]);
  });

  it('ne change rien : ni vue, ni sélection, ni événement, ni modèle', async () => {
    const element = await shown();
    element.delegates = espion([ 'EL-C', 'EL-A' ]);

    const avant = JSON.stringify(element.save());
    const events = recorder(element, [ 'changed', 'selection', 'vue-changed' ]);
    const viewbox = canvasOf(element).viewbox();

    await element.search('paiement');

    expect(events).toEqual([]);
    expect(selectedOf(element)).toEqual([]);
    expect(currentVueOf(element)).toBe('VUE-1');
    expect(canvasOf(element).viewbox()).toEqual(viewbox);
    expect(JSON.stringify(element.save())).toBe(avant);
  });

  it('la façade porte le même délégué que l\'élément', async () => {
    const element = await shown();
    element.editor.delegates = espion([ 'EL-D' ]);

    expect(await element.editor.search('x')).toEqual([ { cle: 'EL-D', libelle: 'Paiement en ligne' } ]);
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

    const [ premier ] = await element.search('archiv');
    await expect(element.select(premier.cle)).resolves.toBe(true);

    expect(selectedOf(element).map((shape) => shape.businessObject.hostKey)).toEqual([ 'EL-LOIN' ]);
  });
});
