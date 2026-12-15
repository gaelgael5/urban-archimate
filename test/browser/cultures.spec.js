import { describe, it, expect, afterEach } from 'vitest';

import { UrbanArchimateEditor } from '../../src/editor/UrbanArchimateEditor.ts';
import { register } from '../../src/web-component/UrbanArchimateElement.ts';
import { validateHydratedModel } from '../../src/model/validate.ts';

register();

function createContainer() {
  const container = document.createElement('div');
  container.style.width = '1200px';
  container.style.height = '800px';
  document.body.appendChild(container);
  return container;
}

/**
 * Une bibliothèque inventée : le catalogue envoie les réservations à la
 * gestion des prêts (flux, deux étiquettes : le nom et le mode), qui
 * sert le prêt de livres (service, étiquette par défaut). En anglais :
 * le catalogue et le flux seulement.
 */
function model({ cultures = true, ...extra } = {}) {
  const base = {
    id: 'MOD-BIBLIO',
    nom: 'Bibliothèque',
    regles: {
      chemin: 'regles.yaml',
      data: { lang: 'fr', defaut: { name: '$.nom' } }
    },
    graphique: {
      chemin: 'graphique.yaml',
      data: {
        vues: {
          'VUE-1': {
            noeuds: {
              NA: { x: 40, y: 260, l: 160, h: 70 },
              NB: { x: 40, y: 40, l: 160, h: 70 },
              NC: { x: 460, y: 40, l: 160, h: 70 }
            }
          }
        }
      }
    },
    types: [
      { chemin: 'types/processus.schema.yaml',
        data: { title: 'Processus', 'x-archimate': 'BusinessProcess' } },
      { chemin: 'types/application.schema.yaml',
        data: { title: 'Application', 'x-archimate': 'ApplicationComponent' } },
      { chemin: 'types/flux.schema.yaml',
        data: {
          title: 'Flux', 'x-archimate': 'Flow',
          'x-etiquettes': [ { valeur: '$.nom' }, { valeur: '$.proprietes.mode' } ]
        } },
      { chemin: 'types/service.schema.yaml',
        data: { title: 'Service', 'x-archimate': 'Serving' } }
    ],
    documents: [
      { chemin: 'objets/prc-pret.yaml',
        data: { cle: 'PRC-PRET', type: 'processus', nom: 'Prêt de livres' } },
      { chemin: 'objets/app-cat.yaml',
        data: { cle: 'APP-CAT', type: 'application', nom: 'Catalogue des ouvrages' } },
      { chemin: 'objets/app-sigb.yaml',
        data: { cle: 'APP-SIGB', type: 'application', nom: 'Gestion des prêts' } },
      { chemin: 'objets/rel-flx.yaml',
        data: { cle: 'REL-FLX', type: 'flux', source: 'APP-CAT', cible: 'APP-SIGB',
          nom: 'envoie les réservations', proprietes: { mode: 'temps réel' } } },
      { chemin: 'objets/rel-srv.yaml',
        data: { cle: 'REL-SRV', type: 'service', source: 'APP-SIGB', cible: 'PRC-PRET',
          nom: 'sert' } }
    ],
    elements: [ 'PRC-PRET', 'APP-CAT', 'APP-SIGB' ],
    relationships: [ 'REL-FLX', 'REL-SRV' ],
    vues: [ {
      id: 'VUE-1', nom: 'Prêts',
      noeuds: [
        { id: 'NA', element: 'PRC-PRET' },
        { id: 'NB', element: 'APP-CAT' },
        { id: 'NC', element: 'APP-SIGB' } ],
      connexions: [
        { id: 'C1', relationship: 'REL-FLX', de: 'NB', vers: 'NC' },
        { id: 'C2', relationship: 'REL-SRV', de: 'NC', vers: 'NA' } ]
    } ]
  };

  if (cultures) {
    base.cultures = [ 'en-GB' ];
    base.culture_affichee = 'en-GB';
    base.libelles = {
      'en-GB': { 'APP-CAT': 'Book catalogue', 'REL-FLX': 'sends bookings' }
    };
  }

  return { ...base, ...extra };
}

const flat = (text) => (text || '').replace(/\s+/g, '');

