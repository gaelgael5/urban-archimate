/**
 * Public contract of the urban-archimate component.
 *
 * The component receives a HYDRATED model: the model document in which
 * every reference (rules, graphics, type schemas, object documents)
 * carries its content under `data`. The host reads and writes the
 * files and stays the only source of objects, types, translation rules
 * and relationship rules. The component never touches the disk.
 *
 * The YAML structures and their French key names are shared with
 * Ossie-studio (ticket "Format du modèle, du fichier de règles et du
 * fichier graphique"). The API names (methods, events, delegates) are
 * shared with urban-bpmn.
 */

// ---------------------------------------------------------------------------
// Keys and references
// ---------------------------------------------------------------------------

/**
 * Functional key of an object or relation: uppercase letters, digits
 * and dashes, unique in the host space (e.g. `APP-BOUTIQUE`).
 */
export type ObjectKey = string;

/** Pattern every {@link ObjectKey} must match. */
export const OBJECT_KEY_PATTERN = /^[A-Z0-9][A-Z0-9-]*$/;

/**
 * A reference hydrated by the host: the path of the file in the host
 * space, plus its parsed content under `data`.
 */
export interface HydratedRef<T> {

  /** Path of the file in the host space (identification only). */
  chemin: string;

  /** Parsed content of the file. */
  data: T;
}

// ---------------------------------------------------------------------------
// Objects and types (host space)
// ---------------------------------------------------------------------------

/**
 * An object of the host space (one document = one object). Relations
 * are objects too, with `source` and `cible` in addition.
 */
export interface CartographyObject {

  /** Functional key, unique in the host space. */
  cle: ObjectKey;

  /** Slug of a host space type (its schema gives the ArchiMate type). */
  type: string;

  /** Display name. */
  nom?: string;

  /** Markdown documentation. */
  documentation?: string;

  /** Source key (relations only). */
  source?: ObjectKey;

  /** Target key (relations only). A relation may target a relation. */
  cible?: ObjectKey;

  /** Added properties, validated by the schema of the type. */
  proprietes?: Record<string, unknown>;
}

/**
 * Schema of a host space type: a JSON Schema (2020-12) document with
 * the ArchiMate type it is based on under `x-archimate`.
 */
export interface TypeSchema {

  /** Display name of the type. */
  title?: string;

  /** ArchiMate type the host type is based on (e.g. `BusinessProcess`). */
  'x-archimate': string;

  /** Added properties only (JSON Schema property definitions). */
  properties?: Record<string, unknown>;

  /** Required property names. */
  required?: string[];

  /**
   * Labels drawn on the connections of this relation type, replacing
   * the default label (the relation name). An entry whose resolved
   * value is empty is not drawn.
   */
  'x-etiquettes'?: TypeLabel[];

  [key: string]: unknown;
}

/** One configured label of a relation type (`x-etiquettes`). */
export interface TypeLabel {

  /** Path into the object (`$.nom`, `$.proprietes.acces`) or a literal. */
  valeur: string;

  /**
   * CSS color of the text (host data: `#0b6e6a`, `teal`,
   * `var(--ua-accent)`); default: the notation text color.
   */
  couleur?: string;

  /**
   * CSS color of the label background (host data, same convention as
   * `couleur`). The component draws a rectangle fitted to the text
   * with a small fixed inset; the rectangle is part of the label
   * (clicking or dragging it is clicking or dragging the label).
   * Absent or empty: no background.
   */
  fond?: string;

  /**
   * Space in pixels (integer ≥ 0) added above the label in the
   * default stack. The first label sits above the line, so its
   * `marge_haute` has no effect. An unreadable value counts as 0.
   */
  marge_haute?: number;

  /**
   * Space in pixels (integer ≥ 0) added below the label in the
   * default stack. On the first label (above the line) it pushes the
   * label further up, away from the line. An unreadable value counts
   * as 0.
   */
  marge_basse?: number;

  /**
   * Default width of the label in pixels (replaces the automatic
   * 90 px wrap width). Clamped to 40..600; an unreadable value
   * counts as absent. A width set with the mouse on one label wins
   * over it.
   */
  largeur?: number;
}

