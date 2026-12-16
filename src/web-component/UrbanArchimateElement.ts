/**
 * `<urban-archimate>` : the component as a custom element, usable
 * without any framework and from React.
 *
 * - styles are isolated from the host page (shadow DOM);
 * - the theme follows the host through CSS variables (`--ua-*`), which
 *   pierce the shadow boundary: interface and notation palette (layer
 *   colors, strokes, labels — read when the editor is created);
 * - same contract as the `UrbanArchimateEditor` facade: `delegates`,
 *   `loadModel`, `save`, `exportExchange`, view management, copy and
 *   paste, the cultures of the model, the color of the notes, the
 *   legend of the model, and the `changed` / `selection` /
 *   `vue-changed` / `import-done` / `culture-change` / `legend-change` /
 *   `copy` / `paste` events (CustomEvent, payload in `detail`).
 */

import type {
  AlignType,
  CartographyObject,
  CultureCode,
  Delegates,
  DistributeOrientation,
  HydratedModel,
  LegendItem,
  LegendTarget,
  LoadOptions,
  NoteColor,
  ObjectKey,
  ObjectMatch,
  PasteReport,
  RelationStyle,
  SaveResult
} from '../contract/types.ts';

import {
  UrbanArchimateEditor,
  checkObjectsInError,
  type FitOptions
} from '../editor/UrbanArchimateEditor.ts';
import { checkRelationStyles, copyRelationStyles } from '../editor/relation-styles.ts';
import { noteColors } from '../model/note-colors.ts';
import { COMPONENT_STYLES } from './styles.ts';

import { loadHydratedModel, vueToOpen } from '../model/load.ts';
import { applyRules } from '../rules/engine.ts';

import type {
  ExportCapabilities,
  ExportRequest,
  ExportResult
} from '../export/types.ts';

export class UrbanArchimateElement extends HTMLElement {

  static get observedAttributes(): string[] {
    return [ 'read-only', 'no-properties', 'toolbox-accordeon', 'no-untranslated-mark' ];
  }

  private _editor: UrbanArchimateEditor | null = null;
  private _root: HTMLElement;
  private _delegates: Delegates = {};
  private _lastInput: string | HydratedModel | null = null;
  private _lastOptions: LoadOptions = {};

  // the objects in error live on the element: they survive a rebuild of
  // the editor (attribute change, attach) and serve the exports of an
  // element never attached
  private _objectsInError: ObjectKey[] = [];
  private _relationStyles: Record<string, RelationStyle> = {};

  constructor() {
    super();

    // the shadow DOM exists from the start: an element that was never
    // attached can still load a model and export it (export standard)
    const shadow = this.attachShadow({ mode: 'open' });

    const style = document.createElement('style');
    style.textContent = COMPONENT_STYLES;
    shadow.appendChild(style);

    this._root = document.createElement('div');
    this._root.className = 'ua-racine';
    shadow.appendChild(this._root);
  }

  connectedCallback(): void {
    if (this._editor) {
      return;
    }

    // first attachment, or back in the page after a removal: the
    // editor is (re)created and the last model loaded into it
    this._createEditor();

    if (this._lastInput) {
      this._editor!.load(this._lastInput, this._lastOptions).catch((error) =>
        this._dispatch('error', { message: String(error.message || error) }));
    }
  }

  disconnectedCallback(): void {
    this._editor?.destroy();
    this._editor = null;
  }

  attributeChangedCallback(name: string): void {
    if (name === 'no-untranslated-mark') {
      // a drawing choice only: redrawn in place, the model and the
      // live changes since the load stay (no rebuild, no event)
      this._editor?.setUntranslatedMark(!this.noUntranslatedMark);
      return;
    }

    if ((name === 'read-only' || name === 'no-properties' ||
        name === 'toolbox-accordeon') &&
        this.shadowRoot && this._editor) {
      // the mode changes the editing surface: rebuild the editor
      this._createEditor();

      if (this._lastInput) {
        this.loadModel(this._lastInput, this._lastOptions).catch((error) =>
          this._dispatch('error', { message: String(error.message || error) }));
      }
    }
  }

