/**
 * Text exports of a view (urban-* export standard): Mermaid
 * (styled flowchart) and PlantUML (standard ArchiMate library).
 *
 * What is exported is what ONE view shows (its nodes and
 * connections), not every object of the model. Drawing positions are
 * not carried over: Mermaid and PlantUML lay out themselves. A node
 * or connection that does not resolve (object gone, unknown
 * relationship) is skipped and counted; notes are not exported and
 * are counted. A generic element (mock-up) is exported as an element
 * of its type marked « maquette »; a link drawn only, as a relation of
 * its type.
 *
 * Reference behavior: the Mermaid and PlantUML exports Ossie-studio
 * produced server side (tickets Ossie db06b8e6 and 410c205e), as
 * described in the urban-archimate ticket 23100303.
 */

import type { HydratedModel, ModelView, ViewNode } from '../contract/types.ts';

import { FULL_ELEMENT_MAP } from '../../lib/util/ModelUtil.js';
import { applyRules } from '../rules/engine.ts';
import { displayedName } from '../model/cultures.ts';

import type { ExportWarning } from './types.ts';

export interface TextExport {
  content: string;
  counts: { exported: Record<string, number>, skipped: Record<string, number> };
  warnings: ExportWarning[];
}

/** Layer key (Mermaid class, PlantUML prefix) of an ArchiMate type. */
const LAYERS: Record<string, { key: string, prefix: string }> = {
  'Strategy': { key: 'strategie', prefix: 'Strategy' },
  'Business': { key: 'metier', prefix: 'Business' },
  'Application': { key: 'application', prefix: 'Application' },
  'Technology': { key: 'technologie', prefix: 'Technology' },
  'Physical': { key: 'physique', prefix: 'Physical' },
  'Motivation': { key: 'motivation', prefix: 'Motivation' },
  'Implementation & Migration': { key: 'implementation', prefix: 'Implementation' },
  'Other': { key: 'autre', prefix: 'Other' }
};

/** Colors close to the ArchiMate convention, one class per layer. */
const LAYER_STYLES: Record<string, string> = {
  strategie: 'fill:#f5deaa,stroke:#a07a2c,color:#1c2529',
  metier: 'fill:#ffffb5,stroke:#a8a23a,color:#1c2529',
  application: 'fill:#b5ffff,stroke:#3a8fa8,color:#1c2529',
  technologie: 'fill:#c9e7b7,stroke:#4f8a3a,color:#1c2529',
  physique: 'fill:#c9e7b7,stroke:#4f8a3a,color:#1c2529',
  motivation: 'fill:#ccccff,stroke:#5a5aa8,color:#1c2529',
  implementation: 'fill:#ffe0e0,stroke:#a85a5a,color:#1c2529',
  autre: 'fill:#e8e8e8,stroke:#6b6b6b,color:#1c2529',
  jonction: 'fill:#1c2529,stroke:#1c2529,color:#1c2529'
};

/** Relationships drawn dotted (the others are solid). */
const DOTTED = new Set([ 'Access', 'Influence', 'Association', 'Realization', 'Specialization' ]);

const RELATIONSHIP_MACROS = new Set([
  'Access', 'Aggregation', 'Assignment', 'Association', 'Composition', 'Flow',
  'Influence', 'Realization', 'Serving', 'Specialization', 'Triggering'
]);

interface ElementItem {
  kind: 'element';
  alias: string;
  name: string;
  type: string;
  children: Item[];

  /** A generic element (mock-up): attached to no object. */
  maquette?: boolean;
}

interface FrameItem {
  kind: 'frame';
  alias: string;
  name: string;
  children: Item[];
}

type Item = ElementItem | FrameItem;

interface Edge {
  source: string;
  target: string;
  type: string;
  name: string;
  accessType?: string;
  directed: boolean;
}

/** The mark of a generic element in the text exports. */
const MAQUETTE = 'maquette';

function layerOf(type: string) {
  const info = FULL_ELEMENT_MAP.get(type) as { layer?: string } | undefined;
  return info && info.layer ? LAYERS[ info.layer ] : undefined;
}

function typeNameOf(type: string): string {
  if (type === 'AndJunction') {
    return 'Junction (And)';
  }

  if (type === 'OrJunction') {
    return 'Junction (Or)';
  }

  const info = FULL_ELEMENT_MAP.get(type) as { typeName?: string } | undefined;
  return (info && info.typeName) || type;
}

const isJunction = (type: string) => type === 'AndJunction' || type === 'OrJunction';

