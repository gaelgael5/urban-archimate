/**
 * The DEMONSTRATION HOST: what Ossie-studio will be for the
 * component, played here by a static page. It owns the files
 * (objects, types, rules, models, graphics), hydrates a model,
 * provides the toolbox and answers the drop, allowedRelations, paste,
 * allowedGenericRelations and attach delegates. The component itself
 * never touches these files.
 */

import { load as parseYaml } from 'js-yaml';

import type {
  AllowedRelationType,
  CartographyObject,
  Delegates,
  DropResult,
  Generic,
  HydratedModel,
  LinkEnd,
  Model,
  NewView,
  PasteResult,
  RuleBlock,
  ToolboxContext,
  ToolGroup,
  TypeSchema
} from '../src/contract/types.ts';

// every data file, embedded raw at build time
const files: Record<string, string> = {};

for (const [ path, contents ] of Object.entries(
  import.meta.glob('./donnees/**/*.yaml', {
    query: '?raw',
    import: 'default',
    eager: true
  }) as Record<string, string>)) {

  // './donnees/cartographie/...' -> 'cartographie/...'
  files[ path.replace('./donnees/', '') ] = contents;
}

function read<T>(chemin: string): T {
  const contents = files[ chemin ];

  if (contents === undefined) {
    throw new Error(`fichier inconnu côté hôte : ${ chemin }`);
  }

  return parseYaml(contents) as T;
}

/** The two demo models. */
export const MODELES = [
  'cartographie/modeles/parcours-commande-metier.modele.yaml',
  'cartographie/modeles/boutique-applicatif.modele.yaml'
];

const typePathOf = (slug: string) => `cartographie/types/${ slug }.schema.yaml`;

/** All objects of the space, by key. */
function allObjects(): Map<string, { chemin: string, data: CartographyObject }> {
  const objects = new Map<string, { chemin: string, data: CartographyObject }>();

  for (const chemin of Object.keys(files)) {
    if (chemin.startsWith('cartographie/objets/')) {
      const data = read<CartographyObject>(chemin);
      objects.set(data.cle, { chemin, data });
    }
  }

  return objects;
}

/** Hydrates a model: every reference carries its content in `data`. */
export function hydrate(modelePath: string): HydratedModel {
  const modele = read<Model>(modelePath);

  const documents = (modele.documents || []).map((chemin) => ({
    chemin,
    data: read<CartographyObject>(chemin)
  }));

  const typeSlugs = [ ...new Set(documents.map((doc) => doc.data.type)) ];

  return {
    id: modele.id,
    nom: modele.nom,
    description: modele.description,
    regles: { chemin: modele.regles, data: read(modele.regles) },
    graphique: { chemin: modele.graphique, data: read(modele.graphique) },
    types: typeSlugs.map((slug) => ({
      chemin: typePathOf(slug),
      data: read<TypeSchema>(typePathOf(slug))
    })),
    documents,
    elements: modele.elements,
    relationships: modele.relationships,
    vues: modele.vues
  };
}

// --- toolbox ----------------------------------------------------------

// Couche ArchiMate de chaque type de l'hôte. L'icône pointe sur le token de
// notation de la couche (--ua-notation-<couche>) : rendue dans le shadow DOM
// du composant, elle suit le thème au lieu d'une couleur écrite ici.
const LAYER_OF: Record<string, string> = {
  client: 'metier', vendeur: 'metier', 'processus-de-vente': 'metier',
  'evenement-metier': 'metier', 'service-metier': 'metier',
  'document-metier': 'metier',
  application: 'application', 'service-applicatif': 'application', donnees: 'application',
  serveur: 'technologie'
};

function iconeOf(objet: CartographyObject): string {
  if (objet.type === 'jonction') {
    // « et » plein, « ou » creux, comme dans le diagramme
    const creux = objet.proprietes?.jonction === 'Or';

    return '<svg viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg">' +
      '<circle cx="8" cy="8" r="4.5" style="fill: var(--ua-notation-' +
      `${ creux ? 'element' : 'trait' }); stroke: var(--ua-notation-trait)"/></svg>`;
  }

  const couche = LAYER_OF[ objet.type ] || 'autre';

  // le bloc blanc et sa bande de couche, comme dans le diagramme
  return '<svg viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg">' +
    '<rect x="1.5" y="3.5" width="13" height="9" rx="1" ' +
    'style="fill: var(--ua-notation-element); stroke: var(--ua-notation-trait)"/>' +
    `<rect x="1.5" y="3.5" width="3" height="9" style="fill: var(--ua-notation-${ couche })"/></svg>`;
}