// ---------------------------------------------------------------------------
// Rules file
// ---------------------------------------------------------------------------

/**
 * A value path into the object (e.g. `$.nom`, `$.proprietes.acces`).
 */
export type ValuePath = string;

/** An ArchiMate property mapping inside a rule block. */
export interface RuleProperty {
  propertyDefinitionRef: string;
  value: ValuePath;
}

/**
 * One translation block: how an object of `type` becomes an ArchiMate
 * element or relationship. Besides `name` / `documentation` /
 * `properties`, a block may set ArchiMate attributes (`accessType`,
 * `isDirected`, `modifier`, ...) whose values are value paths or
 * literals already in ArchiMate form.
 */
export interface RuleBlock {

  /** Host space type slug, or an ArchiMate type as fallback match. */
  type?: string;

  name?: ValuePath;
  documentation?: ValuePath;
  properties?: RuleProperty[];

  [archimateAttribute: string]: unknown;
}

/** The rules file: how host objects become ArchiMate concepts. */
export interface RulesFile {

  /** Language of the produced model (`xml:lang`). */
  lang?: string;

  /** Fallback block, provided by the host like the others. */
  defaut?: RuleBlock;

  elements?: RuleBlock[];
  relationships?: RuleBlock[];
}

// ---------------------------------------------------------------------------
// Model document
// ---------------------------------------------------------------------------

/**
 * A generic element or link (mock-up): drawn with a type, attached to
 * no object of the host. It only exists in the view, like a note.
 */
export interface Generic {

  /** Host type slug (the `type` an object of this type would have). */
  type: string;

  /** ArchiMate type it is drawn as (BusinessProcess, Triggering...). */
  archimate: string;

  /** Name shown in the drawing (an element: its box; a link: its label). */
  nom?: string;

  /**
   * Legend items marking a generic element (ids of `legende.items` of
   * the model), in the order of the items. Elements only.
   */
  legende?: string[];
}

/**
 * A node of a view: places an object, a note, a group frame or a
 * generic element.
 */
export interface ViewNode {

  /** Node id, distinct from the object key (an object may appear twice). */
  id: string;

  /** Key of the object placed by this node. */
  element?: ObjectKey;

  /** Text of a note (view-only element). */
  note?: string;

  /** Label of a group frame (view-only element). */
  cadre?: string;

  /** Generic element: a typed box attached to no object (view-only). */
  generique?: Generic;

  /** Nested nodes. */
  enfants?: ViewNode[];
}

/**
 * A connection of a view: places a relation between two nodes, or a
 * link drawn only (`generique`, no relation behind it). Exactly one of
 * `relationship` and `generique`.
 */
export interface ViewConnection {

  /** Connection id. */
  id: string;

  /** Key of the relation placed by this connection. */
  relationship?: ObjectKey;

  /** Link drawn only: a relation type, no relation object (view-only). */
  generique?: Generic;

  /** Source node id. */
  de: string;

  /** Target node id. */
  vers: string;
}

/** A view of the model. */
export interface ModelView {
  id: string;
  nom?: string;

  /** Optional ArchiMate viewpoint. */
  point_de_vue?: string;

  noeuds?: ViewNode[];
  connexions?: ViewConnection[];
}

/**
 * The model document as stored by the host (no `data` anywhere):
 * what {@link SaveResult.modele} returns.
 */
export interface Model {
  id: string;
  nom?: string;
  description?: string;

  /** Path of the rules file. */
  regles: string;

  /** Path of the graphics file. */
  graphique: string;

  /** Paths of the loaded object documents. */
  documents?: string[];

  /** Keys of the retained elements. */
  elements?: ObjectKey[];

  /** Keys of the retained relationships. */
  relationships?: ObjectKey[];

  vues?: ModelView[];

  /**
   * Cultures of the model: BCP 47 codes (`en-GB`, `de`, `pt-BR`), in
   * the order chosen by the host. Absent: the model is not translated.
   */
  cultures?: CultureCode[];

  /**
   * Culture the drawing shows: one of `cultures`. Absent: the original
   * labels (the names given by the rules).
   */
  culture_affichee?: CultureCode;