  /** The host delegates (toolbox, drop, allowedRelations, connect, search, paste). */
  get delegates(): Delegates {
    return this._delegates;
  }

  set delegates(delegates: Delegates) {
    this._delegates = delegates || {};

    if (this._editor) {
      this._editor.delegates = this._delegates;
    }
  }

  /**
   * `no-properties`: the built-in property panel stays hidden — the
   * host plugs its own grid on the `selection` event. The panel only
   * shows up while a new relation is being filled.
   */
  get noProperties(): boolean {
    return this.hasAttribute('no-properties');
  }

  set noProperties(value: boolean) {
    if (value) {
      this.setAttribute('no-properties', '');
    } else {
      this.removeAttribute('no-properties');
    }
  }

  /**
   * `toolbox-accordeon`: every toolbox group starts collapsed and at
   * most one is open at a time. Absent, groups are independent and
   * start open.
   */
  get toolboxAccordeon(): boolean {
    return this.hasAttribute('toolbox-accordeon');
  }

  set toolboxAccordeon(value: boolean) {
    if (value) {
      this.setAttribute('toolbox-accordeon', '');
    } else {
      this.removeAttribute('toolbox-accordeon');
    }
  }

  /**
   * `no-untranslated-mark`: while a culture is displayed, the names
   * without a label in it are drawn in their original text without
   * the « non traduit » mark (no italics, no ring) — for a diagram
   * shown to readers rather than to the translator. Set before or
   * after `loadModel`: redrawn in place, without reload or event.
   * Independent of `read-only`.
   */
  get noUntranslatedMark(): boolean {
    return this.hasAttribute('no-untranslated-mark');
  }

  set noUntranslatedMark(value: boolean) {
    if (value) {
      this.setAttribute('no-untranslated-mark', '');
    } else {
      this.removeAttribute('no-untranslated-mark');
    }
  }

  get readOnly(): boolean {
    return this.hasAttribute('read-only');
  }

  set readOnly(value: boolean) {
    if (value) {
      this.setAttribute('read-only', '');
    } else {
      this.removeAttribute('read-only');
    }
  }

  /** The underlying editor facade. */
  get editor(): UrbanArchimateEditor | null {
    return this._editor;
  }

  /**
   * Loads a hydrated model (YAML text or object) and opens the view
   * `options.vue` (absent or unknown: the first view). On an element
   * not in the page, the model is checked and kept: it is drawn when
   * the element is attached, and it can be exported meanwhile.
   */
  async loadModel(
      input: string | HydratedModel,
      options: LoadOptions = {}
  ): Promise<{ warnings: unknown[] }> {
    if (!this._editor) {
      const { model, warnings } = loadHydratedModel(input);

      // the rules must apply too: same refusals as an attached load
      applyRules(model);

      // same warning as an attached load for an unknown view
      vueToOpen(model, options, warnings);

      this._lastInput = input;
      this._lastOptions = options;

      return { warnings };
    }

    const result = await this._editor.load(input, options);

    this._lastInput = input;
    this._lastOptions = options;

    return result;
  }

  /** The model without data, the graphics file, the new relations. */
  save(): SaveResult {
    if (!this._editor) {
      throw new Error('composant non attaché au document');
    }

    return this._editor.save();
  }

  /**
   * Replaces the data of a loaded object (same key) and refreshes the
   * drawing at once — no reload, no `changed` event, `save()`
   * unchanged. See the contract for the refusals.
   */
  updateObject(objet: CartographyObject): void {
    if (!this._editor) {
      throw new Error('composant non attaché au document');
    }

    this._editor.updateObject(objet);
  }

  /**
   * « Rattacher à un objet » on a generic element (see
   * `UrbanArchimateEditor.attachGeneric`): `nodeId` is its view id
   * (`viewElementId` of the selection). Resolves to false when the host
   * cancelled.
   */
  async attachGeneric(nodeId: string): Promise<boolean> {
    if (!this._editor) {
      throw new Error('composant non attaché au document');
    }

    return this._editor.attachGeneric(nodeId);
  }