describe('cultures d\'un modèle (ticket 131fe275)', () => {

  let container, editor;

  afterEach(() => {
    editor?.destroy();
    editor = null;
    container?.remove();
    document.querySelectorAll('urban-archimate').forEach((element) => element.remove());
  });

  async function build(input = model(), options = {}) {
    container = createContainer();
    editor = new UrbanArchimateEditor({ container, ...options });

    const events = { changed: [], culture: [] };
    editor.on('changed', (detail) => events.changed.push(detail));
    editor.on('culture-change', (detail) => events.culture.push(detail));

    const { warnings } = await editor.load(input);
    const registry = editor.getDiagram().get('elementRegistry');

    return { registry, events, warnings };
  }

  const shown = (registry, id) => ({
    name: registry.get(id).name,
    nonTraduit: !!registry.get(id).uaNonTraduit,
    marque: !!registry.getGraphics(id).querySelector('.ua-non-traduit'),
    texte: flat(registry.getGraphics(id).textContent)
  });

  it('sans les clés : rien ne change, ni dessin ni save (non-régression)', async () => {
    const { registry, events } = await build(model({ cultures: false }));

    expect(shown(registry, 'n-VUE-1-NB'))
      .toEqual({ name: 'Catalogue des ouvrages', nonTraduit: false, marque: false,
        texte: flat('Catalogue des ouvrages') });
    expect(editor.getDiagram().get('canvas')._svg.querySelector('.ua-non-traduit')).toBeNull();

    const saved = editor.save().modele;
    expect(Object.keys(saved)).not.toContain('cultures');
    expect(Object.keys(saved)).not.toContain('culture_affichee');
    expect(Object.keys(saved)).not.toContain('libelles');

    expect(editor.getCultures()).toEqual([]);
    expect(editor.getDisplayedCulture()).toBe(null);

    // culture-change au chargement, même sans cultures
    expect(events.culture).toEqual([ { cultures: [], culture_affichee: null } ]);
  });

  it('en-GB : les deux libellés anglais, les autres objets d\'origine avec la marque', async () => {
    expect(validateHydratedModel(model()).errors).toEqual([]);

    const { registry, events } = await build();

    expect(events.culture).toEqual([ { cultures: [ 'en-GB' ], culture_affichee: 'en-GB' } ]);
    expect(events.changed).toEqual([]);

    // l'élément traduit
    expect(shown(registry, 'n-VUE-1-NB')).toEqual(
      { name: 'Book catalogue', nonTraduit: false, marque: false, texte: 'Bookcatalogue' });

    // les éléments sans libellé anglais : l'original, marqué, en italique
    const pret = shown(registry, 'n-VUE-1-NA');
    expect(pret).toEqual({ name: 'Prêt de livres', nonTraduit: true, marque: true,
      texte: flat('Prêt de livresNon traduit') });
    expect(getComputedStyle(registry.getGraphics('n-VUE-1-NA')
      .querySelector('text')).fontStyle).toBe('italic');

    // la relation traduite : seule l'étiquette $.nom l'est
    expect(shown(registry, 'c-VUE-1-C1_label_0'))
      .toEqual({ name: 'sends bookings', nonTraduit: false, marque: false, texte: 'sendsbookings' });
    expect(shown(registry, 'c-VUE-1-C1_label_1'))
      .toEqual({ name: 'temps réel', nonTraduit: false, marque: false, texte: 'tempsréel' });

    // la relation sans libellé anglais : son étiquette par défaut marquée
    expect(shown(registry, 'c-VUE-1-C2_label_0')).toMatchObject(
      { name: 'sert', nonTraduit: true, marque: true });

    // les noms des objets du modèle ne changent pas
    expect(editor.getDiagram().get('elementRegistry').get('n-VUE-1-NB')
      .businessObject.elementRef.name).toBe('Catalogue des ouvrages');
  });

  it('setDisplayedCulture(null) : les originaux sans marque, géométrie identique', async () => {
    const { registry, events } = await build();

    const geometry = () => registry.getAll()
      .filter((element) => !element.labelTarget && element.id !== '__implicitroot')
      .map((element) => JSON.stringify(element.waypoints ||
        [ element.x, element.y, element.width, element.height ]));

    const before = geometry();
    const graphique = JSON.stringify(editor.save().graphique);
    const centre = (id) => {
      const label = registry.get(id);
      return [ label.x + label.width / 2, label.y + label.height / 2 ];
    };
    const centreBefore = centre('c-VUE-1-C1_label_0');

    editor.setDisplayedCulture(null);

    expect(editor.getDisplayedCulture()).toBe(null);
    expect(shown(registry, 'n-VUE-1-NB').name).toBe('Catalogue des ouvrages');
    expect(shown(registry, 'c-VUE-1-C1_label_0').name).toBe('envoie les réservations');
    expect(editor.getDiagram().get('canvas')._svg.querySelector('.ua-non-traduit')).toBeNull();
    expect(registry.getAll().some((element) => element.uaNonTraduit)).toBe(false);

    // redessiné sur place : rien n'a bougé, l'étiquette reste centrée
    expect(geometry()).toEqual(before);
    const [ cx, cy ] = centre('c-VUE-1-C1_label_0');
    expect(Math.abs(cx - centreBefore[ 0 ])).toBeLessThanOrEqual(1);
    expect(Math.abs(cy - centreBefore[ 1 ])).toBeLessThanOrEqual(1);

    // en édition, le choix est sauvé : culture-change et changed
    expect(events.culture.at(-1)).toEqual({ cultures: [ 'en-GB' ], culture_affichee: null });
    expect(events.changed).toEqual([ { scope: 'model' } ]);
    expect(Object.keys(editor.save().modele)).not.toContain('culture_affichee');

    // et retour : le graphique sauvé n'a pas changé
    editor.setDisplayedCulture('en-GB');
    expect(shown(registry, 'n-VUE-1-NB').name).toBe('Book catalogue');
    expect(JSON.stringify(editor.save().graphique)).toBe(graphique);

    // même culture : rien
    const count = events.culture.length;
    editor.setDisplayedCulture('en-GB');
    expect(events.culture.length).toBe(count);
  });

  it('une culture inconnue est refusée par une erreur typée', async () => {
    await build();

    for (const call of [
      () => editor.setDisplayedCulture('de'),
      () => editor.setLabel('de', 'APP-CAT', 'Buchkatalog'),
      () => editor.countLabels('de')
    ]) {
      let error;
      try {
        call();
      } catch (caught) {
        error = caught;
      }

      expect(error?.name).toBe('CultureError');
      expect(error?.code).toBe('culture-inconnue');
    }

    expect(() => editor.setLabel('en-GB', 'INCONNU', 'x')).toThrow(/ni un élément ni une relation/);
    expect(() => editor.setCultures([ 'en GB' ])).toThrow(/culture|code/i);
  });

  it('setLabel → save → loadModel : le même dessin', async () => {
    const { registry, events } = await build();

    editor.setLabel('en-GB', 'PRC-PRET', '  Book lending ');
    editor.setLabel('en-GB', 'REL-SRV', 'serves');

    expect(events.changed).toEqual([ { scope: 'model' }, { scope: 'model' } ]);
    expect(shown(registry, 'n-VUE-1-NA')).toMatchObject(
      { name: 'Book lending', nonTraduit: false, marque: false });
    expect(shown(registry, 'c-VUE-1-C2_label_0')).toMatchObject(
      { name: 'serves', nonTraduit: false, marque: false });
    expect(editor.getLabels('PRC-PRET')).toEqual({ 'en-GB': 'Book lending' });

    const names = () => registry.getAll()
      .filter((element) => element.name !== undefined)
      .map((element) => `${ element.id }=${ element.name }/${ !!element.uaNonTraduit }`)
      .sort();

    const drawn = names();
    const saved = editor.save().modele;

    expect(saved.libelles).toEqual({ 'en-GB': {
      'APP-CAT': 'Book catalogue',
      'PRC-PRET': 'Book lending',
      'REL-FLX': 'sends bookings',
      'REL-SRV': 'serves'
    } });

    editor.destroy();
    container.remove();

    // le modèle rechargé : les mêmes objets, les clés de culture sauvées
    const reloaded = await build({
      ...model({ cultures: false }),
      cultures: saved.cultures,
      culture_affichee: saved.culture_affichee,
      libelles: saved.libelles
    });

    const registryAfter = reloaded.registry;
    expect(registryAfter.getAll()
      .filter((element) => element.name !== undefined)
      .map((element) => `${ element.id }=${ element.name }/${ !!element.uaNonTraduit }`)
      .sort()).toEqual(drawn);

    // vide ou null retire le libellé
    editor.setLabel('en-GB', 'PRC-PRET', '');
    expect(shown(registryAfter, 'n-VUE-1-NA')).toMatchObject(
      { name: 'Prêt de livres', nonTraduit: true, marque: true });
    editor.setLabel('en-GB', 'REL-SRV', null);
    expect(editor.getLabels('REL-SRV')).toEqual({});
  });

  it('retirer un objet ou une culture puis sauver retire ses libellés', async () => {
    const { registry, events } = await build();

    expect(editor.countLabels('en-GB')).toBe(2);

    // le catalogue retiré emporte son flux : plus aucun libellé sauvé
    editor.getDiagram().get('modeling').removeElements([ registry.get('n-VUE-1-NB') ]);

    expect(editor.countLabels('en-GB')).toBe(0);
    expect(Object.keys(editor.save().modele)).not.toContain('libelles');

    // annulé : ils reviennent
    editor.getDiagram().get('commandStack').undo();
    expect(editor.countLabels('en-GB')).toBe(2);

    // la culture retirée : ses libellés et la culture affichée partent
    const changed = events.changed.length;
    editor.setCultures([]);

    expect(events.changed.length).toBe(changed + 1);
    expect(events.culture.at(-1)).toEqual({ cultures: [], culture_affichee: null });
    expect(editor.getDisplayedCulture()).toBe(null);
    expect(shown(registry, 'n-VUE-1-NB').name).toBe('Catalogue des ouvrages');
    expect(editor.getDiagram().get('canvas')._svg.querySelector('.ua-non-traduit')).toBeNull();

    const saved = editor.save().modele;
    expect(saved.cultures).toEqual([]);
    expect(Object.keys(saved)).not.toContain('culture_affichee');
    expect(Object.keys(saved)).not.toContain('libelles');
    expect(editor.getLabels('APP-CAT')).toEqual({});
  });

  it('lecture seule : setDisplayedCulture redessine sans `changed`, le reste est refusé', async () => {
    const { registry, events } = await build(model(), { readOnly: true });

    editor.setDisplayedCulture(null);

    expect(shown(registry, 'n-VUE-1-NB').name).toBe('Catalogue des ouvrages');
    expect(events.culture.at(-1)).toEqual({ cultures: [ 'en-GB' ], culture_affichee: null });
    expect(events.changed).toEqual([]);

    for (const call of [
      () => editor.setLabel('en-GB', 'APP-CAT', 'x'),
      () => editor.setCultures([ 'en-GB', 'de' ])
    ]) {
      let error;
      try {
        call();
      } catch (caught) {
        error = caught;
      }

      expect(error?.code).toBe('lecture-seule');
    }
  });

  it('culture_affichee inconnue : les originaux et un avertissement', async () => {
    const { registry, warnings, events } = await build(model({ culture_affichee: 'de' }));

    expect(warnings.some((warning) => warning.code === 'culture-affichee-inconnue')).toBe(true);
    expect(editor.getDisplayedCulture()).toBe(null);
    expect(events.culture).toEqual([ { cultures: [ 'en-GB' ], culture_affichee: null } ]);
    expect(shown(registry, 'n-VUE-1-NB').name).toBe('Catalogue des ouvrages');
    expect(editor.getDiagram().get('canvas')._svg.querySelector('.ua-non-traduit')).toBeNull();
    expect(Object.keys(editor.save().modele)).not.toContain('culture_affichee');
  });

  it('search : par le libellé d\'origine ou affiché, rend le texte affiché', async () => {
    await build();

    expect(await editor.search('Book')).toEqual([
      { cle: 'APP-CAT', libelle: 'Book catalogue' },
      { cle: 'REL-FLX', libelle: 'sends bookings' }
    ]);
    expect(await editor.search('ouvrages')).toEqual([ { cle: 'APP-CAT', libelle: 'Book catalogue' } ]);
    expect(await editor.search('Prêt de')).toEqual([ { cle: 'PRC-PRET', libelle: 'Prêt de livres' } ]);

    editor.setDisplayedCulture(null);
    expect(await editor.search('Book')).toEqual([]);
  });

  it('updateObject : le dessin garde la culture affichée', async () => {
    const { registry } = await build();

    editor.updateObject({ cle: 'APP-CAT', type: 'application', nom: 'Catalogue' });
    editor.updateObject({ cle: 'PRC-PRET', type: 'processus', nom: 'Prêt' });
    editor.updateObject({ cle: 'REL-FLX', type: 'flux', source: 'APP-CAT', cible: 'APP-SIGB',
      nom: 'envoie', proprietes: { mode: 'nuit' } });

    expect(shown(registry, 'n-VUE-1-NB')).toMatchObject({ name: 'Book catalogue', marque: false });
    expect(shown(registry, 'n-VUE-1-NA')).toMatchObject({ name: 'Prêt', marque: true });
    expect(shown(registry, 'c-VUE-1-C1_label_0').name).toBe('sends bookings');
    expect(shown(registry, 'c-VUE-1-C1_label_1').name).toBe('nuit');

    // et sans culture affichée : les nouveaux noms d'origine
    editor.setDisplayedCulture(null);
    expect(shown(registry, 'n-VUE-1-NB').name).toBe('Catalogue');
    expect(shown(registry, 'c-VUE-1-C1_label_0').name).toBe('envoie');
  });

  it('exports : SVG et textes dans la culture affichée, sans marque', async () => {
    await build();

    const svg = (await editor.exportDiagram({ format: 'svg' })).content;
    const drawn = flat(new DOMParser().parseFromString(svg, 'image/svg+xml')
      .documentElement.textContent);

    expect(drawn).toContain('Bookcatalogue');
    expect(drawn).toContain('sendsbookings');
    expect(drawn).toContain(flat('Prêt de livres'));
    expect(svg).not.toContain('ua-non-traduit');
    expect(svg).not.toContain('Non traduit');
    expect(svg).not.toContain('italic');

    const mermaid = (await editor.exportDiagram({ format: 'mermaid' })).content;
    expect(mermaid).toContain('Book catalogue');
    expect(mermaid).toContain('Prêt de livres');

    // Mermaid n'écrit que le type des relations ; PlantUML écrit leur nom
    const plantuml = (await editor.exportDiagram({ format: 'plantuml' })).content;
    expect(plantuml).toContain('Book catalogue');
    expect(plantuml).toContain('sends bookings');

    const exchange = editor.exportExchange();
    expect(exchange).toContain(
      '<name xml:lang="en-GB">Book catalogue</name>\n' +
      '      <name xml:lang="fr">Catalogue des ouvrages</name>');

    // le dessin à l'écran garde sa marque
    expect(editor.getDiagram().get('canvas')._svg.querySelector('.ua-non-traduit')).not.toBeNull();
  });

  it('<urban-archimate> : les méthodes et l\'événement culture-change', async () => {
    const element = document.createElement('urban-archimate');
    element.setAttribute('style', 'display:block;width:1200px;height:800px');
    document.body.appendChild(element);

    const cultures = [];
    const changed = [];
    element.addEventListener('culture-change', (event) => cultures.push(event.detail));
    element.addEventListener('changed', (event) => changed.push(event.detail));

    expect(element.getCultures()).toEqual([]);
    expect(element.getDisplayedCulture()).toBe(null);

    await element.loadModel(model());

    expect(cultures).toEqual([ { cultures: [ 'en-GB' ], culture_affichee: 'en-GB' } ]);
    expect(element.getCultures()).toEqual([ 'en-GB' ]);
    expect(element.getLabels('APP-CAT')).toEqual({ 'en-GB': 'Book catalogue' });
    expect(element.countLabels('en-GB')).toBe(2);

    element.setCultures([ 'en-GB', 'de' ]);
    element.setLabel('de', 'APP-CAT', 'Buchkatalog');
    element.setDisplayedCulture('de');

    expect(cultures.at(-1)).toEqual({ cultures: [ 'en-GB', 'de' ], culture_affichee: 'de' });
    expect(changed.length).toBe(3);
    expect(element.editor.getDiagram().get('elementRegistry').get('n-VUE-1-NB').name)
      .toBe('Buchkatalog');
    expect(element.save().modele.libelles).toEqual({
      'en-GB': { 'APP-CAT': 'Book catalogue', 'REL-FLX': 'sends bookings' },
      de: { 'APP-CAT': 'Buchkatalog' }
    });
  });
});