  /** Labels by culture, then by object key (element or relation). */
  libelles?: CultureLabels;

  /** Legend of the model: its items and the elements they mark. */
  legende?: ModelLegend;
}

/** One item of the legend of a model. */
export interface LegendItem {

  /** Stable id, chosen by the host. */
  id: string;

  /** Text shown in the legend (never translated). */
  libelle: string;

  /** Color of the item: '#rrggbb'. */
  couleur: string;
}

/** The legend of a model, as saved (`modele.legende`). */
export interface ModelLegend {

  /** The items, in their order. */
  items: LegendItem[];

  /**
   * The marked elements: by key, the ids of their items, in the order
   * of `items`. A generic element carries its own (`generique.legende`).
   */
  elements?: Record<ObjectKey, string[]>;
}

/** A BCP 47 culture code, as written in `cultures`. */
export type CultureCode = string;

/**
 * Labels by culture, then by object key: the text drawn for that
 * object when the culture is displayed. A label holds for the model,
 * whatever the number of placements of the object.
 */
export type CultureLabels = Record<CultureCode, Record<ObjectKey, string>>;

/**
 * The hydrated model the host passes to the component: same document,
 * with every reference carrying its content, plus the schemas of the
 * object types present.
 */
export interface HydratedModel {
  id: string;
  nom?: string;
  description?: string;

  regles: HydratedRef<RulesFile>;
  graphique: HydratedRef<GraphicsFile>;

  /** Schemas of the object types present in the documents. */
  types?: HydratedRef<TypeSchema>[];

  /** One document = one object. */
  documents?: HydratedRef<CartographyObject>[];

  elements?: ObjectKey[];
  relationships?: ObjectKey[];

  vues?: ModelView[];

  /** See {@link Model.cultures}. */
  cultures?: CultureCode[];

  /** See {@link Model.culture_affichee}. */
  culture_affichee?: CultureCode;

  /** See {@link Model.libelles}. */
  libelles?: CultureLabels;

  /** See {@link Model.legende}. */
  legende?: ModelLegend;
}

// ---------------------------------------------------------------------------
// Graphics file (drawing only — never any model data)
// ---------------------------------------------------------------------------

/** Absolute or relative geometry of a node. */
export interface NodeGeometry {

  /** Absolute coordinates. */
  x?: number;
  y?: number;

  /** Id of the node this geometry is relative to. */
  relatif?: string;

  /** Offsets when `relatif` is set. */
  dx?: number;
  dy?: number;

  /** Width. */
  l?: number;

  /** Height. */
  h?: number;

  /**
   * Background color of a note: an id of the palette (`getNoteColors`).
   * Absent: the default background. Notes only.
   */
  couleur?: string;
}

/** Anchor side of a connection end. */
export type Anchor = 'gauche' | 'droite' | 'haut' | 'bas';

/**
 * Position of one connection label: a point along the line
 * (`position`, 0..1, default 0.5) plus an offset from it.
 */
export interface LabelGeometry {
  position?: number;
  dx?: number;
  dy?: number;

  /** Width set with the mouse (pixels); absent: the default width. */
  largeur?: number;
}

/** Geometry of a connection. */
export interface ConnectionGeometry {
  /** Side of the source block touched by the line. */
  ancre_source?: Anchor;

  /** Side of the target block touched by the line. */
  ancre_cible?: Anchor;

  /**
   * Place of the source end along its side `ancre_source`, from 0 to 1
   * (left to right on `haut` and `bas`, top to bottom on `gauche` and
   * `droite`). Written for an end placed by hand only; absent, the end
   * follows the line toward the center of the block.
   */
  place_source?: number;

  /** Place of the target end along its side `ancre_cible` (same rules). */
  place_cible?: number;

  /** Intermediate waypoints. */
  points?: { x: number, y: number }[];

  /** Position of the first connection label. */
  libelle?: LabelGeometry;

  /** Positions of the other labels, by label rank ("1", "2", ...). */
  libelles?: Record<string, LabelGeometry>;
}

/** Place of the legend box of a view (`vues.<vue>.legende`). */
export interface LegendPlace {
  x: number;
  y: number;