  /**
   * « Associer à une relation » on a link drawn only between two objects
   * (see `UrbanArchimateEditor.associateLink`): `connectionId` is its
   * view id (`viewElementId` of the selection).
   */
  async associateLink(connectionId: string): Promise<void> {
    if (!this._editor) {
      throw new Error('composant non attaché au document');
    }

    return this._editor.associateLink(connectionId);
  }

  /** Asks the host again for the toolbox, immediately. */
  async refreshToolbox(): Promise<void> {
    if (!this._editor) {
      throw new Error('composant non attaché au document');
    }

    return this._editor.refreshToolbox();
  }

  // ---------------------------------------------------------------------------
  // Cultures of the model (see `UrbanArchimateEditor`): labels of the
  // elements and relations by culture, kept in the model only.
  // ---------------------------------------------------------------------------

  /** The cultures of the model, in their order ([] without a model). */
  getCultures(): CultureCode[] {
    return this._editor ? this._editor.getCultures() : [];
  }

  /**
   * Sets the cultures of the model (BCP 47 codes, in order). A culture
   * taken out loses its labels. `culture-change` and `changed`.
   */
  setCultures(cultures: CultureCode[]): void {
    this._attachedEditor().setCultures(cultures);
  }

  /** The culture the drawing shows, or null: the original labels. */
  getDisplayedCulture(): CultureCode | null {
    return this._editor ? this._editor.getDisplayedCulture() : null;
  }

  /**
   * Shows the drawing in a culture of the model, or in the original
   * labels (null). Allowed in read-only mode (`culture-change` only);
   * in edit mode, `changed` too.
   */
  setDisplayedCulture(culture: CultureCode | null): void {
    this._attachedEditor().setDisplayedCulture(culture);
  }

  /** Sets (or removes, with null or '') the label of an object in a culture. */
  setLabel(culture: CultureCode, cle: ObjectKey, texte: string | null): void {
    this._attachedEditor().setLabel(culture, cle, texte);
  }

  /** The labels of an object, by culture. */
  getLabels(cle: ObjectKey): Record<CultureCode, string> {
    return this._editor ? this._editor.getLabels(cle) : {};
  }

  /** How many labels of a culture `save()` writes. */
  countLabels(culture: CultureCode): number {
    return this._attachedEditor().countLabels(culture);
  }

  /** The objects the host reports in error. */
  getObjectsInError(): ObjectKey[] {
    return [ ...this._objectsInError ];
  }

  /**
   * Reports the objects in error (elements or relationships, by key):
   * replaces the list; `[]` clears it. Their name is drawn in the error
   * color (`--ua-notation-erreur`), on screen and in the image exports.
   * Never saved, no event, allowed in read-only mode and before the
   * element is attached; a key unknown to the model is ignored.
   */
  setObjectsInError(cles: ObjectKey[]): void {
    this._objectsInError = checkObjectsInError(cles);
    this._editor?.setObjectsInError(this._objectsInError);
  }

  /** The line style by relationship type of the host, as kept. */
  getRelationStyles(): Record<string, RelationStyle> {
    return copyRelationStyles(this._relationStyles);
  }

  /**
   * Imposes the line of the relationships by type of the host:
   * pattern (`plein`, `tirets`, `pointilles`), color, width (1 to 6
   * px). Replaces every style; `{}` goes back to the notation. A wrong
   * field is dropped with a warning in the console. Redrawn in place,
   * in the image exports too; never saved, no event, allowed in
   * read-only mode and before the element is attached.
   */
  setRelationStyles(styles: Record<string, RelationStyle>): void {
    this._relationStyles = checkRelationStyles(styles);
    this._editor?.setRelationStyles(this._relationStyles);
  }

  // ---------------------------------------------------------------------------
  // Background color of the notes (see `UrbanArchimateEditor`)
  // ---------------------------------------------------------------------------

  /** The palette of the notes: id, name in French and English, hue. */
  getNoteColors(): NoteColor[] {
    return noteColors();
  }