describe('attribut no-untranslated-mark (ticket 50e8d9ff)', () => {

  afterEach(() => {
    document.querySelectorAll('urban-archimate').forEach((element) => element.remove());
  });

  async function shown(attributes = [], input = model()) {
    const element = document.createElement('urban-archimate');
    element.setAttribute('style', 'display:block;width:1200px;height:800px');

    for (const attribute of attributes) {
      element.setAttribute(attribute, '');
    }

    document.body.appendChild(element);

    const changed = [];
    element.addEventListener('changed', (event) => changed.push(event.detail));

    await element.loadModel(input);

    return { element, changed };
  }

  const registryOf = (element) => element.editor.getDiagram().get('elementRegistry');
  const marks = (element) => element.shadowRoot.querySelectorAll('.ua-non-traduit').length;
  const italic = (element, id) => getComputedStyle(registryOf(element).getGraphics(id)
    .querySelector('text')).fontStyle;

  it('sans l\'attribut : la marque de la 0.13.0 (non-régression)', async () => {
    const { element } = await shown();

    expect(element.noUntranslatedMark).toBe(false);
    expect(element.editor.getUntranslatedMark()).toBe(true);
    expect(marks(element)).toBe(3);
    expect(italic(element, 'n-VUE-1-NA')).toBe('italic');
  });

  it('posé avant le chargement : le nom d\'origine, sans cercle ni italique', async () => {
    const { element } = await shown([ 'no-untranslated-mark' ]);
    const registry = registryOf(element);

    expect(element.noUntranslatedMark).toBe(true);
    expect(element.editor.getUntranslatedMark()).toBe(false);

    // la traduction reste, l'objet sans libellé garde son nom d'origine
    expect(registry.get('n-VUE-1-NB').name).toBe('Book catalogue');
    expect(registry.get('n-VUE-1-NA').name).toBe('Prêt de livres');
    expect(registry.get('n-VUE-1-NA').uaNonTraduit).toBeFalsy();
    expect(registry.get('c-VUE-1-C2_label_0').name).toBe('sert');

    expect(marks(element)).toBe(0);
    expect(italic(element, 'n-VUE-1-NA')).toBe('normal');
    expect(getComputedStyle(registry.getGraphics('c-VUE-1-C2_label_0')
      .querySelector('text')).fontStyle).toBe('normal');
  });

  it('posé puis retiré après le chargement : redessiné sur place, sans `changed`', async () => {
    const { element, changed } = await shown();
    const editor = element.editor;

    // un changement depuis le chargement : il doit survivre (pas de rechargement)
    element.setLabel('en-GB', 'APP-SIGB', 'Loans system');
    changed.length = 0;

    element.noUntranslatedMark = true;

    expect(element.hasAttribute('no-untranslated-mark')).toBe(true);
    expect(element.editor).toBe(editor);
    expect(marks(element)).toBe(0);
    expect(italic(element, 'n-VUE-1-NA')).toBe('normal');
    expect(registryOf(element).get('n-VUE-1-NC').name).toBe('Loans system');

    element.removeAttribute('no-untranslated-mark');

    expect(element.editor).toBe(editor);
    expect(marks(element)).toBe(2);
    expect(italic(element, 'n-VUE-1-NA')).toBe('italic');
    expect(changed).toEqual([]);

    // le modèle n'a pas bougé
    expect(element.save().modele.libelles[ 'en-GB' ][ 'APP-SIGB' ]).toBe('Loans system');
  });

  it('indépendant de read-only : lecture seule avec la marque, édition sans', async () => {
    const lecture = await shown([ 'read-only' ]);
    expect(marks(lecture.element)).toBe(3);

    const edition = await shown([ 'no-untranslated-mark' ]);
    expect(edition.element.readOnly).toBe(false);
    expect(marks(edition.element)).toBe(0);

    // et en lecture seule, l'attribut agit aussi
    lecture.element.noUntranslatedMark = true;
    expect(marks(lecture.element)).toBe(0);
    expect(lecture.changed).toEqual([]);
  });

  it('les exports restent sans marque, avec ou sans l\'attribut', async () => {
    for (const attributes of [ [], [ 'no-untranslated-mark' ] ]) {
      const { element } = await shown(attributes);
      const svg = (await element.exportDiagram({ format: 'svg' })).content;

      expect(svg).not.toContain('ua-non-traduit');
      expect(svg).not.toContain('italic');
      element.remove();
    }
  });
});