  /** Hidden: the place is kept for when the box is shown again. */
  masquee?: true;
}

/** Graphics of one view. */
export interface ViewGraphics {
  noeuds?: Record<string, NodeGeometry>;
  connexions?: Record<string, ConnectionGeometry>;

  /**
   * The legend box of the view, at this place (top-left corner). With
   * `masquee: true`, it is hidden and keeps its place for when it is
   * shown again. Absent: the view never showed the legend box.
   */
  legende?: LegendPlace;
}

/** The graphics file: one entry per view of the model. */
export interface GraphicsFile {
  vues?: Record<string, ViewGraphics>;
}

// ---------------------------------------------------------------------------
// Delegates (functions provided by the host)
// ---------------------------------------------------------------------------

/** One tool of the toolbox. */
export interface Tool {

  /**
   * Key passed back to the drop delegate (for a generic tool, an
   * identifier of the host's own: no delegate is called).
   */
  cle: string;

  libelle: string;

  /** Icon provided by the host: an URL or inline SVG markup. */
  icone?: string;

  /**
   * A generic tool: dropping it calls no delegate and places a generic
   * element of this type, named `libelle`, attached to no object.
   */
  generique?: { type: string, archimate: string };
}

/** A group of tools. */
export interface ToolGroup {
  id: string;
  libelle?: string;
  outils: Tool[];
}

/** Context passed to the toolbox delegate. */
export interface ToolboxContext {

  /** Viewpoint of the current view, if any. */
  pointDeVue?: string;

  /** Id of the current view. */
  vueId?: string;

  /** Keys of the retained elements of the model (live state). */
  elements?: ObjectKey[];

  /** Keys of the elements placed in the current view (live state). */
  elementsVue?: ObjectKey[];
}

/** What the host returns when a tool is dropped. */
export interface DropResult {

  /** The object (path + data). */
  objet: HydratedRef<CartographyObject>;

  /** Schema of its type, if not already known to the component. */
  schemaType?: HydratedRef<TypeSchema>;

  /** Rule block for this type, if not already known to the component. */
  regles?: RuleBlock;
}

/** One end of a link drawn with a generic element. */
export interface LinkEnd {

  /** Host type slug of the end. */
  type: string;

  /** ArchiMate type of the end. */
  archimate: string;

  /** Key of the object, when the end is an object (not generic). */
  cle?: ObjectKey;
}

/** One relation type allowed between two objects. */
export interface AllowedRelationType {

  /** Host space relation type slug. */
  type: string;

  /** ArchiMate relationship type it is based on. */
  archimate: string;

  /** Display name. */
  libelle?: string;

  /** Schema of the relation type (drives the property grid). */
  schema?: TypeSchema;
}

/**
 * The delegates the host provides. The component never invents what a
 * delegate should have answered: a missing delegate disables the
 * corresponding interaction.
 */
export interface Delegates {

  /** Content of the toolbox for the current view. */
  toolbox?: (context: ToolboxContext) => Promise<ToolGroup[]> | ToolGroup[];

  /** Called once, with the tool key, when a tool is dropped. */
  drop?: (cle: string) => Promise<DropResult> | DropResult;

  /**
   * Called once, with the two object keys, before two nodes are
   * connected; returns the allowed relation types.
   */
  allowedRelations?: (
    cleSource: ObjectKey,
    cleCible: ObjectKey
  ) => Promise<AllowedRelationType[]> | AllowedRelationType[];

  /**
   * Hands the whole connect gesture to the host: called with the two
   * object keys, it returns the relations to place (existing or new,
   * full data), or a link drawn only (`generique`) — the component
   * opens no internal panel. `null`, or an empty list, cancels the
   * gesture. When this delegate is provided, `allowedRelations` is not
   * consulted for the gesture.
   */
  connect?: (
    cleSource: ObjectKey,
    cleCible: ObjectKey
  ) => Promise<ConnectResult | null> | ConnectResult | null;