  /** The color of a note of the displayed view (null: the default one). */
  getNoteColor(viewElementId: string): string | null {
    return this._attachedEditor().getNoteColor(viewElementId);
  }

  /** Colors a note of the displayed view (null: the default background). */
  setNoteColor(viewElementId: string, couleur: string | null): void {
    this._attachedEditor().setNoteColor(viewElementId, couleur);
  }

  // ---------------------------------------------------------------------------
  // Legend of the model (see `UrbanArchimateEditor`)
  // ---------------------------------------------------------------------------

  /** The items of the legend, in their order ([] without model or legend). */
  getLegend(): LegendItem[] {
    return this._editor ? this._editor.getLegend() : [];
  }

  /** Replaces the items of the legend; `legend-change` and `changed`. */
  setLegend(items: LegendItem[]): void {
    this._attachedEditor().setLegend(items);
  }

  /** How many elements an item marks (what taking it out unmarks). */
  countLegendMarks(id: string): number {
    return this._attachedEditor().countLegendMarks(id);
  }

  /** The items marking an element (key, or `{ viewElementId }` of a generic one). */
  getElementLegend(target: LegendTarget): string[] {
    return this._attachedEditor().getElementLegend(target);
  }

  /** Marks an element with items of the legend (`[]` unmarks it). */
  setElementLegend(target: LegendTarget, ids: string[]): void {
    this._attachedEditor().setElementLegend(target, ids);
  }

  /** Whether the displayed view shows the legend box. */
  isLegendShown(): boolean {
    return this._editor ? this._editor.isLegendShown() : false;
  }

  /** Shows or hides the legend box (read-only mode: display only). */
  setLegendShown(shown: boolean): void {
    this._attachedEditor().setLegendShown(shown);
  }

  private _attachedEditor(): UrbanArchimateEditor {
    if (!this._editor) {
      throw new Error('composant non attaché au document');
    }

    return this._editor;
  }

  /** Open Group exchange format (XSD 3.1) of the model. */
  exportExchange(): string {
    if (!this._editor) {
      throw new Error('composant non attaché au document');
    }

    return this._editor.exportExchange();
  }

  /**
   * Centers the diagram on the screen at a readable zoom (see
   * `UrbanArchimateEditor.fit`). Returns the zoom applied, or null
   * when nothing was framed (no model, element not in the page, or
   * hidden — then it applies as soon as the element is shown).
   */
  fit(options?: FitOptions): number | null {
    return this._editor ? this._editor.fit(options) : null;
  }

  /**
   * Searches the objects placed in the views of the model by their
   * label, or as the `search` delegate decides (see
   * `UrbanArchimateEditor.search`): resolves to their key and label.
   * Empty list, without calling the delegate, when no model is loaded
   * or the element was never put in the page.
   */
  async search(texte: string): Promise<ObjectMatch[]> {
    if (typeof texte !== 'string') {
      throw new TypeError('search : le texte cherché doit être une chaîne');
    }

    return this._editor ? this._editor.search(texte) : [];
  }

  /**
   * Selects every object of the displayed view, like Ctrl + A (see
   * `UrbanArchimateEditor.selectAll`). Returns how many objects are
   * selected: 0 when the view is empty, no model is loaded or the
   * element was never put in the page.
   */
  selectAll(): number {
    return this._editor ? this._editor.selectAll() : 0;
  }

  /**
   * Lines up the selected blocks of the displayed view, like the
   * « Aligner » entries of the context menu (see
   * `UrbanArchimateEditor.align`). Returns how many blocks moved: 0
   * in read-only mode, with fewer than 2 blocks selected, or when
   * they are already aligned.
   */
  align(type: AlignType): number {
    return this._editor ? this._editor.align(type) : 0;
  }

  /**
   * Spreads the selected blocks evenly, like « Distribuer
   * horizontalement / verticalement » (see
   * `UrbanArchimateEditor.distribute`); needs at least 3 blocks.
   * Returns how many blocks moved.
   */
  distribute(orientation: DistributeOrientation): number {
    return this._editor ? this._editor.distribute(orientation) : 0;
  }