/** The view as a tree of exportable items, edges, and the counts. */
function readView(model: HydratedModel, vue: ModelView) {
  const ir = applyRules(model);
  const elements = new Map(ir.elements.map((element) => [ element.cle, element ]));
  const relationships = new Map(ir.relationships.map((relation) => [ relation.cle, relation ]));

  const counts = { exported: {} as Record<string, number>, skipped: {} as Record<string, number> };
  const warnings: ExportWarning[] = [];
  const count = (bag: Record<string, number>, key: string) => {
    bag[ key ] = (bag[ key ] || 0) + 1;
  };

  const used = new Set<string>();
  const aliasOf = new Map<string, string>();
  const objectOf = new Map<string, string>();

  const alias = (prefix: string, id: string) => {
    const base = `${ prefix }_${ id.replace(/[^A-Za-z0-9_]/g, '_') }`;
    let candidate = base;

    for (let index = 2; used.has(candidate); index++) {
      candidate = `${ base }_${ index }`;
    }

    used.add(candidate);
    return candidate;
  };

  const visit = (nodes: ViewNode[] | undefined): Item[] => {
    const items: Item[] = [];

    for (const node of nodes || []) {
      if (node.note !== undefined) {
        count(counts.skipped, 'note');
        items.push(...visit(node.enfants));
        continue;
      }

      if (node.cadre !== undefined) {
        const frame: FrameItem = {
          kind: 'frame', alias: alias('f', node.id), name: node.cadre || '', children: []
        };
        aliasOf.set(node.id, frame.alias);
        count(counts.exported, 'cadre');
        frame.children = visit(node.enfants);
        items.push(frame);
        continue;
      }

      if (node.generique) {
        const item: ElementItem = {
          kind: 'element',
          alias: alias('e', node.id),
          name: node.generique.nom || '',
          type: node.generique.archimate,
          children: [],
          maquette: true
        };

        aliasOf.set(node.id, item.alias);
        count(counts.exported, 'element');

        if (item.type === 'Grouping') {
          item.children = visit(node.enfants);
          items.push(item);
        } else {
          items.push(item, ...visit(node.enfants));
        }

        continue;
      }

      const element = node.element ? elements.get(node.element) : undefined;

      if (!element) {
        count(counts.skipped, 'element');
        warnings.push({
          code: 'EXPORT_NODE_UNRESOLVED',
          message: `nœud ${ node.id } : objet ${ node.element || '?' } introuvable, non exporté`,
          itemId: node.id
        });
        items.push(...visit(node.enfants));
        continue;
      }

      const item: ElementItem = {
        kind: 'element',
        alias: alias(isJunction(element.archimateType) ? 'j' : 'e', node.id),
        name: displayedName(model, element.cle, element.name || '').texte,
        type: element.archimateType,
        children: []
      };

      aliasOf.set(node.id, item.alias);
      objectOf.set(node.id, element.cle);
      count(counts.exported, 'element');

      // a grouping contains its children; any other element is drawn
      // next to its nested elements (nesting carries no relationship)
      if (element.archimateType === 'Grouping') {
        item.children = visit(node.enfants);
        items.push(item);
      } else {
        items.push(item, ...visit(node.enfants));
      }
    }

    return items;
  };

  const items = visit(vue.noeuds);
  const edges: Edge[] = [];

  for (const connexion of vue.connexions || []) {
    let source = aliasOf.get(connexion.de);
    let target = aliasOf.get(connexion.vers);

    if (connexion.generique) {
      if (!source || !target) {
        count(counts.skipped, 'relation');
        warnings.push({
          code: 'EXPORT_RELATION_UNRESOLVED',
          message: `connexion ${ connexion.id } : extrémité introuvable, non exportée`,
          itemId: connexion.id
        });
        continue;
      }

      edges.push({
        source,
        target,
        type: connexion.generique.archimate,
        name: connexion.generique.nom || '',
        directed: connexion.generique.archimate !== 'Association'
      });

      count(counts.exported, 'relation');
      continue;
    }

    const relation = connexion.relationship !== undefined
      ? relationships.get(connexion.relationship)
      : undefined;

    if (!relation || !source || !target) {
      count(counts.skipped, 'relation');
      warnings.push({
        code: 'EXPORT_RELATION_UNRESOLVED',
        message: `connexion ${ connexion.id } : relation ou extrémité introuvable, non exportée`,
        itemId: connexion.id
      });
      continue;
    }

    // the relationship's own direction wins over the drawing's
    if (objectOf.get(connexion.de) === relation.target &&
        objectOf.get(connexion.vers) === relation.source &&
        relation.source !== relation.target) {
      [ source, target ] = [ target, source ];
    }

    edges.push({
      source,
      target,
      type: relation.archimateType,
      name: displayedName(model, relation.cle, relation.name || '').texte,
      accessType: relation.attributes.accessType,
      directed: relation.archimateType !== 'Association' ||
        String(relation.attributes.isDirected) === 'true'
    });

    count(counts.exported, 'relation');
  }

  if (counts.skipped.note) {
    warnings.push({
      code: 'EXPORT_NOTE_SKIPPED',
      message: `${ counts.skipped.note } note(s) non exportée(s)`
    });
  }

  return { items, edges, counts, warnings };
}