  /**
   * Hands the result of `search(texte)` to the host: called once per
   * search, with the text and every object placed in the views (see
   * {@link SearchCandidate}), it returns the keys to keep, in the
   * order to show them. Keys of no placed object are ignored, a
   * repeated key counts once. Without this delegate, the component
   * searches the labels on its own.
   */
  search?: (
    texte: string,
    candidats: SearchCandidate[]
  ) => Promise<ObjectKey[]> | ObjectKey[];

  /**
   * Lets the host decide what a paste places: called once per paste,
   * with the keys of the copied objects to place in the displayed view
   * (elements and relations it does not place yet; notes and frames
   * never reach the host) and the target view, as the toolbox gets it.
   * It returns the accepted objects with their CURRENT data, and the
   * refused ones with a reason. A key neither accepted nor refused is
   * left aside. Without this delegate, a paste places only the objects
   * already loaded in the model, with no viewpoint check.
   */
  paste?: (
    keys: ObjectKey[],
    context: ToolboxContext
  ) => Promise<PasteResult> | PasteResult;

  /**
   * Relation types allowed for a link drawn only, when at least one end
   * is a generic element (no key to give `allowedRelations` or
   * `connect`): called once per gesture with the type of each end, and
   * its key when the end is an object. Without this delegate, a generic
   * element cannot be linked.
   */
  allowedGenericRelations?: (
    source: LinkEnd,
    cible: LinkEnd
  ) => Promise<AllowedRelationType[]> | AllowedRelationType[];

  /**
   * « Rattacher à un objet » on a generic element: the host chooses the
   * object (its own dialog), and returns it like a drop. The object
   * takes the place of the generic element, same place, same size; its
   * links and nested elements stay. `null` cancels.
   */
  attach?: (
    generique: Generic,
    context: ToolboxContext
  ) => Promise<DropResult | null> | DropResult | null;

  /**
   * « + » of the view tabs: the host asks for the new view in its own
   * dialog (a name, and a viewpoint chosen in ITS list of viewpoints)
   * and returns it, or `null` to cancel. Without this delegate, the tab
   * bar shows its own form (free text name and viewpoint).
   */
  addView?: (
    context: AddViewContext
  ) => Promise<NewView | null> | NewView | null;
}

/** What the `addView` delegate receives: the views of the model. */
export interface AddViewContext {
  vues: { id: string; nom?: string; point_de_vue?: string }[];
}

/** The view the `addView` delegate asks to add. */
export interface NewView {
  /** Name of the view (required, not blank). */
  nom: string;
  /** Viewpoint of the view (optional). */
  pointDeVue?: string;
}

/** What the host returns when a paste is delegated to it. */
export interface PasteResult {

  /**
   * Accepted objects, existing in the host space (with their
   * `chemin`), with their current data: the component draws this data,
   * not the one of the moment of the copy. Keys that were not asked
   * are ignored.
   */
  objects: HydratedRef<CartographyObject>[];

  /** Schemas of types the component does not know yet. */
  schemas?: HydratedRef<TypeSchema>[];

  /** Rule blocks of types the component does not know yet. */
  rules?: {
    elements?: RuleBlock[];
    relationships?: RuleBlock[];
  };

  /** Refused objects, each with the reason shown to the user. */
  refused?: PasteRefusal[];
}

/** An object the host refuses to place in the target view. */
export interface PasteRefusal {

  key: ObjectKey;

  /** Why, e.g. « type interdit par le point de vue de la vue ». */
  reason: string;
}

/** One object a paste did not place, named, with the reason. */
export interface PasteIssue {

  key: ObjectKey;

  /** Name of the object as it was drawn at copy time, or its key. */
  label: string;

  reason: string;
}

/**
 * What a paste did: returned by `paste()` and carried by the `paste`
 * event. The component also shows it in a message.
 */
export interface PasteReport {

  /** Id of the view pasted into. */
  vueId: string;

  /** Keys of the elements and relations placed, in placing order. */
  placed: ObjectKey[];

  /** How many notes and group frames were pasted (new ones). */
  notes: number;
  frames: number;

  /** How many generic elements and links drawn only were pasted (new ones). */
  generics: number;

  /**
   * Copied objects the view already placed: not placed a second time;
   * the pasted relations connect to the node already there.
   */
  alreadyInView: ObjectKey[];