const GROUPES: { id: string, libelle: string, types: string[] }[] = [
  { id: 'metier', libelle: 'Objets — Métier',
    types: [ 'client', 'vendeur', 'processus-de-vente', 'evenement-metier',
      'service-metier', 'document-metier' ] },
  { id: 'application', libelle: 'Objets — Application & technologie',
    types: [ 'application', 'service-applicatif', 'donnees', 'serveur' ] },
  { id: 'jonctions', libelle: 'Jonctions',
    types: [ 'jonction' ] },
  { id: 'relations', libelle: 'Relations existantes',
    types: [ 'acces', 'declenchement', 'affectation', 'realisation',
      'service', 'flux' ] }
];

/**
 * Generic tools (mock-up): one per element type of the host. Dropping
 * one asks nothing: the component places a generic element of that
 * type, named after the tool, attached to no object.
 */
function genericTools(): ToolGroup {
  const types = GROUPES
    .filter((groupe) => groupe.id === 'metier' || groupe.id === 'application')
    .flatMap((groupe) => groupe.types);

  return {
    id: 'maquette',
    libelle: 'Maquette — éléments génériques',
    outils: types.map((type) => {
      const schema = read<TypeSchema>(typePathOf(type));

      return {
        cle: `GENERIQUE-${ type.toUpperCase() }`,
        libelle: schema.title || type,
        icone: iconeOf({ cle: '', type }),
        generique: { type, archimate: schema[ 'x-archimate' ] }
      };
    })
  };
}

export function toolbox(): ToolGroup[] {
  const objects = allObjects();

  const groupes = GROUPES.map((groupe) => ({
    id: groupe.id,
    libelle: groupe.libelle,
    outils: [ ...objects.values() ]
      .filter((objet) => groupe.types.includes(objet.data.type))
      .map((objet) => ({
        cle: objet.data.cle,
        libelle: objet.data.nom || objet.data.cle,
        icone: iconeOf(objet.data)
      }))
  })).filter((groupe) => groupe.outils.length);

  return [ ...groupes, genericTools() ];
}

// --- drop delegate ----------------------------------------------------

export function drop(cle: string): DropResult {
  const objet = allObjects().get(cle);

  if (!objet) {
    throw new Error(`objet inconnu côté hôte : ${ cle }`);
  }

  const regles = read<{ elements?: { type?: string }[], relationships?: { type?: string }[] }>(
    'cartographie/regles/standard.rules.yaml');

  const isRelation = !!(objet.data.source && objet.data.cible);
  const blocs = isRelation ? regles.relationships : regles.elements;

  return {
    objet,
    schemaType: {
      chemin: typePathOf(objet.data.type),
      data: read<TypeSchema>(typePathOf(objet.data.type))
    },
    regles: (blocs || []).find((bloc) => bloc.type === objet.data.type)
  };
}

// --- allowed relations -------------------------------------------------

/** The host's own relationship rules, by (source type, target type). */
const RELATIONS_PERMISES: { de: string[], vers: string[], types: string[] }[] = [
  { de: [ 'processus-de-vente' ], vers: [ 'document-metier' ], types: [ 'acces' ] },
  { de: [ 'application' ], vers: [ 'donnees' ], types: [ 'acces' ] },
  { de: [ 'evenement-metier', 'processus-de-vente' ],
    vers: [ 'processus-de-vente' ], types: [ 'declenchement' ] },
  { de: [ 'evenement-metier', 'processus-de-vente', 'jonction' ],
    vers: [ 'jonction' ], types: [ 'declenchement' ] },
  { de: [ 'jonction' ], vers: [ 'processus-de-vente', 'evenement-metier' ],
    types: [ 'declenchement' ] },
  { de: [ 'client', 'vendeur', 'serveur' ],
    vers: [ 'processus-de-vente', 'application' ], types: [ 'affectation' ] },
  { de: [ 'processus-de-vente' ], vers: [ 'service-metier' ], types: [ 'realisation' ] },
  { de: [ 'application' ], vers: [ 'service-applicatif' ], types: [ 'realisation' ] },
  { de: [ 'service-applicatif' ], vers: [ 'processus-de-vente' ], types: [ 'service' ] },
  { de: [ 'application' ], vers: [ 'application' ], types: [ 'flux' ] }
];

export function allowedRelations(
    cleSource: string,
    cleCible: string
): AllowedRelationType[] {

  const objects = allObjects();
  const source = objects.get(cleSource);
  const cible = objects.get(cleCible);

  if (!source || !cible) {
    return [];
  }

  return relationTypesBetween(source.data.type, cible.data.type);
}