// --------------------------------------------------------------- Mermaid

/** Text safe inside a quoted Mermaid label. */
function mermaidText(text: string): string {
  return text
    .replace(/#/g, '#35;')
    .replace(/"/g, '#quot;')
    .replace(/</g, '#lt;')
    .replace(/>/g, '#gt;')
    .replace(/\r?\n/g, '<br/>');
}

/** Mermaid 11 shape (`@{ shape }`, since 11.3) of an ArchiMate type. */
function shape11(type: string): string {
  if (type === 'AndJunction') {
    return 'f-circ';
  }

  if (type === 'OrJunction') {
    return 'circle';
  }

  if (/Event$/.test(type)) {
    return 'flag';
  }

  if (/Service$/.test(type)) {
    return 'stadium';
  }

  if (/(Process|Function|Interaction)$/.test(type) || type === 'ValueStream' ||
      type === 'Capability' || type === 'CourseOfAction') {
    return 'rounded';
  }

  if (/(Object|Contract|Representation|Artifact|Deliverable)$/.test(type)) {
    return 'doc';
  }

  return 'rect';
}

/** Mermaid 10 node (classic shapes only). */
function node10(alias: string, label: string, type: string): string {
  const text = `"${ label }"`;

  switch (shape11(type)) {
  case 'f-circ':
  case 'circle':
    return `${ alias }(("${ label || ' ' }"))`;
  case 'flag':
    return `${ alias }>${ text }]`;
  case 'stadium':
    return `${ alias }([${ text }])`;
  case 'rounded':
    return `${ alias }(${ text })`;
  default:
    return `${ alias }[${ text }]`;
  }
}

function mermaidLabel(item: ElementItem): string {
  if (isJunction(item.type)) {
    return ' ';
  }

  const type = item.maquette
    ? `${ typeNameOf(item.type) } · ${ MAQUETTE }`
    : typeNameOf(item.type);

  return `${ mermaidText(item.name) }<br/><small>${ mermaidText(type) }</small>`;
}

function mermaidEdge(edge: Edge): string {
  const label = `|"${ mermaidText(edge.type) }"|`;

  if (DOTTED.has(edge.type)) {
    return `${ edge.source } ${ edge.directed ? '-.->' : '-.-' }${ label } ${ edge.target }`;
  }

  return `${ edge.source } -->${ label } ${ edge.target }`;
}

export function exportMermaid(model: HydratedModel, vue: ModelView, version: string): TextExport {
  const { items, edges, counts, warnings } = readView(model, vue);
  const lines: string[] = [
    `%% ${ (model.nom || model.id).replace(/\s+/g, ' ') } — ${ (vue.nom || vue.id).replace(/\s+/g, ' ') } (urban-archimate)`,
    'flowchart LR'
  ];
  const classes = new Map<string, string[]>();
  const maquettes: string[] = [];

  // a frame, or a grouping with children, becomes a subgraph whose id
  // is the item alias: relationships to a grouping still have an end
  const write = (list: Item[], indent: string) => {
    for (const item of list) {
      if (item.kind === 'frame' || item.children.length) {
        lines.push(`${ indent }subgraph ${ item.alias } ["${ mermaidText(item.name) }"]`);
        write(item.children, `${ indent }  `);
        lines.push(`${ indent }end`);
      } else {
        writeNode(item, indent);
      }
    }
  };

  const writeNode = (item: ElementItem, indent: string) => {
    const label = mermaidLabel(item);

    lines.push(version === '10'
      ? `${ indent }${ node10(item.alias, label, item.type) }`
      : `${ indent }${ item.alias }@{ shape: ${ shape11(item.type) }, label: "${ label }" }`);

    const key = isJunction(item.type) ? 'jonction' : (layerOf(item.type)?.key || 'autre');
    classes.set(key, [ ...(classes.get(key) || []), item.alias ]);

    if (item.maquette) {
      maquettes.push(item.alias);
    }
  };

  write(items, '  ');

  for (const edge of edges) {
    lines.push(`  ${ mermaidEdge(edge) }`);
  }

  for (const key of Object.keys(LAYER_STYLES)) {
    if (classes.has(key)) {
      lines.push(`  classDef ${ key } ${ LAYER_STYLES[ key ] }`);
      lines.push(`  class ${ classes.get(key)!.join(',') } ${ key }`);
    }
  }

  // generic elements: dashed outline, on top of their layer color
  if (maquettes.length) {
    lines.push(`  classDef ${ MAQUETTE } stroke-dasharray:5 4`);
    lines.push(`  class ${ maquettes.join(',') } ${ MAQUETTE }`);
  }

  return { content: `${ lines.join('\n') }\n`, counts, warnings };
}

// -------------------------------------------------------------- PlantUML

/** Text safe inside a quoted PlantUML macro argument. */
function plantumlText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\'')
    .replace(/\r?\n/g, '\\n');
}