  /** Objects the host refused (`paste` delegate). */
  refused: PasteIssue[];

  /**
   * Objects left aside by the component: a relation whose end is not
   * in the view after the paste, an object missing from the loaded
   * model (no delegate), an object the host did not return.
   */
  skipped: PasteIssue[];
}

/** Emitted when a copy keeps the selection for a paste. */
export interface CopyEvent {

  /** How many objects were copied (notes and frames included). */
  count: number;
}

/**
 * What the host returns when a connect gesture is delegated to it:
 * EITHER relations (`relations`, not empty) OR a link drawn only
 * (`generique`). Both: nothing is placed and a warning goes to the
 * console; an empty `relations` without `generique` cancels.
 */
export interface ConnectResult {

  /**
   * Relations to place between the two nodes, existing (with their
   * `chemin`) or new (no `chemin`: they come out in
   * `SaveResult.nouvellesRelations`). Placed in the direction their
   * own `source` / `cible` give, whatever the gesture was.
   */
  relations?: HydratedRef<CartographyObject>[];

  /**
   * A link drawn only (mock-up), in place of relations: the type of
   * the host, the ArchiMate relationship type, and an optional label
   * (`nom`). Drawn from the source to the target of the gesture, like
   * the links of the generic elements; saved in the view
   * (`connexions[].generique`), never in `nouvellesRelations`. Its
   * ArchiMate type must be allowed from the source to the target,
   * otherwise nothing is placed and the component shows its error.
   * Refused for « Associer à une relation » (warning, nothing placed).
   */
  generique?: Generic;

  /** Schemas of relation types the component does not know yet. */
  schemasType?: HydratedRef<TypeSchema>[];

  /** Rule blocks of relation types the component does not know yet. */
  regles?: RuleBlock[];
}

// ---------------------------------------------------------------------------
// Align and distribute
// ---------------------------------------------------------------------------

/**
 * How `align` lines up the selected blocks: on the left, right, top
 * or bottom edge of the selection, or centered on its middle
 * (`center` horizontally, `middle` vertically).
 */
export type AlignType = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom';

/** Along which axis `distribute` spreads the selected blocks evenly. */
export type DistributeOrientation = 'horizontal' | 'vertical';

// ---------------------------------------------------------------------------
// Load and save
// ---------------------------------------------------------------------------

/** Options of `loadModel`. */
export interface LoadOptions {

  /**
   * Id of the view to open (e.g. the view being edited, when the host
   * reloads the model after a save). Absent: the first view. Unknown:
   * the first view, and a `vue-a-ouvrir-inconnue` warning.
   */
  vue?: string;
}

/** What the save method returns; the host writes the files. */
export interface SaveResult {

  /** The model without any `data`, ready to write. */
  modele: Model;

  /** The graphics file content. */
  graphique: GraphicsFile;

  /**
   * Relations drawn on the diagram that do not exist in the host space
   * yet (full object data); the host creates the files. They stay out
   * of `modele.documents` until the host hydrates them back.
   */
  nouvellesRelations: CartographyObject[];
}

// ---------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------

/**
 * Emitted whenever the cultures or the displayed culture change, at
 * load included (`culture-change`).
 */
export interface CultureChangeEvent {

  /** The cultures of the model, in their order. */
  cultures: CultureCode[];

  /** The displayed culture, or null: the original labels. */
  culture_affichee: CultureCode | null;
}

/** Emitted on every modification (for the host "modified" indicator). */
export interface ChangedEvent {

  /** What changed: 'model' | 'graphics' | 'views'. */
  scope: string;
}

/** One selected element, as the selection event reports it. */
export interface SelectionElement {

  /** Key of the selected object (absent for a note or a frame). */
  cle?: ObjectKey;

  /** Node or connection id in the view. */
  viewElementId?: string;

  /** 'node' | 'connection' | 'note' | 'cadre'. */
  kind: string;

  /**
   * True for a generic element (kind 'node') or a link drawn only (kind
   * 'connection'): attached to no object, so no `cle`.
   */
  generique?: boolean;