/**
 * Relation types of a link drawn with a generic element (mock-up): the
 * same rules, read on the types of the two ends.
 */
export function allowedGenericRelations(
    source: LinkEnd,
    cible: LinkEnd
): AllowedRelationType[] {

  return relationTypesBetween(source.type, cible.type);
}

function relationTypesBetween(typeSource: string, typeCible: string): AllowedRelationType[] {
  const types = new Set<string>();

  for (const regle of RELATIONS_PERMISES) {
    if (regle.de.includes(typeSource) && regle.vers.includes(typeCible)) {
      regle.types.forEach((type) => types.add(type));
    }
  }

  return [ ...types ].map((type) => {
    const schema = read<TypeSchema>(typePathOf(type));

    return {
      type,
      archimate: schema[ 'x-archimate' ],
      libelle: schema.title || type,
      schema
    };
  });
}

// --- paste delegate ---------------------------------------------------

/**
 * Types each viewpoint of the demo refuses (the host's own rule): the
 * business process view takes no technology. A view without viewpoint
 * takes everything.
 */
const REFUSES_PAR_POINT_DE_VUE: Record<string, string[]> = {
  'business-process-cooperation': [ 'serveur' ]
};

/**
 * The host decides what a paste places: the objects still in its space,
 * with their current data, unless the viewpoint of the view refuses
 * their type.
 */
export function paste(keys: string[], context: ToolboxContext): PasteResult {
  const objects = allObjects();
  const refuses = REFUSES_PAR_POINT_DE_VUE[ context.pointDeVue || '' ] || [];

  const regles = read<{ elements?: RuleBlock[], relationships?: RuleBlock[] }>(
    'cartographie/regles/standard.rules.yaml');

  const result: Required<PasteResult> = {
    objects: [],
    schemas: [],
    rules: { elements: regles.elements, relationships: regles.relationships },
    refused: []
  };

  for (const key of keys) {
    const objet = objects.get(key);

    if (!objet) {
      result.refused.push({ key, reason: 'objet supprimé depuis la copie' });
    } else if (refuses.includes(objet.data.type)) {
      result.refused.push({ key, reason: 'type interdit par le point de vue de la vue' });
    } else {
      result.objects.push(objet);

      const chemin = typePathOf(objet.data.type);

      if (!result.schemas.some((schema) => schema.chemin === chemin)) {
        result.schemas.push({ chemin, data: read<TypeSchema>(chemin) });
      }
    }
  }

  return result;
}

// --- attach delegate --------------------------------------------------

/** The objects of the space of one type, by name. */
export function objectsOfType(type: string): CartographyObject[] {
  return [ ...allObjects().values() ]
    .map((objet) => objet.data)
    .filter((objet) => objet.type === type)
    .sort((a, b) => (a.nom || a.cle).localeCompare(b.nom || b.cle));
}

/**
 * How the page lets the user choose the object of a generic element
 * (its own dialog): resolves to the chosen key, or null to cancel.
 */
export type ObjectChooser = (
  generique: Generic,
  candidats: CartographyObject[]
) => Promise<string | null>;

/**
 * How the page asks for a new view (its own dialog, the viewpoint chosen
 * in ITS list): resolves to the view, or null to cancel.
 */
export type ViewAsker = () => Promise<NewView | null>;

/** The viewpoints the demo host offers for a new view. */
export const POINTS_DE_VUE: { id: string; libelle: string }[] = [
  { id: 'application-cooperation', libelle: 'Coopération applicative' },
  { id: 'business-process-cooperation', libelle: 'Coopération des processus métier' },
  { id: 'organisation', libelle: 'Organisation' },
  { id: 'technology', libelle: 'Technologie' }
];

/** The delegates handed to the component. */
export function delegates(choose?: ObjectChooser, askView?: ViewAsker): Delegates {
  return {
    toolbox: () => toolbox(),
    drop: (cle) => drop(cle),
    allowedRelations: (s, c) => allowedRelations(s, c),
    paste: (keys, context) => paste(keys, context),
    allowedGenericRelations: (s, c) => allowedGenericRelations(s, c),

    // « Rattacher à un objet » : la page fait choisir un objet du même
    // type, puis le rend comme une pose
    ...(choose
      ? {
        attach: async (generique: Generic) => {
          const cle = await choose(generique, objectsOfType(generique.type));

          return cle ? drop(cle) : null;
        }
      }
      : {}),

    // « + » des onglets : la page demande la vue dans sa propre fenêtre,
    // le point de vue choisi dans sa liste
    ...(askView ? { addView: () => askView() } : {})
  };
}