  /**
   * Keeps the selection of the displayed view for a paste, like
   * Ctrl + C (see `UrbanArchimateEditor.copy`); the copy is kept at
   * page level: it survives a view change, the element being
   * recreated, and another model being loaded. Returns how many
   * objects were copied: 0 when nothing is selected, no model is
   * loaded or the element was never put in the page.
   */
  copy(): number {
    return this._editor ? this._editor.copy() : 0;
  }

  /**
   * Whether `paste()` would paste: something was copied on the page,
   * a model is loaded and the element is not read-only (to grey out a
   * paste button of the host).
   */
  canPaste(): boolean {
    return this._editor ? this._editor.canPaste() : false;
  }

  /**
   * Pastes what was copied into the displayed view, like Ctrl + V
   * (see `UrbanArchimateEditor.paste`): the same objects, never
   * duplicates. `position`: top-left corner of the group, in drawing
   * coordinates. Resolves to the report (also the `paste` event), or
   * to null when nothing is pasted.
   */
  async paste(position?: { x: number, y: number }): Promise<PasteReport | null> {
    return this._editor ? this._editor.paste(position) : null;
  }

  /**
   * Selects the object of the given key on the diagram (see
   * `UrbanArchimateEditor.select`). Resolves to false, changing
   * nothing, when no view places it, no model is loaded or the element
   * is not in the page.
   */
  async select(cle: ObjectKey): Promise<boolean> {
    if (typeof cle !== 'string') {
      throw new TypeError('select : la clé de l\'objet doit être une chaîne');
    }

    return this._editor ? this._editor.select(cle) : false;
  }

  /**
   * What the component can export (urban-* export standard): static,
   * available before any load and on an element never attached.
   */
  getExportCapabilities(): Promise<ExportCapabilities> {
    return UrbanArchimateEditor.getExportCapabilities();
  }

  /**
   * Produces an export of the loaded model (urban-* export standard).
   * Works whether the element is visible, hidden, off screen or was
   * never put in the page, for any view, without changing the view
   * shown and without any event.
   */
  exportDiagram(request: ExportRequest): Promise<ExportResult> {
    if (this._editor) {
      return this._editor.exportDiagram(request);
    }

    return UrbanArchimateEditor.exportModel(
      this._lastInput, request, this, this._objectsInError, this._relationStyles);
  }

  async setCurrentVue(vueId: string): Promise<void> {
    return this._editor?.setCurrentVue(vueId);
  }

  private _createEditor(): void {
    this._editor?.destroy();

    if (!this._root) {
      return;
    }

    this._root.innerHTML = '';

    const container = document.createElement('div');
    container.style.width = '100%';
    container.style.height = '100%';
    this._root.appendChild(container);

    this._editor = new UrbanArchimateEditor({
      container,
      delegates: this._delegates,
      readOnly: this.readOnly,
      propertyPanel: !this.noProperties,
      toolboxAccordeon: this.toolboxAccordeon,
      untranslatedMark: !this.noUntranslatedMark,
      objectsInError: this._objectsInError,
      relationStyles: this._relationStyles
    });

    this._editor.on('changed', (detail) => this._dispatch('changed', detail));
    this._editor.on('selection', (detail) => this._dispatch('selection', detail));
    this._editor.on('vue.changed', (detail) => this._dispatch('vue-changed', detail));
    this._editor.on('import.done', (detail) => this._dispatch('import-done', detail));
    this._editor.on('culture-change', (detail) => this._dispatch('culture-change', detail));
    this._editor.on('legend-change', (detail) => this._dispatch('legend-change', detail));
    this._editor.on('copy', (detail) => this._dispatch('copy', detail));
    this._editor.on('paste', (detail) => this._dispatch('paste', detail));
  }

  private _dispatch(type: string, detail: unknown): void {
    this.dispatchEvent(new CustomEvent(type, { detail, bubbles: true }));
  }
}

/** Registers `<urban-archimate>` (idempotent). */
export function register(): void {
  if (typeof customElements !== 'undefined' &&
      !customElements.get('urban-archimate')) {
    customElements.define('urban-archimate', UrbanArchimateElement);
  }
}