  /**
   * Background color of a note (kind 'note' only): an id of the palette,
   * or null for the default background. A value the palette does not
   * know is given as it is in the graphics file.
   */
  couleur?: string | null;
}

/** Emitted whenever the selection changes. */
export interface SelectionEvent {

  /** Key of the FIRST selected object, if the selection maps to one. */
  cle?: ObjectKey;

  /** Node or connection id of the FIRST selected element. */
  viewElementId?: string;

  /** Kind of the FIRST selected element, null when cleared. */
  kind?: string | null;

  /** True when the FIRST selected element is generic (see SelectionElement). */
  generique?: boolean;

  /** Background color of the FIRST selected element, a note (see SelectionElement). */
  couleur?: string | null;

  /** Every selected element, in diagram selection order. */
  elements: SelectionElement[];

  /** How many elements are selected (elements.length). */
  count: number;
}

/**
 * One result of `search(texte)`: an object placed in the views of the
 * model, as `select(cle)` takes it.
 */
export interface ObjectMatch {

  /** Functional key of the object. */
  cle: ObjectKey;

  /**
   * Label of the object: its name as the diagram draws it, or its key
   * when it has no name.
   */
  libelle: string;
}

/**
 * One object placed in the views, as the `search` delegate receives
 * it. The candidates come found ones first, in the order `search`
 * would return them without delegate, then the others in alphabetical
 * order of the label, then of the key: keeping the keys of the found
 * ones, in order, gives exactly the result without delegate.
 */
export interface SearchCandidate extends ObjectMatch {

  /**
   * Verdict of the component's own search: the label contains the
   * text (case, accents and repeated spaces ignored). Always true for
   * an empty text.
   */
  trouve: boolean;

  /**
   * Live data of the object, as a copy: as loaded, as updated by
   * `updateObject`, or a relationship drawn in this session (no file
   * yet). A relationship carries its `source` and `cible`.
   */
  objet: CartographyObject;
}

// ---------------------------------------------------------------------------
// Style of the relationships imposed by the host
// ---------------------------------------------------------------------------

/**
 * The line of a relationship type of the host (`setRelationStyles`):
 * each field replaces the notation's, a missing field keeps it. The
 * arrowheads take the color, never another shape.
 */
export interface RelationStyle {

  /** Pattern of the line. */
  motif?: 'plein' | 'tirets' | 'pointilles';

  /** CSS color of the line and its arrowheads, e.g. '#c0392b'. */
  couleur?: string;

  /** Width of the line, in px, from 1 to 6. */
  epaisseur?: number;
}

// ---------------------------------------------------------------------------
// Background color of the notes
// ---------------------------------------------------------------------------

/** A hue of the note palette (`getNoteColors`). */
export interface NoteColor {

  /** Stable id, saved in the graphics file: 'yellow', 'blue'... */
  id: string;

  /** Name of the hue, in French and in English. */
  libelle: { fr: string, en: string };

  /** The hue drawn: '#rrggbb'. */
  couleur: string;
}

// ---------------------------------------------------------------------------
// Legend of the model
// ---------------------------------------------------------------------------

/**
 * An element the legend marks: its key (in every view), or a generic
 * element of the displayed view by its node id (the `viewElementId` of
 * the selection event).
 */
export type LegendTarget = ObjectKey | { viewElementId: string };

/**
 * Emitted when the legend changes: its items, the marks of an element,
 * or whether the displayed view shows it (an undo too); also at load
 * and when another view is displayed.
 */
export interface LegendChangeEvent {

  /** The items of the legend, in their order. */
  items: LegendItem[];

  /** Whether the displayed view shows the legend box. */
  affichee: boolean;
}

/** Event names used by the component. */
export type EventName =
  'changed' | 'selection' | 'vue.changed' | 'import.done' | 'copy' | 'paste' |
  'culture-change' | 'legend-change';

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

/** A model refused at load carries the offending element's name. */
export interface ModelIssue {

  /** Machine-readable code, e.g. 'cle-retenue-sans-document'. */
  code: string;

  /** Human message naming the offending element. */
  message: string;

  /** Key, node id or path of the offending element. */
  element?: string;
}