/**
 * Macro of the standard library for an ArchiMate type: layer + name
 * without the layer prefix (TechnologyService → Technology_Service,
 * Node → Technology_Node). Null when the library has none.
 */
function elementMacro(type: string): string | null {
  if (type === 'AndJunction') {
    return 'Junction_And';
  }

  if (type === 'OrJunction') {
    return 'Junction_Or';
  }

  if (type === 'Grouping') {
    return 'Grouping';
  }

  const layer = layerOf(type);

  if (!layer) {
    return null;
  }

  const name = type.startsWith(layer.prefix) && type !== layer.prefix
    ? type.slice(layer.prefix.length)
    : type;

  return `${ layer.prefix }_${ name }`;
}

function relationMacro(edge: Edge): string | null {
  if (!RELATIONSHIP_MACROS.has(edge.type)) {
    return null;
  }

  if (edge.type === 'Access') {
    const suffix = { Read: '_r', Write: '_w', ReadWrite: '_rw' }[ edge.accessType || '' ];
    return `Rel_Access${ suffix || '' }`;
  }

  return `Rel_${ edge.type }`;
}

export function exportPlantUml(model: HydratedModel, vue: ModelView): TextExport {
  const { items, edges, counts, warnings } = readView(model, vue);
  const lines: string[] = [
    '@startuml',
    '!include <archimate/Archimate>',
    `' ${ (model.nom || model.id).replace(/\s+/g, ' ') } — ${ (vue.nom || vue.id).replace(/\s+/g, ' ') } (urban-archimate)`
  ];

  const write = (list: Item[], indent: string) => {
    for (const item of list) {
      if (item.kind === 'frame') {
        lines.push(`${ indent }Grouping(${ item.alias }, "${ plantumlText(item.name) }") {`);
        write(item.children, `${ indent }  `);
        lines.push(`${ indent }}`);
        continue;
      }

      let macro = elementMacro(item.type);

      if (!macro) {
        macro = 'Grouping';
        counts.exported.element -= 1;
        counts.exported.generic = (counts.exported.generic || 0) + 1;
        warnings.push({
          code: 'EXPORT_GENERIC_ELEMENT',
          message: `type ${ item.type } sans macro PlantUML : exporté comme regroupement générique`,
          itemId: item.alias
        });
      }

      const label = isJunction(item.type)
        ? ' '
        : plantumlText(item.maquette ? `${ item.name }\n«${ MAQUETTE }»` : item.name);

      if (item.children.length) {
        lines.push(`${ indent }${ macro }(${ item.alias }, "${ label }") {`);
        write(item.children, `${ indent }  `);
        lines.push(`${ indent }}`);
      } else {
        lines.push(`${ indent }${ macro }(${ item.alias }, "${ label }")`);
      }
    }
  };

  write(items, '');

  for (const edge of edges) {
    const macro = relationMacro(edge);

    if (!macro) {
      counts.exported.relation -= 1;
      counts.skipped.relation = (counts.skipped.relation || 0) + 1;
      warnings.push({
        code: 'EXPORT_RELATION_UNRESOLVED',
        message: `relation ${ edge.type } sans macro PlantUML, non exportée`
      });
      continue;
    }

    lines.push(`${ macro }(${ edge.source }, ${ edge.target }, "${ plantumlText(edge.name) }")`);
  }

  lines.push('@enduml');

  for (const bag of [ counts.exported, counts.skipped ]) {
    for (const key of Object.keys(bag)) {
      if (!bag[ key ]) {
        delete bag[ key ];
      }
    }
  }

  return { content: `${ lines.join('\n') }\n`, counts, warnings };
}
