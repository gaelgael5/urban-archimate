/* eslint-disable @typescript-eslint/no-explicit-any */
import Modeler from '../../lib/Modeler.js';
import NavigatedViewer from '../../lib/NavigatedViewer.js';

import PaletteModule from '../../lib/features/palette/index.js';
import CanvasCreateModule from '../../lib/features/canvas-create/index.js';
import ArchimateContextPadModule from '../../lib/features/context-pad/index.js';
import CopyPasteModule from '../../lib/features/copy-paste/index.js';
import ReplacePreviewModule from '../../lib/features/replace-preview/index.js';
import LassoToolModule from 'diagram-js/lib/features/lasso-tool/index.js';

import { isMac } from 'diagram-js/lib/util/Mouse.js';
import { getRelationshipsAllowed } from '../../lib/util/RelationshipUtil.js';

import EditingModule from './editing-module.ts';
import ImportCropModule from './import-crop-module.ts';
import LabelHighlightModule from './label-highlight.ts';
import { makeResizablePanel } from './resize.ts';
import { ContextMenu, type ContextMenuEntry, type ContextMenuItem } from './context-menu.ts';
import { Notice } from './notice.ts';
import {
  clipOf,
  hasClip,
  readClip,
  writeClip,
  type Clip,
  type ClipLink,
  type ClipRelation
} from './clipboard.ts';
import { boundsOf, pointOnSide, type EndPlace } from './connection-ends.ts';
import {
  ALIGN_MIN,
  ALIGN_TYPES,
  DISTRIBUTE_MIN,
  DISTRIBUTE_ORIENTATIONS,
  alignmentDeltas,
  distributionDeltas,
  type AlignType,
  type DistributeOrientation
} from './align.ts';
import { absorbPasteTypes, checkPasteResult, reportLines } from './paste.ts';

import {
  clampLargeur,
  createLabelsForConnection,
  cultureProps,
  defaultGeometries,
  labelCenter,
  labelLargeurDefaut,
  labelMarges,
  measureLabel,
  relabel,
  resolveLabels,
  storedGeometry,
  type ResolvedLabel
} from './connection-labels.ts';

import {
  CultureError,
  checkCultureList,
  checkKnownCulture,
  displayedCulture,
  displayedName,
  labelIn,
  labelsOf,
  type DisplayedName
} from '../model/cultures.ts';

import type {
  CartographyObject,
  ConnectResult,
  CultureCode,
  Delegates,
  NewView,
  Generic,
  HydratedModel,
  LinkEnd,
  LoadOptions,
  ModelIssue,
  ModelView,
  ObjectKey,
  ObjectMatch,
  PasteReport,
  SaveResult,
  SelectionElement,
  ToolGroup
} from '../contract/types.ts';

import { OBJECT_KEY_PATTERN } from '../contract/types.ts';
import type { RelationStyle } from '../contract/types.ts';
import { checkRelationStyles, copyRelationStyles } from './relation-styles.ts';
import type { LegendChangeEvent, LegendItem, LegendPlace, LegendTarget, NoteColor } from '../contract/types.ts';
import {
  isNoteColor,
  noteColors,
  noteHueOf,
  NOTE_TEXT_COLOR,
  NoteColorError
} from '../model/note-colors.ts';

import { loadHydratedModel, vueToOpen } from '../model/load.ts';
import { applyRules } from '../rules/engine.ts';
import { exportExchange } from '../exchange/export.ts';

import { boundsOf as drawnBoundsOf, drawingBounds, viewElementsOf } from './drawing-bounds.ts';
import {
  delegatedMatches,
  placedObjects,
  searchCandidates,
  searchObjects,
  type PlacedObject
} from './object-search.ts';

import { exportCapabilities } from '../export/capabilities.ts';
import { exportDiagram as runExport } from '../export/export.ts';
import type {
  ExportCapabilities,
  ExportRequest,
  ExportResult
} from '../export/types.ts';

import {
  deriveModel,
  deriveViews,
  snapshotOf,
  type LoadSnapshot
} from './derive-model.ts';

import { buildModdleModel, type BuiltModel } from './build-moddle.ts';
import { saveGraphics } from './save-graphics.ts';

import {
  absorbDropResult,
  attachChanges,
  findConnectionOfKey,
  findNodeOfKey,
  placeElement,
  placeExistingRelation,
  placeFrame,
  placeGeneric,
  placeGenericLink,
  placeNote,
  PlacementError,
  type PlacementContext
} from './placement.ts';

import {
  LEGEND_COMMAND,
  registerViewCommands,
  runGrouped,
  swapFields,
  swapLegend,
  type SwapChange
} from './view-commands.ts';
import LegendBoxModule from './legend-box.ts';
import {
  checkLegendItems,
  checkMarkIds,
  copyItems,
  LegendError,
  legendPlace,
  orderedMarks,
  sameItems,
  withItems,
  withMarks
} from '../model/legend.ts';

import { Toolbox, type ArmedTool } from '../toolbox/Toolbox.ts';
import {
  PropertyGrid,
  type GenericAction,
  type GenericLinkChoice
} from '../property-grid/PropertyGrid.ts';
import { ViewTabs } from '../view-tabs/ViewTabs.ts';

import {
  archimateIdOf,
  indexRules,
  schemasOf,
  translateObject
} from '../rules/engine.ts';

/** The command a paste runs in (one undo step). */
const PASTE_COMMAND = 'urban.paste';

/** An object a paste must place, with the kind the copy saw. */
interface PasteWanted {
  relation: boolean;
  label: string;
}

/** Where a copied node ended up, and how far it moved from its copy. */
interface PastePlacement {
  shape: any;
  dx: number;
  dy: number;

  /** Placed by this paste (not found already in the view). */
  pasted: boolean;
}

export interface EditorOptions {

  /** DOM element the diagram is rendered into. */
  container: HTMLElement;

  /** Functions provided by the host (toolbox, drop, allowedRelations). */
  delegates?: Delegates;

  /**
   * Read-only mode: the diagram can be explored (zoom, pan,
   * selection) but not modified, and no modification event is emitted.
   */
  readOnly?: boolean;

  /**
   * Built-in property panel (default true). Set it to false when the
   * host plugs its own grid on the `selection` event: the panel stays
   * hidden, and only shows up while a new relation is being filled.
   */
  propertyPanel?: boolean;

  /**
   * Toolbox accordion mode (default false): every group starts
   * collapsed on a model load, and opening one folds the one that
   * was open — at most one group open at a time. Off, the groups
   * are independent and start open (the 0.2.0 behavior).
   */
  toolboxAccordeon?: boolean;

  /**
   * The « non traduit » mark on the names drawn in their original
   * text while a culture is displayed (default true). The render twin
   * of the exports turns it off: an export never shows it. Changed
   * later by `setUntranslatedMark`.
   */
  untranslatedMark?: boolean;

  /**
   * The objects in error at creation (see `setObjectsInError`): the
   * render twin of the exports gets those of the real editor.
   */
  objectsInError?: ObjectKey[];

  /**
   * The style of the relationships at creation (see
   * `setRelationStyles`): the render twin of the exports gets those of
   * the real editor.
   */
  relationStyles?: Record<string, RelationStyle>;
}

/** Options of `fit()`: margin and zoom bounds of the framing. */
export interface FitOptions {

  /** Margin around the drawing, in screen pixels (default 40). */
  padding?: number;

  /**
   * Smallest zoom (default 0.6): below it the labels are no longer
   * readable; a larger drawing is centered and overflows the screen.
   */
  minZoom?: number;

  /**
   * Largest zoom (default 1): a small drawing keeps its natural size
   * instead of being blown up.
   */
  maxZoom?: number;
}

const FIT_DEFAULTS: Required<FitOptions> = { padding: 40, minZoom: 0.6, maxZoom: 1 };

type Listener = (payload: unknown) => void;

/** What a drawn element shows of its object: its name, and its error. */
interface ObjectDisplay extends DisplayedName {
  enErreur: boolean;
}

/**
 * The component facade: loads a hydrated model, renders it through
 * the diagram engine, reports selections and modifications, and
 * returns the saved form (model without data, graphics file, new
 * relationships).
 */
export class UrbanArchimateEditor {

  private _viewer: any;
  private _delegates: Delegates;
  private _readOnly: boolean;

  private _hydrated: HydratedModel | null = null;
  private _built: BuiltModel | null = null;
  private _snapshot: LoadSnapshot | null = null;
  private _currentVue: ModelView | null = null;
  private _newRelationships: CartographyObject[] = [];

  private _listeners = new Map<string, Set<Listener>>();
  private _importing = false;

  private _toolbox: Toolbox | null = null;
  private _grid: PropertyGrid | null = null;
  private _gridEnabled = true;
  private _viewTabs: ViewTabs | null = null;
  private _contextMenu: ContextMenu;
  private _notice: Notice;
  private _pointer: { clientX: number, clientY: number } | null = null;
  private _menuPoint: { x: number, y: number } | null = null;
  private _canvasHost: HTMLElement;
  private _resizeObserver: ResizeObserver | null = null;
  private _armedTool: ArmedTool | null = null;
  /** The host's add-view dialog is open: a second « + » waits for it. */
  private _addingView = false;
  private _onEscape: ((event: KeyboardEvent) => void) | null = null;
  private _onTab: ((event: KeyboardEvent) => void) | null = null;
  private _root: HTMLElement;
  private _rootListeners: Array<[ string, EventListener, boolean ]> = [];
  private _toolboxTimer: ReturnType<typeof setTimeout> | null = null;
  private _toolboxSignature = '';
  private _placing = false;
  private _pendingFit: Required<FitOptions> | null = null;
  private _untranslatedMark: boolean;

  /** The objects the host reports in error (display state, never saved). */
  private _objectsInError = new Set<ObjectKey>();

  /** Line style by relationship type of the host (display, never saved). */
  private _relationStyles: Record<string, RelationStyle> = {};

  /**
   * Read-only mode: the legend box shown or hidden by the host, by
   * view (display only, never saved; see `setLegendShown`).
   */
  private _legendDisplay = new Map<string, LegendPlace>();

  /** What the commands since the last `changed` touched (its scopes). */
  private _changeScopes = new Set<string>();

  /** Whether a legend command ran since the last `changed`. */
  private _legendChanged = false;

  /**
   * The model being drawn, for the cultures: set before an import, so
   * that the shapes it adds are named in the displayed culture.
   */
  private _drawing: HydratedModel | null = null;

  constructor(options: EditorOptions) {
    this._readOnly = !!options.readOnly;
    this._untranslatedMark = options.untranslatedMark !== false;
    this._objectsInError = new Set(options.objectsInError || []);
    this._relationStyles = checkRelationStyles(options.relationStyles || {});
    this._delegates = options.delegates || {};

    // layout: [ toolbox | canvas ] inside the host container
    const root = options.container;
    root.classList.add('ua-editeur');

    this._canvasHost = document.createElement('div');
    this._canvasHost.className = 'ua-canvas';
    this._canvasHost.style.flex = '1 1 auto';
    this._canvasHost.style.minHeight = '0';

    this._root = root;

    // The drawing surface (the diagram-js svg) is focused by script on
    // mouse interactions, and the browser then counts it focus-visible:
    // the focus ring would show on every click. Track the input
    // modality ourselves: ring on keyboard focus only (WCAG 2.4.7).
    // Any pointer in the component counts: a click on a view tab
    // focuses the drawing too.
    let focusParPointeur = false;
    this._listenOnRoot('pointerdown', () => {
      focusParPointeur = true;
    }, true);

    // copy, paste and select all also answer while the focus is
    // elsewhere in the component (a view tab, a toolbox or zoom button)
    this._listenOnRoot('keydown', (event) => {
      this._onComponentKeydown(event as KeyboardEvent);
    });
    this._listenOnRoot('click', () => {
      this._focusDrawingAfterClick();
    });

    // a paste from the keyboard goes under the pointer while the
    // pointer is over the drawing
    this._canvasHost.addEventListener('pointermove', (event) => {
      this._pointer = { clientX: event.clientX, clientY: event.clientY };
    });
    this._canvasHost.addEventListener('pointerleave', () => {
      this._pointer = null;
    });
    this._canvasHost.addEventListener('focusin', () => {
      this._canvasHost.classList.toggle(
        'ua-canvas-focus-souris', focusParPointeur);
    });
    this._onTab = (event: KeyboardEvent) => {
      if (event.key === 'Tab') {
        focusParPointeur = false;
        this._canvasHost.classList.remove('ua-canvas-focus-souris');
      }
    };
    window.addEventListener('keydown', this._onTab);

    root.style.display = 'flex';

    // middle column: view tabs above the canvas
    const middle = document.createElement('div');
    middle.className = 'ua-colonne-centrale';
    middle.style.flex = '1 1 auto';
    middle.style.display = 'flex';
    middle.style.flexDirection = 'column';
    middle.style.minWidth = '0';
    middle.style.height = '100%';

    if (!this._readOnly) {
      const toolboxHost = document.createElement('div');
      toolboxHost.style.flex = '0 0 auto';
      root.appendChild(toolboxHost);

      // collapsed toolbox: a floating icon at the top left of the
      // drawing brings the panel back
      const reopen = document.createElement('button');
      reopen.type = 'button';
      reopen.className = 'ua-toolbox-rouvrir';
      reopen.title = 'Afficher la boîte à outils';
      reopen.innerHTML =
        '<svg viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg">' +
        '<rect x="1.5" y="2.5" width="13" height="11" rx="1.5"/>' +
        '<line x1="6" y1="2.5" x2="6" y2="13.5"/></svg>';
      reopen.addEventListener('click', () => {
        this._toolbox?.setCollapsed(false);
      });
      this._canvasHost.appendChild(reopen);

      this._toolbox = new Toolbox({
        container: toolboxHost,
        accordeon: !!options.toolboxAccordeon,
        onArm: (tool) => {
          this._armedTool = tool;
          this._canvasHost.style.cursor = tool ? 'crosshair' : '';
        },
        onCollapse: (repliee) => {
          reopen.classList.toggle('ua-toolbox-rouvrir-visible', repliee);
        },
        onDrop: (tool, clientX, clientY) => {
          const rect = this._canvasHost.getBoundingClientRect();

          if (clientX >= rect.left && clientX <= rect.right &&
              clientY >= rect.top && clientY <= rect.bottom) {
            this._placeTool(tool, { clientX, clientY });
          }
        }
      });

      this._canvasHost.addEventListener('click', (event) => {
        this._onCanvasClick(event);
      });

      makeResizablePanel(toolboxHost, 'droite');

      // Échap désarme l'outil en attente de pose
      this._onEscape = (event: KeyboardEvent) => {
        if (event.key === 'Escape' && this._armedTool) {
          this._toolbox?.disarm();
          this._armedTool = null;
          this._canvasHost.style.cursor = '';
        }
      };
      window.addEventListener('keydown', this._onEscape);
    }

    root.appendChild(middle);

    this._viewTabs = new ViewTabs({
      container: middle,
      onSelect: (vueId) => {
        this.setCurrentVue(vueId).catch((error) =>
          this._toolbox?.showError(String(error.message || error)));
      },
      onAdd: (nom, pointDeVue) => {
        if (!this._readOnly) {
          this.addVue(nom, pointDeVue).catch((error) =>
            this._toolbox?.showError(String(error.message || error)));
        }
      },
      // The host that knows its viewpoints asks for the view in its own
      // dialog (Ossie Studio, 12/12/2026: « le point de vue n'est pas la
      // même liste déroulante que sur la création »): a free text
      // viewpoint could name a viewpoint the host does not know. In read
      // only, the gesture stays the form's, which adds nothing.
      onAddRequest: () => {
        if (this._readOnly || !this._delegates.addView) {
          return false;
        }

        this._requestAddView().catch((error) =>
          this._toolbox?.showError(String(error.message || error)));

        return true;
      },
      onRename: (vueId, nom) => {
        if (!this._readOnly) {
          this.renameVue(vueId, nom);
        }
      },
      onDelete: (vueId) => {
        if (!this._readOnly) {
          this.deleteVue(vueId).catch((error) =>
            this._toolbox?.showError(String(error.message || error)));
        }
      },
      readOnly: this._readOnly
    });

    if (this._readOnly) {
      middle.classList.add('ua-vues-lecture');
    }

    middle.appendChild(this._canvasHost);

    // property grid panel (read-only display in every mode); the host
    // can turn it off (propertyPanel: false) and plug its own grid on
    // the `selection` event — the panel then only shows up while a
    // new relation is being filled
    this._gridEnabled = options.propertyPanel !== false;

    const gridHost = document.createElement('div');
    gridHost.style.flex = '0 0 auto';
    root.appendChild(gridHost);

    const reopenGrid = document.createElement('button');
    reopenGrid.type = 'button';
    reopenGrid.className = 'ua-grille-rouvrir';
    reopenGrid.title = 'Afficher le panneau des propriétés';
    reopenGrid.innerHTML =
      '<svg viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg">' +
      '<rect x="1.5" y="2.5" width="13" height="11" rx="1.5"/>' +
      '<line x1="10" y1="2.5" x2="10" y2="13.5"/></svg>';
    reopenGrid.addEventListener('click', () => {
      this._grid?.setCollapsed(false);
    });
    this._canvasHost.appendChild(reopenGrid);

    this._grid = new PropertyGrid(gridHost, {
      onCollapse: (repliee) => {
        // a disabled panel has no reopen icon: it is the host's grid
        reopenGrid.classList.toggle(
          'ua-grille-rouvrir-visible', repliee && this._gridEnabled);
      }
    });

    if (!this._gridEnabled) {
      this._grid.setCollapsed(true);
    }

    makeResizablePanel(gridHost, 'gauche');

    // the component never creates free elements: the legacy palette,
    // double-click creation, copy-paste and the catalogue-driven
    // context pad are replaced by the host toolbox and a minimal pad
    const modeler: any = Modeler;
    const excluded = new Set<any>([
      PaletteModule,
      CanvasCreateModule,
      ArchimateContextPadModule,
      CopyPasteModule,
      ReplacePreviewModule
    ]);

    // the lasso (Shift + drag on the drawing) came with the legacy
    // palette: it is loaded on its own, in both modes (selecting and
    // copying work in read-only mode too)
    const editingModules = (modeler.prototype._modules as any[])
      .filter((module) => !excluded.has(module))
      .concat([
        EditingModule, ImportCropModule, LabelHighlightModule, LassoToolModule, LegendBoxModule
      ]);

    // labels drawn in the diagram follow the host theme
    // (--ua-police-diagramme); the renderer also measures text with this
    // font, so it is set at creation rather than overridden in CSS
    const textRenderer = { defaultStyle: { fontFamily: diagramFont(this._canvasHost) } };
    // same for the notation colors (blocks, layer lines, strokes, labels): resolved
    // from the --ua-notation-* tokens, they become the default style of the
    // drawn elements (the specification does not standardize colors)
    const archimateNotation = notationTokens(this._canvasHost);
    // the style of the relationships imposed by the host: asked by the
    // renderer at every drawing of a line
    const archimateRelationStyle = {
      styleOf: (connection: any) => this._relationStyleOf(connection)
    };
    // what the host adds to the drawing: the background of a note, the
    // legend dots of a block
    const archimateDecorations = {
      noteColorOf: (shape: any) => this._noteColorOf(shape),
      legendOf: (shape: any) => this._legendOf(shape)
    };

    this._viewer = this._readOnly
      ? new (NavigatedViewer as any)({
        container: this._canvasHost,
        additionalModules: [
          ImportCropModule, LabelHighlightModule, LassoToolModule, LegendBoxModule
        ],
        textRenderer,
        archimateNotation,
        archimateRelationStyle,
        archimateDecorations
      })
      : new (Modeler as any)({
        container: this._canvasHost,
        modules: editingModules,
        textRenderer,
        archimateNotation,
        archimateRelationStyle,
        archimateDecorations
      });

    this._buildZoomBar();

    // saveSVG() of the diagram is the `svg` export of the current view:
    // one serializer, so the two can never draw differently (the
    // inherited version read the empty 'base' layer)
    const inheritedSaveSvg = this._viewer.saveSVG.bind(this._viewer);

    this._viewer.saveSVG = async (svgOptions?: unknown) => {
      if (!this._hydrated) {
        return inheritedSaveSvg(svgOptions);
      }

      const result = await this.exportDiagram({ format: 'svg' });

      return { svg: result.content as string };
    };

    if (!this._readOnly) {
      // the connect gesture asks the host which relations are allowed
      this._viewer.get('uaConnectBehavior').setHandler(
        (source: any, target: any) => {
          this.connectNodes(source, target).catch((error: Error) => {
            this._toolbox?.showError(String(error.message || error));
          });
        });
    }

    // diagram-js caches the canvas size taken at creation, often before the
    // host layout has settled (the canvas was measured 246×372 in the demo
    // page): `fit-viewport` then zoomed for that stale size. Tell it about
    // every size change of its container.
    if (typeof ResizeObserver !== 'undefined') {
      this._resizeObserver = new ResizeObserver(() => {
        this._viewer.get('canvas').resized();

        // a fit() asked while the component had no size (hidden tab,
        // display: none) applies as soon as it is shown
        if (this._pendingFit) {
          this.fit(this._pendingFit);
        }
      });
      this._resizeObserver.observe(this._canvasHost);
    }

    const eventBus = this._viewer.get('eventBus');

    // each view import starts from a cleared canvas: the connection
    // labels (default name, or the x-etiquettes of the type) are
    // created right after, in edit and read-only modes alike
    eventBus.on('import.render.complete', () => {
      this._createConnectionLabels();
    });

    // cultures: every element block added to the canvas (import of a
    // view, placement, paste, undo of a removal) is named in the
    // displayed culture before it is drawn; so is a label that shows
    // the object name
    eventBus.on('shape.add', 2000, (event: any) => {
      this._applyDisplay(event.element);
    });

    // one selected element, as the selection event reports it
    const selectionEntryOf = (selected: any) => {
      const businessObject = selected.businessObject || {};

      const entry: SelectionElement = {
        cle: businessObject.hostKey,
        viewElementId: businessObject.hostNodeId || businessObject.hostConnexionId,
        kind: businessObject.hostConnexionId
          ? 'connection'
          : (businessObject.type === 'Label'
            ? 'note'
            : (businessObject.type === 'Container' ? 'cadre' : 'node'))
      };

      // a generic element or a link drawn only: attached to no object
      if (businessObject.hostGeneric) {
        entry.generique = true;
      }

      // the background of a note, as written (null: the default one)
      if (entry.kind === 'note') {
        entry.couleur = typeof businessObject.uaNoteColor === 'string'
          ? businessObject.uaNoteColor
          : null;
      }

      return entry;
    };

    eventBus.on('selection.changed', (event: any) => {
      const elements = (event.newSelection || []).map(selectionEntryOf);

      if (!elements.length) {
        this._grid?.clear();
        this._emit('selection', {
          cle: undefined, viewElementId: undefined, kind: null,
          elements: [], count: 0
        });
        return;
      }

      // the head fields keep describing the first selected element
      const premier = elements[ 0 ];

      this._refreshGrid();

      this._emit('selection', { ...premier, elements, count: elements.length });
    });

    this._contextMenu = new ContextMenu({
      container: this._canvasHost,
      restoreFocus: () => this._viewer.get('canvas').focus()
    });

    this._notice = new Notice(this._canvasHost);

    this._bindMenuGestures(eventBus);

    if (!this._readOnly) {
      // a paste is one command: every shape, connection and label it
      // creates is nested in it, so one undo removes the whole paste
      this._viewer.get('commandStack').register(PASTE_COMMAND, {
        preExecute: (context: { run: () => void }) => context.run()
      });

      // grouped gestures, and in-place changes (attach a generic element)
      registerViewCommands(this._viewer.get('commandStack'));

      // what each command touches: a legend change says it (its items
      // and marks are in the model, its box in the graphics), any
      // other command changes the drawing of the view
      const collectScope = (event: any) => {
        if (event.command === LEGEND_COMMAND) {
          this._legendChanged = true;
          this._changeScopes.add(event.context.scope);
        } else {
          this._changeScopes.add('graphics');
        }
      };

      eventBus.on('commandStack.executed', collectScope);
      eventBus.on('commandStack.reverted', collectScope);

      eventBus.on('commandStack.changed', () => {
        const scopes = this._changeScopes.size ? [ ...this._changeScopes ] : [ 'graphics' ];
        const legendChanged = this._legendChanged;

        this._changeScopes.clear();
        this._legendChanged = false;

        // the dots and the box follow the legend (and its undo)
        if (legendChanged && !this._importing) {
          this._redrawLegend();
        }

        // the panel follows what the selected element became (attach,
        // undo...), unless a form waits for the user
        if (!this._grid?.isEditing()) {
          this._refreshGrid();
        }

        if (!this._importing) {
          for (const scope of scopes) {
            this._emit('changed', { scope });
          }

          if (legendChanged) {
            this._emitLegendChange();
          } else {
            // a paste or an undo may draw over the box: it stays on top
            this._renderLegendBox();
          }

          // the set of placed elements may have changed: the host
          // gets asked again for the toolbox (debounced, and only
          // when the keys really moved)
          this._planToolboxRefresh();
        }
      });
    }
  }

  /** The host delegates. */
  get delegates(): Delegates {
    return this._delegates;
  }

  set delegates(delegates: Delegates) {
    this._delegates = delegates || {};
  }

  get readOnly(): boolean {
    return this._readOnly;
  }

  /** The underlying diagram-js viewer/modeler (service access). */
  getDiagram(): any {
    return this._viewer;
  }

  /**
   * Loads a hydrated model (YAML text or object), applies the rules
   * and renders the view `options.vue` — the first view when absent or
   * unknown (an unknown view is reported in the warnings). Returns the
   * load warnings.
   */
  async load(
      input: string | HydratedModel,
      options: LoadOptions = {}
  ): Promise<{ warnings: ModelIssue[] }> {
    const { model, warnings } = loadHydratedModel(input);

    const ir = applyRules(model);

    const moddle = this._viewer._moddle;

    const built = buildModdleModel(moddle, model, ir);

    // the view to open first: asked by the host (e.g. the view being
    // edited, after a save and a reload), or the first one
    const firstVue = vueToOpen(model, options, warnings);
    const firstView = firstVue ? built.viewsByVueId.get(firstVue.id) : undefined;

    // the menu and the last message belong to the previous model
    this._contextMenu.close();
    this._notice.hide();

    // the shapes of the import are named in the displayed culture of
    // the model being loaded
    const drawingBefore = this._drawing;
    this._drawing = model;

    this._importing = true;
    try {
      await this._viewer.importModel(built.model, firstView, built.elementsById);

      if (typeof this._viewer._collectIds === 'function') {
        this._viewer._collectIds(built.model, { elementsById: built.elementsById });
      }
    } catch (error) {
      this._drawing = drawingBefore;
      throw error;
    } finally {
      this._importing = false;
    }

    this._hydrated = model;
    this._built = built;
    this._snapshot = snapshotOf(model);
    this._currentVue = firstVue;
    this._newRelationships = [];
    this._legendDisplay.clear();

    // the legend box of the view, over the drawing
    this._renderLegendBox();

    // the initial import fired import.render.complete before the
    // model above was in place: create the labels now (idempotent)
    this._createConnectionLabels();

    this._updateViewTabs();
    await this._refreshToolbox();

    // accordion mode: a freshly loaded model starts all-collapsed
    this._toolbox?.collapseAll();

    this._emit('import.done', { warnings });

    // the host fills its culture controls from here, for every model
    this._emitCultureChange();

    // and its legend controls (items, box shown or not)
    this._emitLegendChange();

    return { warnings };
  }

  /** The view currently displayed. */
  get currentVue(): ModelView | null {
    return this._currentVue;
  }

  private _updateViewTabs(): void {
    this._viewTabs?.update(
      (this._hydrated && this._hydrated.vues) || [],
      this._currentVue ? this._currentVue.id : null);
  }

  /** Switches to another view of the model. */
  async setCurrentVue(vueId: string): Promise<void> {
    if (!this._hydrated || !this._built) {
      throw new Error('aucun modèle chargé');
    }

    const vue = (this._hydrated.vues || []).find((v) => v.id === vueId);
    const view = this._built.viewsByVueId.get(vueId);

    if (!vue || !view) {
      throw new Error(`vue inconnue : ${ vueId }`);
    }

    // the menu and the last message act on the displayed view: they
    // do not outlive it
    this._contextMenu.close();
    this._notice.hide();

    this._importing = true;
    try {
      await this._viewer.openView(view);
    } finally {
      this._importing = false;
    }

    this._currentVue = vue;
    this._grid?.clear();
    this._updateViewTabs();
    this._renderLegendBox();

    // the toolbox of this view is asked to the host, with its viewpoint
    await this._refreshToolbox();

    this._emit('vue.changed', { vueId });

    // each view shows its legend box or not
    this._emitLegendChange();
  }

  /**
   * « + » with an `addView` delegate: the host's dialog gives the view
   * (or null: nothing is added). A wrong answer throws a TypeError
   * naming what is wrong, and nothing is added.
   */
  private async _requestAddView(): Promise<void> {
    const delegate = this._delegates.addView;

    if (!delegate || !this._hydrated || this._addingView) {
      return;
    }

    this._addingView = true;
    try {
      const vues = (this._hydrated.vues || []).map((vue) => ({
        id: vue.id,
        ...(vue.nom ? { nom: vue.nom } : {}),
        ...(vue.point_de_vue ? { point_de_vue: vue.point_de_vue } : {})
      }));

      const answer = await delegate({ vues });

      if (answer === null || answer === undefined) {
        return;
      }

      const view = checkNewView(answer);
      await this.addVue(view.nom, view.pointDeVue);
    } finally {
      this._addingView = false;
    }
  }

  /** Adds a view (name, optional ArchiMate viewpoint) and opens it. */
  async addVue(nom: string, pointDeVue?: string): Promise<ModelView> {
    if (!this._hydrated || !this._built) {
      throw new Error('aucun modèle chargé');
    }

    const vues = this._hydrated.vues || (this._hydrated.vues = []);

    let base = 'VUE-' + nom
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');

    if (base === 'VUE-') {
      base = 'VUE-SANS-NOM';
    }

    let id = base;
    let suffix = 2;
    while (vues.some((v) => v.id === id)) {
      id = `${ base }-${ suffix++ }`;
    }

    const vue: ModelView = { id, nom };

    if (pointDeVue) {
      vue.point_de_vue = pointDeVue;
    }

    vues.push(vue);

    // its moddle view joins the model's diagrams
    const moddle = this._viewer._moddle;
    const view = moddle.create('archimate:View', { id: `v-${ id }`, name: nom });
    view.hostVueId = id;

    if (pointDeVue) {
      view.hostViewpoint = pointDeVue;
    }

    const diagrams = this._built.model.views.diagrams;
    diagrams.get('viewsList').push(view);
    view.$parent = diagrams;

    this._built.viewsByVueId.set(id, view);

    this._emit('changed', { scope: 'views' });

    await this.setCurrentVue(id);

    return vue;
  }

  /** Renames a view. */
  renameVue(vueId: string, nom: string): void {
    if (!this._hydrated || !this._built) {
      throw new Error('aucun modèle chargé');
    }

    const vue = (this._hydrated.vues || []).find((v) => v.id === vueId);
    const view = this._built.viewsByVueId.get(vueId);

    if (!vue || !view) {
      throw new Error(`vue inconnue : ${ vueId }`);
    }

    vue.nom = nom;
    view.name = nom;

    this._updateViewTabs();
    this._emit('changed', { scope: 'views' });
  }

  /**
   * Deletes a view: its nodes and connections disappear with it, and
   * an object that no longer appears in any view leaves the retained
   * elements at save time. Its graphics entry disappears too.
   */
  async deleteVue(vueId: string): Promise<void> {
    if (!this._hydrated || !this._built) {
      throw new Error('aucun modèle chargé');
    }

    const vues = this._hydrated.vues || [];
    const index = vues.findIndex((v) => v.id === vueId);

    if (index === -1) {
      throw new Error(`vue inconnue : ${ vueId }`);
    }

    vues.splice(index, 1);

    const view = this._built.viewsByVueId.get(vueId);
    this._built.viewsByVueId.delete(vueId);

    const viewsList = this._built.model.views.diagrams.get('viewsList');
    const viewIndex = viewsList.indexOf(view);
    if (viewIndex !== -1) {
      viewsList.splice(viewIndex, 1);
    }

    this._emit('changed', { scope: 'views' });

    if (this._currentVue && this._currentVue.id === vueId) {
      if (vues.length) {
        await this.setCurrentVue(vues[ 0 ].id);
      } else {
        this._currentVue = null;
        this._viewer.clear();
        this._grid?.clear();
        this._updateViewTabs();
        await this._refreshToolbox();
      }
    } else {
      this._updateViewTabs();
    }
  }

  /**
   * Asks the host for the toolbox of the current view (the host
   * filters it by viewpoint). Without a toolbox delegate only the
   * view tools (note, frame) are offered.
   */
  private async _refreshToolbox(): Promise<void> {
    if (!this._toolbox) {
      return;
    }

    let groups: ToolGroup[] = [];

    if (this._delegates.toolbox && this._currentVue) {
      const context = this._toolboxContext();
      this._toolboxSignature = signatureOf(context);

      try {
        groups = await this._delegates.toolbox(context);
      } catch (error) {
        this._toolbox.showError(String((error as Error).message || error));
      }
    }

    this._toolbox.setGroups(groups || []);
  }

  /** The live context the toolbox delegate is called with. */
  private _toolboxContext(): import('../contract/types.ts').ToolboxContext {
    // retained keys, derived from the live diagram like save() does
    let elements: string[] = [];

    if (this._hydrated && this._built && this._snapshot) {
      const derived = deriveViews(this._hydrated, this._built.viewsByVueId);
      elements = deriveModel(
        this._hydrated, this._snapshot, derived).elements || [];
    }

    // keys placed in the current view (its live element nodes)
    const elementsVue: string[] = [];

    const registry = this._viewer.get('elementRegistry', false);

    if (registry) {
      for (const element of registry.getAll()) {
        const businessObject = element.businessObject;

        if (businessObject && businessObject.hostNodeId &&
            businessObject.hostKey &&
            !elementsVue.includes(businessObject.hostKey)) {
          elementsVue.push(businessObject.hostKey);
        }
      }
    }

    return {
      pointDeVue: this._currentVue?.point_de_vue,
      vueId: this._currentVue?.id,
      elements,
      elementsVue
    };
  }

  /**
   * Re-asks the host for the toolbox when the set of placed or
   * retained elements changed; bursts collapse into one call.
   */
  private _planToolboxRefresh(): void {
    if (!this._toolbox || !this._delegates.toolbox) {
      return;
    }

    if (this._toolboxTimer) {
      clearTimeout(this._toolboxTimer);
    }

    this._toolboxTimer = setTimeout(() => {
      this._toolboxTimer = null;

      if (signatureOf(this._toolboxContext()) !== this._toolboxSignature) {
        this._refreshToolbox();
      }
    }, 300);
  }

  /** Asks the host again for the toolbox, immediately. */
  async refreshToolbox(): Promise<void> {
    if (this._toolboxTimer) {
      clearTimeout(this._toolboxTimer);
      this._toolboxTimer = null;
    }

    await this._refreshToolbox();
  }

  /**
   * The labels of one connection — the `x-etiquettes` of its relation
   * type schema, or the relation name alone — with the sanitized
   * margins of every configured entry (drawn or not).
   */
  private _labelsForConnection(connection: any): {
    labels: (ResolvedLabel | null)[],
    marges: { haute: number, basse: number }[]
  } {
    const businessObject = connection.businessObject || {};
    const cle = businessObject.hostKey;

    const objet = cle ? this._liveObject(cle) : undefined;

    const schema = objet && this._hydrated
      ? schemasOf(this._hydrated).get(objet.type)
      : undefined;

    return {
      labels: resolveLabels(
        objet, schema, businessObject.relationshipRef?.name,
        (original) => this._nameIn(cle, original)),
      marges: labelMarges(schema)
    };
  }

  // ---------------------------------------------------------------------------
  // Cultures (ticket 131fe275)
  // ---------------------------------------------------------------------------

  /**
   * The name drawn for an object, from its original text: its label in
   * the displayed culture, or the original — marked « non traduit »
   * while a culture is displayed (not in the exports).
   */
  private _nameIn(cle: ObjectKey | undefined, original: string): DisplayedName {
    const shown = this._drawing
      ? displayedName(this._drawing, cle, original)
      : { texte: original, nonTraduit: false };

    return {
      texte: shown.texte,
      nonTraduit: shown.nonTraduit && this._untranslatedMark
    };
  }

  /**
   * What a drawn element shows of its object: its name in the displayed
   * culture (with the « non traduit » flag) and whether the host reports
   * the object in error. For an element block (the name given by the
   * rules), or a connection label that shows the object name. Null for
   * anything else: notes, frames, generic elements, labels of other
   * properties.
   */
  private _displayOf(element: any): ObjectDisplay | null {
    let cle: ObjectKey | undefined;
    let original: string;

    if (element.labelTarget) {
      if (element.uaRang === undefined || !element.uaNom) {
        return null;
      }

      cle = element.labelTarget.businessObject?.hostKey;
      original = element.uaTexteOrigine || '';
    } else {
      const businessObject = element.businessObject;

      if (element.waypoints || !businessObject || businessObject.hostGeneric ||
          !businessObject.hostKey || !businessObject.elementRef) {
        return null;
      }

      cle = businessObject.hostKey;
      original = businessObject.elementRef.name || '';
    }

    return {
      ...this._nameIn(cle, original),
      enErreur: cle !== undefined && this._objectsInError.has(cle)
    };
  }

  /**
   * Sets on an element what it shows of its object (see `_displayOf`).
   * Returns whether anything changed.
   */
  private _applyDisplay(element: any): boolean {
    const display = this._displayOf(element);

    if (!display) {
      return false;
    }

    const errorChanged = !!element.uaEnErreur !== display.enErreur;
    element.uaEnErreur = display.enErreur;

    if (element.labelTarget) {
      return relabel(this._viewer.get('textRenderer', false), element,
        display.texte, display.nonTraduit) || errorChanged;
    }

    const changed = element.name !== display.texte ||
      !!element.uaNonTraduit !== display.nonTraduit || errorChanged;

    element.name = display.texte;
    element.uaNonTraduit = display.nonTraduit;

    return changed;
  }

  /**
   * Redraws the names of the displayed view in place — after a change
   * of culture, of labels, of the « non traduit » mark or of the objects
   * in error: no reload, the geometry and the undo history stay. A
   * label that was not drawn (empty original text) and now has a text
   * is created, as at the import of the view.
   */
  private _redrawNames(): void {
    const registry = this._viewer.get('elementRegistry');
    const graphicsFactory = this._viewer.get('graphicsFactory');
    const eventBus = this._viewer.get('eventBus');

    for (const element of registry.getAll()) {
      const gfx = registry.getGraphics(element);

      if (this._applyDisplay(element) && gfx) {
        graphicsFactory.update('shape', element, gfx);

        // outlines and label highlights follow the new bounds
        eventBus.fire('shape.changed', { element, gfx });
      }
    }

    this._createConnectionLabels();
  }

  /**
   * Creates the labels of a connection just placed in edit mode,
   * through the command stack so undo and redo carry them along.
   */
  private _addLabelsTo(connection: any): void {
    if (!connection) {
      return;
    }

    // the type of the host is known only now (its key is set after
    // modeling.connect): the line takes the style of that type
    if (this._relationStyleOf(connection)) {
      this._redrawRelation(connection);
    }

    const { labels, marges } = this._labelsForConnection(connection);
    const modeling = this._viewer.get('modeling', false);

    if (!modeling) {
      createLabelsForConnection(this._viewer, connection, labels, marges);
      return;
    }

    const registry = this._viewer.get('elementRegistry');
    const textRenderer = this._viewer.get('textRenderer', false);

    // the width set with the mouse (stored) wins over the type's;
    // the default stack needs every REAL height (empty slots count 0)
    const largeurs = labels.map((etiquette, rang) => etiquette
      ? clampLargeur(
        storedGeometry(connection.businessObject, rang)?.largeur) ??
        etiquette.largeur
      : undefined);
    const mesures = labels.map((etiquette, rang) => etiquette
      ? measureLabel(
        textRenderer, etiquette.texte, !!etiquette.fond, largeurs[ rang ])
      : null);
    const defauts = defaultGeometries(
      marges, mesures.map((mesure) => mesure ? mesure.height : 0));

    labels.forEach((etiquette, rang) => {
      if (!etiquette) {
        return;
      }

      const id = `${ connection.id }_label_${ rang }`;

      if (registry.get(id)) {
        return;
      }

      const centre = labelCenter(
        connection.waypoints,
        storedGeometry(connection.businessObject, rang),
        rang,
        defauts[ rang ]);
      const mesure = mesures[ rang ]!;

      modeling.createLabel(connection, centre, {
        id,
        businessObject: connection.businessObject,
        name: etiquette.texte,
        uaRang: rang,
        uaCouleur: etiquette.couleur,
        uaFond: etiquette.fond,
        uaDefaut: defauts[ rang ],
        uaLargeurDefaut: labelLargeurDefaut(
          textRenderer, etiquette, mesure, largeurs[ rang ]),
        ...cultureProps(etiquette),
        width: mesure.width,
        height: mesure.height
      });
    });
  }

  /** Creates the labels of every connection of the mounted view. */
  private _createConnectionLabels(): void {
    if (!this._hydrated) {
      return;
    }

    const registry = this._viewer.get('elementRegistry');

    for (const element of registry.getAll()) {
      if (element.waypoints && element.businessObject &&
          element.businessObject.hostConnexionId) {
        const { labels, marges } = this._labelsForConnection(element);
        createLabelsForConnection(this._viewer, element, labels, marges);
      }
    }
  }

  /**
   * Shows what the (first) selected element stands for in the panel: an
   * object or a relation read-only, or a generic element / link drawn
   * only with its actions; nothing selected clears it.
   */
  private _refreshGrid(): void {
    if (!this._grid) {
      return;
    }

    const selection = this._viewer.get('selection', false);
    const selected = selection && selection.get()[ 0 ];
    const element = selected && (selected.labelTarget || selected);
    const businessObject = element && element.businessObject;

    if (businessObject && businessObject.hostGeneric && this._hydrated) {
      this._showGenericInGrid(element);
      return;
    }

    this._showSelectionInGrid(businessObject && businessObject.hostKey);
  }

  /** Shows the selected object, read-only, in the property grid. */
  private _showSelectionInGrid(cle: string | undefined): void {
    if (!this._grid) {
      return;
    }

    if (!cle || !this._hydrated) {
      this._grid.clear();
      return;
    }

    const objet = this._liveObject(cle);

    if (!objet) {
      this._grid.clear();
      return;
    }

    const schemas = schemasOf(this._hydrated);
    const schema = schemas.get(objet.type);

    const archimateType = schema
      ? schema[ 'x-archimate' ]
      : objet.type;

    this._grid.showReadOnly(objet, schema, archimateType);
  }

  /**
   * Shows a generic element or a link drawn only in the panel, with its
   * action: attach the element to an object, associate the link with a
   * relation (both ends must be objects). No action in read-only mode.
   */
  private _showGenericInGrid(element: any): void {
    const businessObject = element.businessObject;
    const generique = businessObject.hostGeneric as Generic;
    const isLink = !!element.waypoints;
    const concept = isLink ? businessObject.relationshipRef : businessObject.elementRef;
    const schema = schemasOf(this._hydrated!).get(generique.type);

    const report = (promise: Promise<unknown>) => {
      promise.catch((error: Error) => {
        this._toolbox?.showError(String(error.message || error));
      });
    };

    const actions: GenericAction[] = [];

    if (!this._readOnly && isLink) {
      const ends = [ element.source, element.target ]
        .every((shape: any) => shape && shape.businessObject && shape.businessObject.hostKey);
      const delegate = !!(this._delegates.connect || this._delegates.allowedRelations);

      actions.push({
        libelle: 'Associer à une relation',
        disabled: !ends || !delegate,
        raison: !ends
          ? 'les deux extrémités du lien doivent être des objets de l\'hôte'
          : (!delegate ? 'l\'hôte ne fournit pas le choix des relations' : undefined),
        onClick: () => report(this.associateLink(businessObject.hostConnexionId))
      });
    } else if (!this._readOnly) {
      const delegate = !!this._delegates.attach;

      actions.push({
        libelle: 'Rattacher à un objet',
        disabled: !delegate,
        raison: delegate ? undefined : 'l\'hôte ne fournit pas le choix d\'un objet',
        onClick: () => report(this.attachGeneric(businessObject.hostNodeId))
      });
    }

    this._grid!.showGeneric({
      nature: isLink ? 'Lien dessiné seulement' : 'Élément générique (maquette)',
      type: (schema && schema.title) || generique.type,
      archimate: generique.archimate,
      nom: (concept && concept.name) || undefined,
      source: isLink ? this._nameOfShape(element.source) : undefined,
      cible: isLink ? this._nameOfShape(element.target) : undefined,
      actions
    });
  }

  /** The drawn name of a node, its key, or its type for a nameless generic. */
  private _nameOfShape(shape: any): string {
    const businessObject = (shape && shape.businessObject) || {};

    return (shape && shape.name) || businessObject.hostKey ||
      (businessObject.hostGeneric && businessObject.hostGeneric.type) || '';
  }

  /** One end of a link, as `allowedGenericRelations` receives it. */
  private _linkEndOf(shape: any): LinkEnd {
    const businessObject = shape.businessObject;

    if (businessObject.hostGeneric) {
      return {
        type: businessObject.hostGeneric.type,
        archimate: businessObject.hostGeneric.archimate
      };
    }

    const objet = this._liveObject(businessObject.hostKey);

    return {
      type: objet ? objet.type : '',
      archimate: shape.type,
      cle: businessObject.hostKey
    };
  }

  /** The node or connection of the displayed view with this view id. */
  private _viewElementOf(id: string, connection: boolean): any {
    const registry = this._viewer.get('elementRegistry');

    return registry.getAll().find((element: any) => {
      const businessObject = element.businessObject;

      if (!businessObject || element.labelTarget) {
        return false;
      }

      return connection
        ? !!element.waypoints && businessObject.hostConnexionId === id
        : !element.waypoints && businessObject.hostNodeId === id;
    }) || null;
  }

  /**
   * Shows the panel (even collapsed) while a form waits for the user,
   * and puts it back as it was once the form is done.
   */
  private _openGridForm(open: (done: () => void) => void): Promise<void> {
    const masque = this._grid!.isCollapsed();

    if (masque) {
      this._grid!.setCollapsed(false);
    }

    return new Promise((resolve) => {
      open(() => {
        if (masque) {
          this._grid!.setCollapsed(true);
        }

        resolve();
      });
    });
  }

  /**
   * Connects two placed nodes with a NEW relation: asks the host,
   * once, which relation types are allowed between the two objects;
   * refuses the link (naming both objects) when the host returns
   * none; otherwise the relation is filled in the property grid and
   * only added once the grid is valid. It goes to the
   * `nouvellesRelations` output — the host creates the file.
   *
   * When one end is a generic element, the link is drawn only: a
   * relation type among those `allowedGenericRelations` gives, and an
   * optional label; nothing goes to the host.
   */
  async connectNodes(source: any, target: any): Promise<void> {
    if (!this._hydrated || !this._currentVue || !this._built) {
      throw new Error('aucun modèle chargé');
    }

    const registry = this._viewer.get('elementRegistry');

    const sourceShape = typeof source === 'string' ? registry.get(source) : source;
    const targetShape = typeof target === 'string' ? registry.get(target) : target;

    const sourceObject = sourceShape?.businessObject || {};
    const targetObject = targetShape?.businessObject || {};

    const linkable = (businessObject: any) =>
      !!(businessObject.hostKey || businessObject.hostGeneric) &&
      businessObject.hostConnexionId === undefined;

    if (!linkable(sourceObject) || !linkable(targetObject)) {
      this._toolbox?.showError(
        'seuls des objets de l\'hôte ou des éléments génériques peuvent être reliés');
      return;
    }

    if (sourceObject.hostGeneric || targetObject.hostGeneric) {
      return this._connectGeneric(sourceShape, targetShape);
    }

    return this._connectObjects(sourceShape, targetShape, null);
  }

  /**
   * Links two objects with a relation (the connect delegate, or the new
   * relation form). `replacing` is a link drawn only between them: it
   * gives way to the relation, in the same undo step.
   */
  private async _connectObjects(
      sourceShape: any,
      targetShape: any,
      replacing: any
  ): Promise<void> {

    const cleSource: string = sourceShape.businessObject.hostKey;
    const cleCible: string = targetShape.businessObject.hostKey;

    // the host can take the whole gesture: no internal panel at all
    if (this._delegates.connect) {
      return this._connectViaDelegate(sourceShape, targetShape, replacing);
    }

    if (!this._delegates.allowedRelations) {
      this._toolbox?.showError(
        'aucun délégué des relations permises n\'est fourni par l\'hôte');
      return;
    }

    const typesPermis = await this._delegates.allowedRelations(cleSource, cleCible);

    const nomSource = sourceShape.name || cleSource;
    const nomCible = targetShape.name || cleCible;

    if (!typesPermis || !typesPermis.length) {
      this._toolbox?.showError(
        `aucune relation n'est autorisée entre « ${ nomSource } » et « ${ nomCible } »`);
      return;
    }

    return this._openGridForm((done) => {
      this._grid!.openNewRelation({
        cleSource,
        cleCible,
        nomSource,
        nomCible,
        typesPermis,
        onValidate: (objet) => {
          this._addNewRelation(objet, typesPermis, sourceShape, targetShape, replacing);
          done();
        },
        onCancel: done
      });
    });
  }

  /**
   * Draws a link drawn only, at least one end being a generic element:
   * the host gives the allowed relation types from the types of the two
   * ends (and the key of an end that is an object); the type and an
   * optional label are chosen in the panel.
   */
  private async _connectGeneric(sourceShape: any, targetShape: any): Promise<void> {
    if (!this._delegates.allowedGenericRelations) {
      this._toolbox?.showError(
        'aucun délégué des relations des éléments génériques n\'est fourni par l\'hôte');
      return;
    }

    const nomSource = this._nameOfShape(sourceShape);
    const nomCible = this._nameOfShape(targetShape);

    const typesPermis = await this._delegates.allowedGenericRelations(
      this._linkEndOf(sourceShape), this._linkEndOf(targetShape));

    if (!typesPermis || !typesPermis.length) {
      this._toolbox?.showError(
        `aucune relation n'est autorisée entre « ${ nomSource } » et « ${ nomCible } »`);
      return;
    }

    return this._openGridForm((done) => {
      this._grid!.openGenericLink({
        nomSource,
        nomCible,
        typesPermis,
        onValidate: (choice: GenericLinkChoice) => {
          this._drawGenericLink(sourceShape, targetShape, choice);
          done();
        },
        onCancel: done
      });
    });
  }

  /** Draws the link drawn only and its label, as one undo step. */
  private _drawGenericLink(sourceShape: any, targetShape: any, generique: Generic): void {
    const context = this._placementContext();
    let connection: any;

    runGrouped(this._viewer.get('commandStack'), () => {
      connection = placeGenericLink(context, sourceShape, targetShape, generique);
      this._addLabelsTo(connection);
    });

    this._viewer.get('selection').select(connection);
  }

  /**
   * « Rattacher à un objet »: the host chooses the object of a generic
   * element (its `attach` delegate, its own dialog) and returns it like
   * a drop. The object takes the place of the generic element — same
   * node, place and size; its links and nested elements stay — in one
   * undo step. `nodeId` is the view id of the node (`viewElementId` of
   * the selection). Resolves to false when the host cancelled.
   */
  async attachGeneric(nodeId: string): Promise<boolean> {
    if (this._readOnly) {
      throw new Error('rattachement impossible en lecture seule');
    }

    if (!this._hydrated || !this._built || !this._currentVue) {
      throw new Error('aucun modèle chargé');
    }

    const shape = this._viewElementOf(nodeId, false);

    if (!shape || !shape.businessObject.hostGeneric) {
      throw new Error(`« ${ nodeId } » n'est pas un élément générique de la vue affichée`);
    }

    if (!this._delegates.attach) {
      throw new Error('aucun délégué attach n\'est fourni par l\'hôte');
    }

    const businessObject = shape.businessObject;
    const generique: Generic = { ...businessObject.hostGeneric };
    const nom = businessObject.elementRef && businessObject.elementRef.name;

    if (nom) {
      generique.nom = nom;
    }

    this._toolbox?.setBusy(true);

    try {
      const result = await this._delegates.attach(generique, this._toolboxContext());

      if (!result) {
        return false; // the host cancelled: nothing changes
      }

      // the drawing may have changed while the host asked (undo, removal)
      if (this._viewElementOf(nodeId, false) !== shape || !businessObject.hostGeneric) {
        throw new Error('l\'élément générique a changé pendant le choix : rattachement abandonné');
      }

      if (!result.objet || !result.objet.data) {
        throw new Error('le délégué attach a rendu un résultat sans objet');
      }

      absorbDropResult(this._hydrated, result);

      // refused before anything changes (another ArchiMate type...)
      const { changes, elements } =
        attachChanges(this._placementContext(), shape, result.objet.data);

      swapFields(this._viewer.get('commandStack'), changes, elements);

      this._toolbox?.clearError();

      return true;
    } finally {
      this._toolbox?.setBusy(false);
    }
  }

  /**
   * « Associer à une relation »: a link drawn only between two objects
   * becomes a relation, chosen like a new link (the connect delegate,
   * or the new relation form). The relation takes its place and its
   * path, in one undo step. `connectionId` is the view id of the link
   * (`viewElementId` of the selection).
   */
  async associateLink(connectionId: string): Promise<void> {
    if (this._readOnly) {
      throw new Error('association impossible en lecture seule');
    }

    if (!this._hydrated || !this._built || !this._currentVue) {
      throw new Error('aucun modèle chargé');
    }

    const connection = this._viewElementOf(connectionId, true);

    if (!connection || !connection.businessObject.hostGeneric) {
      throw new Error(`« ${ connectionId } » n'est pas un lien dessiné de la vue affichée`);
    }

    const ends = [ connection.source, connection.target ];

    if (!ends.every((shape: any) => shape && shape.businessObject.hostKey)) {
      throw new Error(
        'les deux extrémités du lien doivent être des objets de l\'hôte pour l\'associer à une relation');
    }

    return this._connectObjects(connection.source, connection.target, connection);
  }

  /**
   * The path a relation placed in place of a link drawn only takes: the
   * link's own, reversed when the relation goes the other way.
   */
  private _replacedPath(
      replacing: { waypoints: { x: number, y: number }[], source: any },
      sourceShape: any
  ): { x: number, y: number }[] {
    const points = replacing.waypoints.map((point) => ({ x: point.x, y: point.y }));

    return replacing.source === sourceShape ? points : points.reverse();
  }

  /**
   * Connect gesture handed to the host: it returns the relations to
   * place (existing or new), the component places each one in the
   * direction its own source / cible give, without opening any panel.
   * It can return a link drawn only instead (`generique`): drawn from
   * the source to the target of the gesture, when its ArchiMate type is
   * allowed between the two ends.
   */
  private async _connectViaDelegate(
      sourceShape: any,
      targetShape: any,
      replacing: any
  ): Promise<void> {

    const cleSource: string = sourceShape.businessObject.hostKey;
    const cleCible: string = targetShape.businessObject.hostKey;

    let failure: string | null = null;

    this._toolbox?.setBusy(true);

    try {
      const result = await this._delegates.connect!(cleSource, cleCible);

      if (!result) {
        return; // the host cancelled: nothing placed, no event
      }

      const relations = Array.isArray(result.relations) ? result.relations : [];

      if (result.generique !== undefined && result.generique !== null) {
        if (relations.length) {
          console.warn('urban-archimate : le délégué connect a rendu à la fois des ' +
            'relations et un lien dessiné seulement (generique) : rien n\'est posé');
          return;
        }

        if (replacing) {
          console.warn('urban-archimate : « Associer à une relation » attend des ' +
            'relations, le délégué connect a rendu un lien dessiné seulement : rien n\'est posé');
          return;
        }

        this._absorbConnectTypes(result);
        this._drawDelegatedLink(sourceShape, targetShape, result.generique);
        this._toolbox?.clearError();
        return;
      }

      if (!relations.length) {
        if (!Array.isArray(result.relations)) {
          console.warn('urban-archimate : le délégué connect n\'a rendu ni relations ' +
            'ni lien dessiné seulement (generique) : rien n\'est posé');
        }

        return; // the host cancelled: nothing placed, no event
      }

      const context = this._placementContext();
      const registry = this._viewer.get('elementRegistry');

      // everything is checked before the first change: the placing
      // below is one undo step and cannot stop half way
      for (const ref of relations) {
        const objet = ref.data;

        if (!objet || !objet.cle || !objet.source || !objet.cible) {
          throw new PlacementError(
            'le délégué connect a rendu une relation sans clé, source ou cible');
        }

        for (const [ extremite, role ] of
          [ [ objet.source, 'source' ], [ objet.cible, 'cible' ] ] as const) {
          if (!findNodeOfKey(context.view, extremite)) {
            throw new PlacementError(
              `la relation « ${ objet.cle } » ne peut pas être posée : ` +
              `sa ${ role } « ${ extremite } » n'est pas dans la vue`);
          }
        }
      }

      if (replacing && registry.get(replacing.id) !== replacing) {
        throw new PlacementError(
          'le lien dessiné a changé pendant le choix : association abandonnée');
      }

      this._absorbConnectTypes(result);

      runGrouped(this._viewer.get('commandStack'), () => {

        // the first relation placed takes the place and the path of the
        // link it replaces (kept before the removal clears its ends)
        let replaced = replacing
          ? { waypoints: replacing.waypoints, source: replacing.source, target: replacing.target }
          : null;

        if (replacing) {
          this._viewer.get('modeling').removeConnection(replacing);
        }

        for (const ref of relations) {
          const objet = ref.data;

          // a relation already placed between these nodes is not duplicated
          const dejaPosee = registry.getAll().some((element: any) =>
            element.waypoints &&
            element.businessObject &&
            element.businessObject.hostKey === objet.cle);

          if (dejaPosee) {
            continue;
          }

          if (ref.chemin) {
            // existing relation of the host space: absorbed like a drop
            const documents = this._hydrated!.documents ||
              (this._hydrated!.documents = []);

            if (!documents.some((doc) => doc.data.cle === objet.cle)) {
              documents.push(ref as { chemin: string, data: CartographyObject });
            }
          } else {
            // new relation, not written by the host yet: it comes out
            // in nouvellesRelations at save time
            this._newRelationships.push(objet);
          }

          let waypoints: { x: number, y: number }[] | undefined;

          if (replaced) {
            const source = registry.get(findNodeOfKey(context.view, objet.source!).id);
            const target = registry.get(findNodeOfKey(context.view, objet.cible!).id);

            // the path only fits when the relation joins the same nodes
            if ((source === replaced.source && target === replaced.target) ||
                (source === replaced.target && target === replaced.source)) {
              waypoints = this._replacedPath(replaced, source);
            }

            replaced = null;
          }

          this._addLabelsTo(placeExistingRelation(context, objet, waypoints));
        }
      });

      this._toolbox?.clearError();
    } catch (error) {
      failure = String((error as Error).message || error);
    } finally {
      // the busy state clears the status line: the message comes after
      this._toolbox?.setBusy(false);

      if (failure !== null) {
        this._toolbox?.showError(failure);
      }
    }
  }

  /** Relation types (schemas, rule blocks) the component does not know yet. */
  private _absorbConnectTypes(result: ConnectResult): void {
    for (const schema of result.schemasType || []) {
      const types = this._hydrated!.types || (this._hydrated!.types = []);

      if (!types.some((type) => type.chemin === schema.chemin)) {
        types.push(schema);
      }
    }

    for (const bloc of result.regles || []) {
      const rules = this._hydrated!.regles.data;
      const blocks = rules.relationships || (rules.relationships = []);

      if (bloc.type && !blocks.some((autre) => autre.type === bloc.type)) {
        blocks.push(bloc);
      }
    }
  }

  /**
   * The link drawn only the connect delegate returned: checked (a host
   * type, an ArchiMate relationship allowed from the source to the
   * target of the gesture), then drawn like the links of the generic
   * elements — one undo step, selected, never in the new relations.
   */
  private _drawDelegatedLink(sourceShape: any, targetShape: any, generique: Generic): void {
    if (!generique || typeof generique !== 'object' ||
        typeof generique.type !== 'string' || !generique.type ||
        typeof generique.archimate !== 'string' || !generique.archimate ||
        (generique.nom !== undefined && typeof generique.nom !== 'string')) {
      throw new PlacementError('le délégué connect a rendu un lien dessiné seulement ' +
        'sans type de l\'hôte ou sans type ArchiMate');
    }

    if (!this._viewElementOf(sourceShape.businessObject.hostNodeId, false) ||
        !this._viewElementOf(targetShape.businessObject.hostNodeId, false)) {
      throw new PlacementError(
        'un des deux objets a quitté la vue pendant le choix : lien abandonné');
    }

    if (!getRelationshipsAllowed(sourceShape.type, targetShape.type)
      .includes(generique.archimate)) {
      throw new PlacementError(
        `aucune relation « ${ generique.archimate } » n'est autorisée entre ` +
        `« ${ this._nameOfShape(sourceShape) } » et « ${ this._nameOfShape(targetShape) } »`);
    }

    this._drawGenericLink(sourceShape, targetShape, {
      type: generique.type,
      archimate: generique.archimate,
      ...(generique.nom ? { nom: generique.nom } : {})
    });
  }

  private _addNewRelation(
      objet: CartographyObject,
      typesPermis: { type: string, archimate: string }[],
      sourceShape: any,
      targetShape: any,
      replacing: any = null
  ): void {

    const allowed = typesPermis.find((type) => type.type === objet.type)!;

    const moddle = this._viewer._moddle;

    // ArchiMate translation of the drawn relation: base attributes are
    // stored with their ArchiMate values, nothing to convert
    const attributes: Record<string, string> = {};
    const proprietes = objet.proprietes || {};

    if (allowed.archimate === 'Access' && proprietes.acces) {
      attributes.accessType = String(proprietes.acces);
    }
    if (allowed.archimate === 'Influence' && proprietes.modificateur) {
      attributes.modifier = String(proprietes.modificateur);
    }
    if (allowed.archimate === 'Association' && proprietes.dirigee) {
      attributes.isDirected = String(proprietes.dirigee);
    }

    const relationship = moddle.create('archimate:Relationship', {
      id: archimateIdOf(objet.cle),
      type: allowed.archimate,
      name: objet.nom,
      source: sourceShape.businessObject.elementRef,
      target: targetShape.businessObject.elementRef,
      ...attributes
    });

    if (this._viewer._elementsById) {
      this._viewer._elementsById[ relationship.id ] = relationship;
    }

    // drawn in the view, derived as retained at save time — but NOT
    // in the documents: the host has not created the file yet
    const hostConnexionId = `C-${ objet.cle }`;

    const modeling = this._viewer.get('modeling');
    const registry = this._viewer.get('elementRegistry');

    // a link drawn only that this relation replaces may have gone
    // while the form was open (undo, removal): nothing to replace then
    const replaced = replacing && registry.get(replacing.id) === replacing
      ? replacing
      : null;

    // known before its labels are made (they read its live data); it
    // only leaves with the save while its connection exists
    this._newRelationships.push(objet);

    // the relation and its labels (and the removal of the link it
    // replaces) are one undo step
    runGrouped(this._viewer.get('commandStack'), () => {
      let waypoints: { x: number, y: number }[] | undefined;

      if (replaced) {
        waypoints = this._replacedPath(replaced, sourceShape);
        modeling.removeConnection(replaced);
      }

      const connection = modeling.connect(sourceShape, targetShape, {
        type: allowed.archimate,
        relationshipRef: relationship,
        ...(waypoints ? { waypoints } : {})
      });

      connection.businessObject.hostConnexionId = hostConnexionId;
      connection.businessObject.hostKey = objet.cle;

      relationship.name = objet.nom;
      Object.assign(relationship, attributes);

      this._addLabelsTo(connection);
    });
  }

  /** The floating zoom controls at the bottom right of the drawing. */
  private _buildZoomBar(): void {
    const canvas = this._viewer.get('canvas');

    const bar = document.createElement('div');
    bar.className = 'ua-zoom';

    const clamp = (niveau: number) => Math.min(4, Math.max(0.2, niveau));

    const bouton = (libelle: string, title: string, action: () => void) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'ua-zoom-bouton';
      button.title = title;
      button.textContent = libelle;
      button.addEventListener('click', action);
      bar.appendChild(button);
    };

    bouton('−', 'Zoom arrière',
      () => canvas.zoom(clamp(canvas.zoom() / 1.25), 'auto'));

    const niveau = document.createElement('button');
    niveau.type = 'button';
    niveau.className = 'ua-zoom-bouton ua-zoom-niveau';
    niveau.title = 'Revenir à 100 %';
    niveau.textContent = '100 %';
    niveau.addEventListener('click', () => canvas.zoom(1, 'auto'));
    bar.appendChild(niveau);

    bouton('+', 'Zoom avant',
      () => canvas.zoom(clamp(canvas.zoom() * 1.25), 'auto'));
    bouton('⤢', 'Centrer le diagramme à un zoom lisible', () => this.fit());

    this._viewer.get('eventBus').on('canvas.viewbox.changed', (event: any) => {
      const scale = (event.viewbox && event.viewbox.scale) || canvas.zoom();
      niveau.textContent = `${ Math.round(scale * 100) } %`;
    });

    this._canvasHost.appendChild(bar);
  }

  private _placementContext(): PlacementContext {
    if (!this._hydrated || !this._built || !this._currentVue) {
      throw new Error('aucun modèle chargé');
    }

    return {
      viewer: this._viewer,
      hydrated: this._hydrated,
      vue: this._currentVue,
      view: this._built.viewsByVueId.get(this._currentVue.id)
    };
  }

  private _diagramPositionOf(
      event: { clientX: number, clientY: number }
  ): { x: number, y: number } {
    const canvas = this._viewer.get('canvas');
    const viewbox = canvas.viewbox();
    const rect = this._canvasHost.getBoundingClientRect();

    return {
      x: viewbox.x + (event.clientX - rect.left) / viewbox.scale,
      y: viewbox.y + (event.clientY - rect.top) / viewbox.scale
    };
  }

  private async _onCanvasClick(event: MouseEvent): Promise<void> {
    if (!this._armedTool) {
      return;
    }

    await this._placeTool(this._armedTool, event);
  }

  private async _placeTool(
      tool: ArmedTool,
      point: { clientX: number, clientY: number }
  ): Promise<void> {

    if (this._placing || !this._hydrated) {
      return;
    }

    const position = this._diagramPositionOf(point);
    const context = this._placementContext();

    this._placing = true;

    try {
      if (tool.kind === 'note') {
        placeNote(context, position);
      } else if (tool.kind === 'cadre') {
        placeFrame(context, position);
      } else if (tool.kind === 'generic') {
        // generic element (mock-up): no delegate, no object
        placeGeneric(context, position, {
          ...tool.generique!,
          nom: tool.libelle || ''
        });
      } else {
        // host tool: ask the host, once, with the key — and wait
        if (!this._delegates.drop) {
          throw new PlacementError('aucun délégué de pose n\'est fourni par l\'hôte');
        }

        this._toolbox?.setBusy(true);

        const result = await this._delegates.drop(tool.cle!);
        const objet = result.objet.data;

        if (objet.source && objet.cible) {
          // an existing relation is only placeable when both of its
          // ends are already in the view: check before touching the model
          for (const [ extremite, role ] of
            [ [ objet.source, 'source' ], [ objet.cible, 'cible' ] ] as const) {
            if (!findNodeOfKey(context.view, extremite)) {
              throw new PlacementError(
                `la relation « ${ objet.cle } » ne peut pas être posée : ` +
                `sa ${ role } « ${ extremite } » n'est pas dans la vue`);
            }
          }

          absorbDropResult(this._hydrated, result);
          this._addLabelsTo(placeExistingRelation(context, objet));
        } else {
          absorbDropResult(this._hydrated, result);
          placeElement(context, objet, position);
        }
      }

      this._toolbox?.setBusy(false);
      this._toolbox?.clearError();
    } catch (error) {
      // nothing was placed: show the message
      this._toolbox?.setBusy(false);
      this._toolbox?.showError(String((error as Error).message || error));
    } finally {
      this._placing = false;
      this._toolbox?.disarm();
      this._armedTool = null;
      this._canvasHost.style.cursor = '';
    }
  }

  /**
   * Replaces the data of an already-loaded object with the version
   * the host sends, and refreshes the drawing at once — no reload,
   * no `changed` event (the object belongs to the host), the saved
   * model and graphics stay identical. Works in read-only mode too.
   *
   * Refuses, naming the key: an unknown key, a changed `type`, the
   * changed ends of a relationship, an invalid object, or an update
   * whose rules resolve to another ArchiMate type (reload instead).
   */
  updateObject(objet: CartographyObject): void {
    if (!this._hydrated || !this._built) {
      throw new Error('aucun modèle chargé');
    }

    if (!objet || typeof objet.cle !== 'string' ||
        !OBJECT_KEY_PATTERN.test(objet.cle)) {
      throw new Error(
        `mise à jour refusée : clé absente ou mal formée (« ${
          objet && objet.cle } »)`);
    }

    if (typeof objet.type !== 'string' || !objet.type) {
      throw new Error(
        `la mise à jour de « ${ objet.cle } » ne porte pas de type`);
    }

    const document = (this._hydrated.documents || [])
      .find((doc) => doc.data && doc.data.cle === objet.cle);

    if (!document) {
      throw new Error(
        `la clé « ${ objet.cle } » est inconnue du modèle chargé`);
    }

    const ancien = document.data;

    if (objet.type !== ancien.type) {
      throw new Error(
        `le type de « ${ objet.cle } » est figé : « ${ ancien.type } » ` +
        `ne peut pas devenir « ${ objet.type } »`);
    }

    const isRelationship = !!(ancien.source && ancien.cible);

    if (isRelationship) {
      if (objet.source !== ancien.source || objet.cible !== ancien.cible) {
        throw new Error(
          `les extrémités de la relation « ${ objet.cle } » sont figées : ` +
          'rebrancher une relation n\'est pas une mise à jour de données');
      }
    } else if (objet.source || objet.cible) {
      throw new Error(
        `« ${ objet.cle } » est un élément : il ne porte ni source ni cible`);
    }

    // translate the new data through the same rules as the load;
    // the engine refuses an object without an applicable block
    const index = indexRules(this._hydrated.regles.data);
    const schemas = schemasOf(this._hydrated);
    const traduit = translateObject(objet, isRelationship, index, schemas);
    const avant = translateObject(ancien, isRelationship, index, schemas);

    const concept = this._built.elementsById[ archimateIdOf(objet.cle) ];

    if (!concept) {
      throw new Error(
        `la clé « ${ objet.cle } » est inconnue du modèle chargé`);
    }

    if (traduit.archimateType !== concept.type) {
      throw new Error(
        `la mise à jour de « ${ objet.cle } » change son type ArchiMate ` +
        `(« ${ concept.type } » → « ${ traduit.archimateType } ») : ` +
        'rechargez le modèle pour ce changement');
    }

    // from here on, nothing can refuse: apply
    document.data = objet;

    concept.name = traduit.name;
    concept.documentation = traduit.documentation;

    if (isRelationship) {
      // attributes the old data carried but the new one dropped go away
      for (const attribut of Object.keys(avant.attributes)) {
        if (!(attribut in traduit.attributes)) {
          concept[ attribut ] = undefined;
        }
      }
      for (const [ attribut, valeur ] of Object.entries(traduit.attributes)) {
        concept[ attribut ] = valeur;
      }
    }

    // refresh every node, connection and label of the current view
    // that places this object (other views rebuild when opened)
    const registry = this._viewer.get('elementRegistry');
    const graphicsFactory = this._viewer.get('graphicsFactory');

    const placesConcept = (element: any) => {
      const porteur = element.labelTarget || element;
      const businessObject = porteur.businessObject || {};

      return businessObject.elementRef === concept ||
        businessObject.relationshipRef === concept;
    };

    const etiquettes = isRelationship
      ? resolveLabels(objet, schemas.get(objet.type), traduit.name,
        (original) => this._nameIn(objet.cle, original))
      : null;

    const textRenderer = this._viewer.get('textRenderer', false);

    for (const element of registry.getAll()) {
      if (!placesConcept(element)) {
        continue;
      }

      if (element.labelTarget && element.uaRang !== undefined) {
        // a configured connection label: its own value, recomputed
        // (in the displayed culture when it shows the name)
        const etiquette = etiquettes && etiquettes[ element.uaRang ];

        if (etiquette) {
          Object.assign(element, cultureProps(etiquette));
        }

        relabel(textRenderer, element,
          etiquette ? etiquette.texte : '', !!etiquette?.nonTraduit);
      } else if (!element.waypoints) {
        const name = this._nameIn(objet.cle, traduit.name || '');

        element.name = name.texte;
        element.uaNonTraduit = name.nonTraduit;
      } else {
        element.name = traduit.name;
      }

      const gfx = registry.getGraphics(element);

      if (gfx) {
        graphicsFactory.update(
          element.waypoints ? 'connection' : 'shape', element, gfx);
      }
    }

    // a selected object shown in the built-in panel follows
    const selection = this._viewer.get('selection', false);
    const selected = selection && selection.get()[ 0 ];

    if (selected && selected.businessObject &&
        selected.businessObject.hostKey === objet.cle) {
      this._showSelectionInGrid(objet.cle);
    }
  }

  // ---------------------------------------------------------------------------
  // Cultures: API for the host (ticket 131fe275)
  // ---------------------------------------------------------------------------

  /** The cultures of the model, in their order ([] without any). */
  getCultures(): CultureCode[] {
    return [ ...(this._hydrated?.cultures || []) ];
  }

  /**
   * Sets the cultures of the model (BCP 47 codes, in the host's order).
   * A culture taken out loses its labels; when it was the displayed
   * one, the drawing goes back to the original labels. Emits
   * `culture-change` and `changed` (scope `model`); nothing when the
   * list is the same.
   */
  setCultures(cultures: CultureCode[]): void {
    const hydrated = this._cultureModel('setCultures', true);
    const list = checkCultureList(cultures);
    const before = hydrated.cultures || [];

    if (list.length === before.length && list.every((code, index) => code === before[ index ])) {
      return;
    }

    const displayedBefore = displayedCulture(hydrated);

    hydrated.cultures = list;

    for (const culture of Object.keys(hydrated.libelles || {})) {
      if (!list.includes(culture)) {
        delete hydrated.libelles![ culture ];
      }
    }

    if (hydrated.culture_affichee !== undefined && !list.includes(hydrated.culture_affichee)) {
      delete hydrated.culture_affichee;
    }

    if (displayedCulture(hydrated) !== displayedBefore) {
      this._redrawNames();
    }

    this._emitCultureChange();
    this._emit('changed', { scope: 'model' });
  }

  /** The culture the drawing shows, or null: the original labels. */
  getDisplayedCulture(): CultureCode | null {
    return this._hydrated ? displayedCulture(this._hydrated) : null;
  }

  /** Whether the « non traduit » mark is drawn (true by default). */
  getUntranslatedMark(): boolean {
    return this._untranslatedMark;
  }

  /**
   * Shows or hides the « non traduit » mark (italics and ring) of the
   * names drawn in their original text: useful to the translator in
   * the editor, not to a reader. Redrawn in place, no reload, no
   * event; the text stays the original one. The exports never show
   * it. Independent of read-only mode.
   */
  setUntranslatedMark(visible: boolean): void {
    const value = !!visible;

    if (value === this._untranslatedMark) {
      return;
    }

    this._untranslatedMark = value;

    if (this._hydrated) {
      this._redrawNames();
    }
  }

  /**
   * Shows the drawing in one of the cultures of the model, or in the
   * original labels (null): redrawn in place, no reload, the geometry
   * does not change. Allowed in read-only mode, to read a diagram in
   * another language: `culture-change` only. In edit mode the choice
   * is saved: `changed` (scope `model`) too.
   */
  setDisplayedCulture(culture: CultureCode | null): void {
    const hydrated = this._cultureModel('setDisplayedCulture', false);

    const target = culture === null
      ? null
      : checkKnownCulture(hydrated, culture, 'setDisplayedCulture');

    if (target === displayedCulture(hydrated) &&
        (hydrated.culture_affichee ?? null) === target) {
      return;
    }

    if (target === null) {
      delete hydrated.culture_affichee;
    } else {
      hydrated.culture_affichee = target;
    }

    this._redrawNames();
    this._emitCultureChange();

    if (!this._readOnly) {
      this._emit('changed', { scope: 'model' });
    }
  }

  /**
   * Sets the label of an object (element or relation) in one of the
   * cultures; null or an empty text removes it. The label holds for
   * the model, wherever the object is placed. Emits `changed` (scope
   * `model`); nothing when the label is the same.
   */
  setLabel(culture: CultureCode, cle: ObjectKey, texte: string | null): void {
    const hydrated = this._cultureModel('setLabel', true);
    const code = checkKnownCulture(hydrated, culture, 'setLabel');

    if (typeof cle !== 'string' || !this._liveObject(cle)) {
      throw new CultureError('objet-inconnu',
        `setLabel : « ${ String(cle) } » n'est ni un élément ni une relation du modèle`);
    }

    if (texte !== null && texte !== undefined && typeof texte !== 'string') {
      throw new CultureError('libelle-invalide',
        'setLabel : le libellé doit être un texte, ou null pour le retirer');
    }

    const value = typeof texte === 'string' && texte.trim() ? texte.trim() : null;
    const current = hydrated.libelles?.[ code ]?.[ cle ];

    if ((current ?? null) === value) {
      return;
    }

    const libelles = hydrated.libelles || (hydrated.libelles = {});
    const ofCulture = libelles[ code ] || (libelles[ code ] = {});

    if (value === null) {
      delete ofCulture[ cle ];
    } else {
      ofCulture[ cle ] = value;
    }

    if (displayedCulture(hydrated) === code) {
      this._redrawNames();
    }

    this._emit('changed', { scope: 'model' });
  }

  /**
   * The labels of an object, by culture, in the order of the cultures
   * (for the host's property grid, at selection).
   */
  getLabels(cle: ObjectKey): Record<CultureCode, string> {
    return this._hydrated ? labelsOf(this._hydrated, cle) : {};
  }

  /**
   * How many labels of a culture `save()` writes: what taking that
   * culture out would remove (for the host's confirmation).
   */
  countLabels(culture: CultureCode): number {
    const hydrated = this._cultureModel('countLabels', false);
    const code = checkKnownCulture(hydrated, culture, 'countLabels');

    return Object.keys(this.save().modele.libelles?.[ code ] || {}).length;
  }

  /** The loaded model, for a culture call (refused without, or read-only for a change). */
  private _cultureModel(call: string, change: boolean): HydratedModel {
    if (!this._hydrated || !this._built) {
      throw new CultureError('aucun-modele', `${ call } : aucun modèle chargé`);
    }

    if (change && this._readOnly) {
      throw new CultureError('lecture-seule', `${ call } : impossible en lecture seule`);
    }

    return this._hydrated;
  }

  private _emitCultureChange(): void {
    this._emit('culture-change', {
      cultures: this.getCultures(),
      culture_affichee: this.getDisplayedCulture()
    });
  }

  // ---------------------------------------------------------------------------
  // Objects in error (ticket 71254f85)
  // ---------------------------------------------------------------------------

  /** The objects the host reports in error, as it gave them. */
  getObjectsInError(): ObjectKey[] {
    return [ ...this._objectsInError ];
  }

  /**
   * Reports the objects in error (elements or relationships, by key):
   * replaces the list. Their name is drawn in the error color of the
   * theme (`--ua-notation-erreur`) — the block, the line and the other
   * labels do not change —, on screen and in the image exports. A
   * display state of the host: never saved by `save()`, no `changed`,
   * kept across loads, allowed in read-only mode. A key unknown to the
   * model is ignored.
   */
  setObjectsInError(cles: ObjectKey[]): void {
    const next = new Set(checkObjectsInError(cles));

    if (next.size === this._objectsInError.size &&
        [ ...next ].every((cle) => this._objectsInError.has(cle))) {
      return;
    }

    this._objectsInError = next;

    if (this._hydrated) {
      this._redrawNames();
    }
  }

  // ---------------------------------------------------------------------------
  // Style of the relationships (ticket 6c568034)
  // ---------------------------------------------------------------------------

  /** The line style by relationship type of the host, as kept. */
  getRelationStyles(): Record<string, RelationStyle> {
    return copyRelationStyles(this._relationStyles);
  }

  /**
   * Imposes the line of the relationships by type OF THE HOST (the
   * `type` of the relationship object, or of a link drawn only):
   * pattern, color, width. Replaces every style; `{}` goes back to the
   * notation. A missing field keeps the notation's; the arrowheads take
   * the color, never another shape. A wrong field is dropped with a
   * warning in the console (see `checkRelationStyles`). Redrawn in
   * place, in the image exports too; never saved, no event, allowed in
   * read-only mode, kept across loads.
   */
  setRelationStyles(styles: Record<string, RelationStyle>): void {
    this._relationStyles = checkRelationStyles(styles);

    if (this._hydrated) {
      this._redrawRelations();
    }
  }

  /**
   * The style the host imposes on a drawn relationship, by its type of
   * the host: the type of its object, or of a link drawn only. Null
   * without one (the notation).
   */
  private _relationStyleOf(connection: any): RelationStyle | null {
    const businessObject = connection?.businessObject;

    if (!businessObject || !Object.keys(this._relationStyles).length) {
      return null;
    }

    const type = businessObject.hostGeneric
      ? businessObject.hostGeneric.type
      : this._drawnTypeOf(businessObject.hostKey);

    return (type && this._relationStyles[ type ]) || null;
  }

  /**
   * The type of the host of an object, read in the model being drawn:
   * during an import, the loaded model is not in place yet (and the
   * previous one would answer for a reload).
   */
  private _drawnTypeOf(cle: ObjectKey | undefined): string | undefined {
    if (!cle) {
      return undefined;
    }

    const loaded = (this._drawing?.documents || [])
      .find((doc) => doc.data && doc.data.cle === cle);

    return (loaded?.data || this._newRelationships.find((relation) => relation.cle === cle))
      ?.type;
  }

  /** Redraws the lines of the displayed view (their style changed). */
  private _redrawRelations(): void {
    const registry = this._viewer.get('elementRegistry');

    for (const element of registry.getAll()) {
      if (element.waypoints) {
        this._redrawRelation(element);
      }
    }
  }

  private _redrawRelation(connection: any): void {
    const gfx = this._viewer.get('elementRegistry').getGraphics(connection);

    if (gfx) {
      this._viewer.get('graphicsFactory').update('connection', connection, gfx);
    }
  }

  // ---------------------------------------------------------------------------
  // Background color of the notes (ticket 9efd3582)
  // ---------------------------------------------------------------------------

  /** The palette of the notes: id, name in French and English, hue. */
  getNoteColors(): NoteColor[] {
    return noteColors();
  }

  /**
   * The color of a note of the displayed view, by its node id (the
   * `viewElementId` of the selection event): an id of the palette, or
   * null for the default background. A value the palette does not know
   * is returned as written in the graphics file (and drawn as default).
   */
  getNoteColor(viewElementId: string): string | null {
    const note = this._noteShape('getNoteColor', viewElementId);
    const couleur = note.businessObject.uaNoteColor;

    return typeof couleur === 'string' ? couleur : null;
  }

  /**
   * Colors a note of the displayed view: an id of the palette, or null
   * for the default background (the graphics file then holds no
   * `couleur`, as for a note never colored). One undo step; `changed`
   * (scope `graphics`). Refused in read-only mode, for a node that is
   * not a note, and for an id the palette does not know.
   */
  setNoteColor(viewElementId: string, couleur: string | null): void {
    if (this._hydrated && this._readOnly) {
      throw new NoteColorError('lecture-seule', 'setNoteColor : impossible en lecture seule');
    }

    const note = this._noteShape('setNoteColor', viewElementId);

    if (couleur !== null && !isNoteColor(couleur)) {
      throw new NoteColorError('couleur-inconnue',
        `setNoteColor : « ${ String(couleur) } » n'est pas une couleur de la palette ` +
        `(${ noteColors().map((color) => color.id).join(', ') }), ni null`);
    }

    this._colorNotes([ note ], couleur);
  }

  /** Colors the notes, as one undo step (nothing when none changes). */
  private _colorNotes(notes: any[], couleur: string | null): void {
    const value = couleur === null ? undefined : couleur;
    const changed = notes.filter((note) => note.businessObject.uaNoteColor !== value);

    if (!changed.length) {
      return;
    }

    swapFields(this._viewer.get('commandStack'),
      changed.map((note) => ({ target: note.businessObject, values: { uaNoteColor: value } })),
      changed);
  }

  /** A note of the displayed view, by its node id; refused otherwise. */
  private _noteShape(call: string, viewElementId: string): any {
    if (!this._hydrated || !this._built) {
      throw new NoteColorError('aucun-modele', `${ call } : aucun modèle chargé`);
    }

    const note = this._viewer.get('elementRegistry').find((element: any) =>
      !element.labelTarget && isNote(element) &&
      element.businessObject.hostNodeId === viewElementId);

    if (!note) {
      throw new NoteColorError('note-inconnue',
        `${ call } : « ${ String(viewElementId) } » n'est pas une note de la vue affichée`);
    }

    return note;
  }

  // ---------------------------------------------------------------------------
  // Legend of the model (ticket 2095cf26)
  // ---------------------------------------------------------------------------

  /** The items of the legend, in their order ([] without legend). */
  getLegend(): LegendItem[] {
    return copyItems((this._hydrated && this._hydrated.legende && this._hydrated.legende.items) || []);
  }

  /**
   * Replaces the items of the legend `{ id, libelle, couleur }`, in
   * their order (`[]`: no legend). Ids are unique non-empty texts,
   * labels non-empty texts (never translated), colors '#rrggbb'; a
   * wrong item refuses the whole call. The marks of an item taken out
   * go with it (see `countLegendMarks`). One undo step; `legend-change`
   * and `changed` (scope `model`). Refused in read-only mode.
   */
  setLegend(items: LegendItem[]): void {
    const hydrated = this._legendModel('setLegend', true);
    const checked = checkLegendItems(items);

    if (sameItems((hydrated.legende && hydrated.legende.items) || [], checked)) {
      return;
    }

    const changes: SwapChange[] = [
      { target: hydrated, values: { legende: withItems(hydrated.legende, checked) } }
    ];

    // a generic element keeps the marks of the items still there
    for (const node of this._genericNodes()) {
      const kept = orderedMarks(node.uaLegende, checked);

      if (!sameIds(kept, node.uaLegende)) {
        changes.push({ target: node, values: { uaLegende: kept.length ? kept : undefined } });
      }
    }

    swapLegend(this._viewer.get('commandStack'), changes, 'model');
  }

  /**
   * How many elements an item marks, in every view: what taking it out
   * of the legend (`setLegend`) would unmark. 0 for an unknown id.
   */
  countLegendMarks(id: string): number {
    const hydrated = this._legendModel('countLegendMarks', false);
    const items = (hydrated.legende && hydrated.legende.items) || [];
    const retained = this._retainedElements();

    const marked = Object.entries((hydrated.legende && hydrated.legende.elements) || {})
      .filter(([ cle, ids ]) => retained.has(cle) && orderedMarks(ids, items).includes(id))
      .length;

    const generics = this._genericNodes()
      .filter((node) => orderedMarks(node.uaLegende, items).includes(id))
      .length;

    return marked + generics;
  }

  /**
   * The items marking an element, in the order of the legend: by its
   * key, or `{ viewElementId }` for a generic element of the displayed
   * view. Refused for anything else (a relationship, an unknown key).
   */
  getElementLegend(target: LegendTarget): string[] {
    const hydrated = this._legendModel('getElementLegend', false);
    const items = (hydrated.legende && hydrated.legende.items) || [];
    const resolved = this._legendTarget('getElementLegend', target);

    return orderedMarks(resolved.node
      ? resolved.node.uaLegende
      : hydrated.legende?.elements?.[ resolved.cle! ], items);
  }

  /**
   * Marks an element with items of the legend (ids; `[]` unmarks it):
   * by its key, the mark holds in every view where it is drawn; a
   * generic element (`{ viewElementId }`) carries its own. Kept in the
   * model, never in the data of the object. One undo step;
   * `legend-change` and `changed` (scope `model`). Refused in read-only
   * mode, and for an id that is not an item of the legend.
   */
  setElementLegend(target: LegendTarget, ids: string[]): void {
    const hydrated = this._legendModel('setElementLegend', true);
    const items = (hydrated.legende && hydrated.legende.items) || [];
    const resolved = this._legendTarget('setElementLegend', target);
    const marks = checkMarkIds(ids, items);

    if (resolved.node) {
      if (sameIds(marks, orderedMarks(resolved.node.uaLegende, items))) {
        return;
      }

      swapLegend(this._viewer.get('commandStack'), [
        { target: resolved.node, values: { uaLegende: marks.length ? marks : undefined } }
      ], 'model');

      return;
    }

    const cle = resolved.cle!;

    if (!hydrated.legende ||
        sameIds(marks, orderedMarks(hydrated.legende.elements?.[ cle ], items))) {
      return;
    }

    swapLegend(this._viewer.get('commandStack'), [
      { target: hydrated, values: { legende: withMarks(hydrated.legende, cle, marks) } }
    ], 'model');
  }

  /** Whether the displayed view shows the legend box. */
  isLegendShown(): boolean {
    return this._legendBoxOfView() !== null;
  }

  /**
   * Shows or hides the legend box in the displayed view. Edit mode: its
   * place is saved in the graphics file of the view (`legende: { x, y
   * }`; hidden, `masquee: true` is added and the place is kept), one
   * undo step, `legend-change` and `changed` (scope `graphics`). Shown
   * again, the box comes back to its place; shown for the first time,
   * it goes right of the drawing, at its top (in an empty view: top
   * left of the visible area). The canvas scrolls to it if needed.
   * Read-only mode: display only — never saved, no `changed`. A legend
   * without items draws nothing, shown or not.
   */
  setLegendShown(shown: boolean): void {
    this._legendModel('setLegendShown', false);

    const vueId = this._currentVue!.id;
    const view = this._built!.viewsByVueId.get(vueId);
    const place = this._legendPlaceOfView();

    if (!!shown === (place !== null && !place.masquee)) {
      return;
    }

    const next: LegendPlace = shown
      ? (place ? { x: place.x, y: place.y } : this._newLegendPlace())
      : { x: place!.x, y: place!.y, masquee: true };

    if (this._readOnly) {
      this._legendDisplay.set(vueId, next);
      this._renderLegendBox();
      this._emitLegendChange();
    } else {
      swapLegend(this._viewer.get('commandStack'), [
        { target: view, values: { uaLegendBox: next } }
      ], 'graphics');
    }

    if (shown) {
      this._revealLegendBox();
    }
  }

  /** The model, for a legend call; refused without one (or read-only). */
  private _legendModel(call: string, change: boolean): HydratedModel {
    if (!this._hydrated || !this._built || !this._currentVue) {
      throw new LegendError('aucun-modele', `${ call } : aucun modèle chargé`);
    }

    if (change && this._readOnly) {
      throw new LegendError('lecture-seule', `${ call } : impossible en lecture seule`);
    }

    return this._hydrated;
  }

  /** An element of the model by key, or a generic node of the view. */
  private _legendTarget(call: string, target: LegendTarget): { cle?: ObjectKey, node?: any } {
    if (typeof target === 'string') {
      const objet = this._liveObject(target);

      if (!objet || objet.source || objet.cible) {
        throw new LegendError('element-inconnu',
          `${ call } : « ${ target } » n'est pas un élément du modèle`);
      }

      return { cle: target };
    }

    const viewElementId = target && typeof target === 'object'
      ? (target as { viewElementId?: unknown }).viewElementId
      : undefined;

    const shape = typeof viewElementId === 'string'
      ? this._viewer.get('elementRegistry').find((element: any) =>
        !element.labelTarget && !element.waypoints && element.businessObject &&
        element.businessObject.hostGeneric &&
        element.businessObject.hostNodeId === viewElementId)
      : null;

    if (!shape) {
      throw new LegendError('element-inconnu',
        `${ call } : ${ typeof viewElementId === 'string'
          ? `« ${ viewElementId } » n'est pas un élément générique de la vue affichée`
          : 'l\'élément doit être une clé, ou { viewElementId } d\'un élément générique' }`);
    }

    return { node: shape.businessObject };
  }

  /** The generic element nodes of every view of the model. */
  private _genericNodes(): any[] {
    const nodes: any[] = [];

    const visit = (node: any) => {
      if (node.hostNodeId !== undefined && node.hostGeneric) {
        nodes.push(node);
      }

      for (const child of node.nodes || []) {
        visit(child);
      }
    };

    for (const view of (this._built ? this._built.viewsByVueId.values() : [])) {
      for (const element of view.viewElements || []) {
        if (element.hostConnexionId === undefined) {
          visit(element);
        }
      }
    }

    return nodes;
  }

  /** The elements the model retains now (as `save()` writes them). */
  private _retainedElements(): Set<ObjectKey> {
    return new Set(this.save().modele.elements || []);
  }

  /** The items marking a drawn block, for its dots (null: none). */
  private _legendOf(shape: any): LegendItem[] | null {
    const businessObject = shape && shape.businessObject;
    const legend = this._drawing && this._drawing.legende;

    if (!businessObject || !legend || !legend.items.length ||
        businessObject.hostNodeId === undefined) {
      return null;
    }

    const ids = businessObject.hostGeneric
      ? businessObject.uaLegende
      : (businessObject.hostKey ? legend.elements?.[ businessObject.hostKey ] : undefined);

    const marks = orderedMarks(ids, legend.items);

    return marks.length
      ? marks.map((id) => legend.items.find((item) => item.id === id)!)
      : null;
  }

  /**
   * The place of the legend box in the displayed view, shown or hidden
   * (`masquee`), or null when the view never showed it.
   */
  private _legendPlaceOfView(): LegendPlace | null {
    if (!this._built || !this._currentVue) {
      return null;
    }

    const vueId = this._currentVue.id;

    if (this._legendDisplay.has(vueId)) {
      return this._legendDisplay.get(vueId)!;
    }

    const view = this._built.viewsByVueId.get(vueId);

    return (view && view.uaLegendBox) || null;
  }

  /** The place of the legend box shown in the displayed view, or null. */
  private _legendBoxOfView(): { x: number, y: number } | null {
    const place = this._legendPlaceOfView();

    return place && !place.masquee ? { x: place.x, y: place.y } : null;
  }

  /**
   * Where a legend box shown again goes: right of the drawing, at its
   * top, so it covers nothing; in an empty view, the top left of the
   * visible area.
   */
  private _newLegendPlace(): { x: number, y: number } {
    const drawing = drawnBoundsOf(viewElementsOf(this._viewer));

    if (drawing) {
      return { x: drawing.x + drawing.width + LEGEND_GAP, y: drawing.y };
    }

    const viewbox = this._viewer.get('canvas').viewbox();
    const margin = LEGEND_GAP / (viewbox.scale || 1);

    return { x: Math.round(viewbox.x + margin), y: Math.round(viewbox.y + margin) };
  }

  /** Scrolls the canvas just enough for the legend box to be seen. */
  private _revealLegendBox(): void {
    const bounds = this._viewer.get('uaLegendBox', false)?.getBounds();

    if (!bounds) {
      return;
    }

    const canvas = this._viewer.get('canvas');
    const viewbox = canvas.viewbox();
    const margin = LEGEND_GAP / (viewbox.scale || 1);

    // how far the visible area must move (diagram units) on each axis
    const shift = (start: number, size: number, visible: number, length: number) => {
      if (start + size + margin > visible + length) {
        return Math.min(start - margin - visible, start + size + margin - (visible + length));
      }

      return start - margin < visible ? start - margin - visible : 0;
    };

    const dx = shift(bounds.x, bounds.width, viewbox.x, viewbox.width);
    const dy = shift(bounds.y, bounds.height, viewbox.y, viewbox.height);

    if (dx || dy) {
      canvas.scroll({ dx: -dx * viewbox.scale, dy: -dy * viewbox.scale });
    }
  }

  /** Draws the legend box of the displayed view (or takes it away). */
  private _renderLegendBox(): void {
    const legendBox = this._viewer.get('uaLegendBox', false);

    if (!legendBox) {
      return;
    }

    const vueId = this._currentVue ? this._currentVue.id : null;

    legendBox.update({
      items: (this._hydrated && this._hydrated.legende && this._hydrated.legende.items) || [],
      box: this._legendBoxOfView(),
      editable: !this._readOnly,
      onMove: (box: { x: number, y: number }) => {
        const view = vueId && this._built ? this._built.viewsByVueId.get(vueId) : null;

        if (view && this._currentVue && this._currentVue.id === vueId) {
          swapLegend(this._viewer.get('commandStack'), [
            { target: view, values: { uaLegendBox: box } }
          ], 'graphics');
        }
      }
    });
  }

  /** Redraws the dots of the blocks of the view, and the box. */
  private _redrawLegend(): void {
    const registry = this._viewer.get('elementRegistry');
    const graphicsFactory = this._viewer.get('graphicsFactory');

    for (const element of registry.getAll()) {
      const businessObject = element.businessObject;

      if (!element.waypoints && !element.labelTarget && businessObject &&
          businessObject.hostNodeId !== undefined &&
          (businessObject.hostKey || businessObject.hostGeneric)) {
        const gfx = registry.getGraphics(element);

        if (gfx) {
          graphicsFactory.update('shape', element, gfx);
        }
      }
    }

    this._renderLegendBox();
  }

  private _emitLegendChange(): void {
    const event: LegendChangeEvent = {
      items: this.getLegend(),
      affichee: this.isLegendShown()
    };

    this._emit('legend-change', event);
  }

  /** The hue and text color a note is drawn with, or null (default). */
  private _noteColorOf(shape: any): { fill: string, text: string } | null {
    const hue = noteHueOf(shape?.businessObject?.uaNoteColor);

    return hue ? { fill: hue, text: NOTE_TEXT_COLOR } : null;
  }

  /**
   * Returns what the host writes: the model without `data`, the
   * graphics file, and the new relationships drawn on the diagram.
   */
  save(): SaveResult {
    if (!this._hydrated || !this._built || !this._snapshot) {
      throw new Error('aucun modèle chargé');
    }

    // the saved document form is derived from the live diagram, so
    // that posing, drawing, removing, undo and redo stay exact
    const derived = deriveViews(this._hydrated, this._built.viewsByVueId);

    return {
      modele: deriveModel(this._hydrated, this._snapshot, derived),
      graphique: saveGraphics(
        this._hydrated.graphique.data, this._built.viewsByVueId),

      // a drawn relation only leaves with the save while its
      // connection still exists (an undone or removed one does not)
      nouvellesRelations: this._newRelationships
        .filter((relation) => derived.placedRelationships.has(relation.cle))
        .map((relation) => ({ ...relation }))
    };
  }

  /** Exports the Open Group exchange format (XSD 3.1) of the model. */
  exportExchange(): string {
    if (!this._hydrated) {
      throw new Error('aucun modèle chargé');
    }

    return exportExchange(this._hydrated);
  }

  /**
   * Centers the drawing of the current view on the screen and sets the
   * zoom so that it can be read: the largest zoom at which the whole
   * drawing fits with a margin, within [minZoom, maxZoom] — a small
   * drawing keeps its natural size, a large one stays readable and
   * overflows around its center. The framing comes from the model
   * geometry, not from the displayed drawing.
   *
   * Returns the zoom applied, or null when nothing was framed: no
   * model loaded, or a component without size (hidden) — the framing
   * then applies as soon as the component is shown. No change event.
   */
  fit(options: FitOptions = {}): number | null {
    const settings = { ...FIT_DEFAULTS, ...options };
    const { padding, minZoom, maxZoom } = settings;

    if (![ padding, minZoom, maxZoom ].every(Number.isFinite) ||
        padding < 0 || minZoom <= 0 || maxZoom < minZoom) {
      throw new Error(
        'fit : padding ≥ 0 et 0 < minZoom ≤ maxZoom attendus');
    }

    if (!this._hydrated) {
      return null;
    }

    const canvas = this._viewer.get('canvas');
    const container: HTMLElement = canvas.getContainer();
    const width = container.clientWidth;
    const height = container.clientHeight;

    if (!width || !height) {
      this._pendingFit = settings;
      return null;
    }

    this._pendingFit = null;
    canvas.resized();

    const bounds = drawingBounds(this._viewer);

    if (!bounds) {
      canvas.viewbox({ x: 0, y: 0, width, height });
      return 1;
    }

    // room left once the margin is taken (the margin gives way on a
    // component smaller than twice the padding)
    const roomWidth = width > 2 * padding ? width - 2 * padding : width;
    const roomHeight = height > 2 * padding ? height - 2 * padding : height;

    const zoom = Math.min(maxZoom, Math.max(minZoom,
      Math.min(roomWidth / Math.max(bounds.width, 1),
        roomHeight / Math.max(bounds.height, 1))));

    const viewWidth = width / zoom;
    const viewHeight = height / zoom;

    canvas.viewbox({
      x: bounds.x + bounds.width / 2 - viewWidth / 2,
      y: bounds.y + bounds.height / 2 - viewHeight / 2,
      width: viewWidth,
      height: viewHeight
    });

    return zoom;
  }

  /**
   * Selects every object of the displayed view — elements,
   * relationships, notes and frames; nothing of the other views — like
   * Ctrl + A (Cmd + A on macOS) and the « Tout sélectionner » entry of
   * the context menu. Emits `selection` once, like a click; the labels
   * of the relationships are not counted apart. Returns how many
   * objects are selected: 0, without any event, when the view is empty
   * or no model is loaded. Works in read-only mode; the model and the
   * drawing do not change.
   */
  selectAll(): number {
    const elements = this._selectableElements();

    if (!elements.length) {
      return 0;
    }

    this._viewer.get('selection').select(elements);

    return elements.length;
  }

  /** The objects of the displayed view a selection can hold. */
  private _selectableElements(): any[] {
    if (!this._hydrated || !this._built) {
      return [];
    }

    // a relationship label belongs to its relationship
    return viewElementsOf(this._viewer).filter((element) => !element.labelTarget);
  }

  // -------------------------------------------------------------------------
  // Align and distribute
  // -------------------------------------------------------------------------

  /**
   * Lines up the selected blocks (elements, notes, frames, generic
   * elements) of the displayed view, as one operation (one undo, one
   * `changed`): `left` / `right` / `top` / `bottom` on the outermost
   * edge of the selection, `center` / `middle` on its middle. Lines
   * and labels of the selection are left out: lines follow their
   * blocks. A block drawn in another selected block moves with it; a
   * block drawn in another one stays drawn in it.
   *
   * Returns how many blocks moved: 0 in read-only mode, with fewer
   * than 2 blocks selected, or when they are already aligned (then no
   * operation, no event).
   */
  align(type: AlignType): number {
    if (!ALIGN_TYPES.includes(type)) {
      throw new TypeError(
        `align : « ${ type } » n'est pas un alignement (${ ALIGN_TYPES.join(', ') })`);
    }

    const nodes = this._alignableNodes();

    if (nodes.length < ALIGN_MIN) {
      return 0;
    }

    return this._moveNodes(nodes, alignmentDeltas(nodes, type));
  }

  /**
   * Spreads the selected blocks evenly (`horizontal` or `vertical`),
   * as one operation: the two outermost blocks stay, the gaps between
   * neighbours become equal. Same blocks as `align`; needs at least 3.
   * Returns how many blocks moved (0 in read-only mode, or when
   * nothing moves).
   */
  distribute(orientation: DistributeOrientation): number {
    if (!DISTRIBUTE_ORIENTATIONS.includes(orientation)) {
      throw new TypeError(
        `distribute : « ${ orientation } » n'est pas une direction ` +
        `(${ DISTRIBUTE_ORIENTATIONS.join(', ') })`);
    }

    const nodes = this._alignableNodes();

    if (nodes.length < DISTRIBUTE_MIN) {
      return 0;
    }

    return this._moveNodes(nodes, distributionDeltas(nodes, orientation));
  }

  /**
   * The blocks of the selection that align and distribute move: no
   * line, no label, and no block drawn in another selected block (it
   * moves with that one). Nothing in read-only mode.
   */
  private _alignableNodes(): any[] {
    if (this._readOnly || !this._hydrated || !this._built) {
      return [];
    }

    const nodes = this._viewer.get('selection').get().filter((element: any) =>
      !element.waypoints && !element.labelTarget && element.businessObject &&
      element.businessObject.hostNodeId !== undefined);

    const selected = new Set(nodes);

    return nodes.filter((node: any) => {
      for (let host = node.host; host; host = host.host) {
        if (selected.has(host)) {
          return false;
        }
      }

      return true;
    });
  }

  /**
   * Moves each node by its delta, in one command. What is drawn in a
   * node moves with it; a node drawn in another one is moved back into
   * it, as a drag inside it does (moved alone, it would leave it).
   */
  private _moveNodes(nodes: any[], deltas: { x: number, y: number }[]): number {
    const moves = nodes
      .map((node, index) => ({ node, delta: deltas[ index ] }))
      .filter(({ delta }) => delta.x || delta.y);

    if (!moves.length) {
      return 0;
    }

    const modeling = this._viewer.get('modeling');

    runGrouped(this._viewer.get('commandStack'), () => {
      for (const { node, delta } of moves) {
        if (node.host) {
          modeling.moveElements([ node ], delta, node.host, { attach: true });
        } else {
          modeling.moveElements([ node ], delta, node.parent);
        }
      }
    });

    return moves.length;
  }

  /**
   * Ctrl + A, Ctrl + C, Ctrl + V (Cmd on macOS) and the context menu
   * of the drawing, in edit and read-only modes alike (paste does
   * nothing in read-only mode).
   */
  private _bindMenuGestures(eventBus: any): void {
    const keyboard = this._viewer.get('keyboard', false);

    // the drawing's keyboard only listens while the drawing has the
    // focus; elsewhere in the component, _onComponentKeydown takes
    // over. Runs ahead of the inherited bindings (priority 1000).
    keyboard?.addListener(2000, (context: any) => {
      return this._shortcut(context.keyEvent) || undefined;
    });

    eventBus.on('element.contextmenu', (event: any) => {
      this._openContextMenu(event);
    });

    // On macOS, Ctrl + click is a right click: some browsers also send
    // the click, which must not select the element on its own (the
    // context menu decides). Cmd + click keeps adding to the selection.
    eventBus.on('element.click', 2000, (event: any) => {
      const original = event.originalEvent;

      if (isMac() && original && original.ctrlKey && !original.metaKey) {
        event.stopPropagation();
      }
    });

    // the menu floats over the drawing: it goes away when the drawing moves
    eventBus.on('canvas.viewbox.changing', () => {
      this._contextMenu.close();
    });
  }

  /**
   * Ctrl + A, Ctrl + C, Ctrl + V (Cmd on macOS): true when the key was
   * one of them, handled or not. With text selected on the page,
   * Ctrl + C copies that text, natively.
   */
  private _shortcut(event: KeyboardEvent): boolean {
    if (event.altKey || !(event.ctrlKey || event.metaKey)) {
      return false;
    }

    const key = event.key.toLowerCase();

    if (key === 'a') {
      this.selectAll();

      return true;
    }

    if (key === 'c') {
      if (hasTextSelection(this._root)) {
        return false;
      }

      this.copy();

      return true;
    }

    if (key === 'v') {
      if (this.canPaste()) {
        this._pasteGesture(this._pointerPoint());
      }

      return true;
    }

    return false;
  }

  /**
   * A key pressed while the focus is in the component but not on the
   * drawing (a view tab, a toolbox or zoom button). The drawing marks
   * the keys it handled itself; a text field keeps its native
   * shortcuts.
   */
  private _onComponentKeydown(event: KeyboardEvent): void {
    if (event.defaultPrevented || isTextField(event.composedPath()[ 0 ])) {
      return;
    }

    if (this._shortcut(event)) {
      event.preventDefault();
    }
  }

  /**
   * A click in the component on something that takes no focus (a view
   * tab, the toolbox background, a closed message) leaves the focus
   * nowhere: the drawing takes it, so that its shortcuts (copy, paste,
   * undo…) answer. Not after selecting text, which stays copiable.
   */
  private _focusDrawingAfterClick(): void {
    if (document.activeElement !== document.body ||
        hasTextSelection(this._root)) {
      return;
    }

    this._viewer.get('canvas').focus();
  }

  private _listenOnRoot(
      type: string, listener: EventListener, capture = false): void {
    this._root.addEventListener(type, listener, capture);
    this._rootListeners.push([ type, listener, capture ]);
  }

  /**
   * Right click on the drawing: the component's menu instead of the
   * browser's. On an element outside the selection, the element
   * becomes the selection first; on a selected element, or on the
   * background, the selection stays.
   */
  private _openContextMenu(event: any): void {
    const original: MouseEvent | undefined = event.originalEvent;

    if (!original) {
      return;
    }

    original.preventDefault();

    const canvas = this._viewer.get('canvas');
    const selection = this._viewer.get('selection');

    let target = event.element;

    if (target && target.labelTarget) {
      target = target.labelTarget;
    }

    if (target && target !== canvas.getRootElement() && !selection.isSelected(target)) {
      selection.select(target);
    }

    // « Coller » puts the top-left corner of the group where the menu
    // was asked
    this._menuPoint = this._diagramPositionOf(original);

    this._contextMenu.open(
      this._contextMenuEntries(), original.clientX, original.clientY);
  }

  /** Entries of the context menu, computed each time it opens. */
  private _contextMenuEntries(): ContextMenuItem[] {
    const mac = isMac();
    const selection = this._viewer.get('selection');

    return [
      {
        id: 'copy',
        label: 'Copier',
        shortcut: mac ? '⌘ C' : 'Ctrl + C',
        disabled: !selection.get().length,
        run: () => {
          this.copy();
        }
      },
      {
        id: 'paste',
        label: 'Coller',
        shortcut: mac ? '⌘ V' : 'Ctrl + V',
        disabled: !this.canPaste(),
        run: () => {
          this._pasteGesture(this._menuPoint);
        }
      },
      {
        id: 'select-all',
        label: 'Tout sélectionner',
        shortcut: mac ? '⌘ A' : 'Ctrl + A',
        disabled: !this._selectableElements().length,
        run: () => {
          this.selectAll();
        }
      },
      { separator: true },
      this._alignMenuEntry(),
      ...this._noteColorMenuEntries()
    ];
  }

  /**
   * « Couleur de la note »: when the selection holds notes, its submenu
   * gives them a hue of the palette, or the default background (one
   * undo step for all). Greyed out in read-only mode.
   */
  private _noteColorMenuEntries(): ContextMenuItem[] {
    const notes = this._viewer.get('selection').get()
      .filter((element: any) => !element.labelTarget && isNote(element));

    if (!notes.length) {
      return [];
    }

    const color = (id: string | null, label: string): ContextMenuEntry => ({
      id: `note-color-${ id || 'default' }`,
      label,
      disabled: this._readOnly,
      run: () => {
        this._colorNotes(notes, id);
      }
    });

    return [
      { separator: true },
      {
        id: 'note-color',
        label: 'Couleur de la note',
        disabled: this._readOnly,
        entries: [
          color(null, 'Par défaut'),
          { separator: true },
          ...noteColors().map((entry) => color(entry.id, entry.libelle.fr))
        ]
      }
    ];
  }

  /**
   * « Aligner »: its submenu lines up (2 blocks or more) or spreads
   * evenly (3 or more) the selected blocks. Greyed out in read-only
   * mode and below 2 blocks.
   */
  private _alignMenuEntry(): ContextMenuEntry {
    const count = this._alignableNodes().length;

    const align = (id: AlignType, label: string): ContextMenuEntry => ({
      id: `align-${ id }`,
      label,
      disabled: count < ALIGN_MIN,
      run: () => {
        this.align(id);
      }
    });

    const distribute = (id: DistributeOrientation, label: string): ContextMenuEntry => ({
      id: `distribute-${ id }`,
      label,
      disabled: count < DISTRIBUTE_MIN,
      run: () => {
        this.distribute(id);
      }
    });

    return {
      id: 'align',
      label: 'Aligner',
      disabled: count < ALIGN_MIN,
      entries: [
        align('left', 'Aligner à gauche'),
        align('center', 'Centrer'),
        align('right', 'Aligner à droite'),
        { separator: true },
        align('top', 'Aligner en haut'),
        align('middle', 'Aligner au milieu'),
        align('bottom', 'Aligner en bas'),
        { separator: true },
        distribute('horizontal', 'Distribuer horizontalement'),
        distribute('vertical', 'Distribuer verticalement')
      ]
    };
  }

  // -------------------------------------------------------------------------
  // Copy and paste
  // -------------------------------------------------------------------------

  /**
   * Keeps the selection of the displayed view for a paste — in this
   * view, another view, or another model of the page: Ctrl + C (Cmd +
   * C on macOS) and the « Copier » entry of the context menu. Kept:
   * the selected elements, notes and frames with what is drawn in
   * them, the selected relations, and the relations between two
   * copied elements; for each, its key (the data is read again at
   * paste time), its size, its place in the group and its nesting.
   *
   * Returns how many objects were copied and emits `copy`; 0, without
   * event, when nothing is selected (the previous copy stays). Works
   * in read-only mode. Neither the model nor the drawing change; the
   * system clipboard is never written.
   */
  copy(): number {
    if (!this._hydrated || !this._built) {
      return 0;
    }

    const selected = this._viewer.get('selection').get();

    if (!selected.length) {
      return 0;
    }

    const clip = clipOf(selected, viewElementsOf(this._viewer));
    const count = clip.nodes.length + clip.relations.length + (clip.links || []).length;

    if (!count) {
      return 0;
    }

    writeClip(clip);
    this._emit('copy', { count });

    return count;
  }

  /**
   * Whether `paste()` would paste: something was copied on the page,
   * a model is loaded, and the editor is not read-only.
   */
  canPaste(): boolean {
    return !this._readOnly && !!this._hydrated && !!this._built &&
      !!this._currentVue && hasClip();
  }

  /**
   * Pastes what was copied into the displayed view, as ONE operation
   * (one undo, one `changed` event): Ctrl + V (Cmd + V on macOS) and
   * the « Coller » entry of the context menu. The pasted elements and
   * relations are the SAME objects (same keys), never duplicates;
   * notes and frames are pasted as new ones, with their text.
   *
   * `position`: where the top-left corner of the group goes, in the
   * coordinates of the drawing (those of the graphics file). Without
   * it, under the pointer when the pointer is over the drawing,
   * otherwise centered in the visible part. The group keeps its
   * relative positions, its sizes and its nesting (kept when the
   * parent is pasted too, or already in the view).
   *
   * The `paste` delegate decides what may be placed, and gives the
   * current data; without it, only the objects already loaded are
   * placed. An element the view already places is not placed twice:
   * the pasted relations connect to it. A relation is placed only
   * when both its ends are in the view after the paste.
   *
   * Resolves to the report — also emitted as `paste` and shown in a
   * message; to null, doing nothing, when nothing was copied, in
   * read-only mode, without model, or while a placement is under
   * way. A failing delegate, or a wrong answer, rejects (shown in the
   * message too): nothing is placed.
   */
  async paste(position?: { x: number, y: number }): Promise<PasteReport | null> {
    if (position !== undefined && (!position ||
        !Number.isFinite(position.x) || !Number.isFinite(position.y))) {
      throw new TypeError(
        'paste : la position doit être { x, y }, en coordonnées du dessin');
    }

    const clip = readClip();

    if (!clip || !this.canPaste() || this._placing) {
      return null;
    }

    return this._paste(clip, this._pastePoint(clip, position || this._pointerPoint()));
  }

  /** A paste asked by a gesture: a failure is shown, not thrown. */
  private _pasteGesture(point: { x: number, y: number } | null): void {
    const clip = readClip();

    if (!clip || !this.canPaste() || this._placing) {
      return;
    }

    this._paste(clip, this._pastePoint(clip, point)).catch(() => {
      // already shown in the message
    });
  }

  /** Diagram position of the pointer, while it is over the drawing. */
  private _pointerPoint(): { x: number, y: number } | null {
    return this._pointer ? this._diagramPositionOf(this._pointer) : null;
  }

  /**
   * Top-left corner of a pasted group: the given point, or the group
   * centered in the visible part of the drawing.
   */
  private _pastePoint(
      clip: Clip,
      point: { x: number, y: number } | null
  ): { x: number, y: number } {

    if (point) {
      return point;
    }

    const viewbox = this._viewer.get('canvas').viewbox();

    return {
      x: viewbox.x + (viewbox.width - clip.width) / 2,
      y: viewbox.y + (viewbox.height - clip.height) / 2
    };
  }

  private async _paste(
      clip: Clip,
      origin: { x: number, y: number }
  ): Promise<PasteReport> {

    const hydrated = this._hydrated!;
    const context = this._placementContext();
    const { view } = context;
    const vueId = context.vue.id;

    // the host may answer after the user moved on: nothing is pasted
    // into another view or another model than the one asked
    const guard = () => {
      if (this._hydrated !== hydrated || this._currentVue?.id !== vueId ||
          this._built?.viewsByVueId.get(vueId) !== view) {
        throw new Error(
          'la vue affichée a changé pendant le collage : rien n\'a été collé');
      }
    };

    const report: PasteReport = {
      vueId,
      placed: [],
      notes: 0,
      frames: 0,
      generics: 0,
      alreadyInView: [],
      refused: [],
      skipped: []
    };

    // what the view already places is not placed a second time
    const there = new Set<ObjectKey>();

    for (const node of clip.nodes) {
      if (node.key && findNodeOfKey(view, node.key)) {
        there.add(node.key);
      }
    }

    for (const relation of clip.relations) {
      if (findConnectionOfKey(view, relation.key)) {
        there.add(relation.key);
      }
    }

    report.alreadyInView = [ ...there ];

    // the objects to place, each once, with the kind the copy saw
    const wanted = new Map<ObjectKey, PasteWanted>();

    for (const node of clip.nodes) {
      if (node.key && !there.has(node.key) && !wanted.has(node.key)) {
        wanted.set(node.key, { relation: false, label: node.label });
      }
    }

    for (const relation of clip.relations) {
      if (!there.has(relation.key) && !wanted.has(relation.key)) {
        wanted.set(relation.key, { relation: true, label: relation.label });
      }
    }

    this._placing = true;

    try {
      const accepted = await this._pasteObjects(wanted, report, guard);

      guard();

      this._placePaste(clip, origin, accepted, there, report);
    } catch (error) {
      this._notice.show([ String((error as Error).message || error) ], { error: true });

      throw error;
    } finally {
      this._placing = false;
      this._toolbox?.setBusy(false);
    }

    this._notice.show(reportLines(report), {
      persistent: report.refused.length + report.skipped.length > 0
    });

    this._emit('paste', report);

    return report;
  }

  /**
   * The data of the objects to place: asked to the host (`paste`
   * delegate) in one call, or read from the loaded model. Refused and
   * left-aside objects go to the report.
   */
  private async _pasteObjects(
      wanted: Map<ObjectKey, PasteWanted>,
      report: PasteReport,
      guard: () => void
  ): Promise<Map<ObjectKey, CartographyObject>> {

    const accepted = new Map<ObjectKey, CartographyObject>();

    const skip = (key: ObjectKey, reason: string) => {
      report.skipped.push({ key, label: wanted.get(key)!.label, reason });
    };

    if (!wanted.size) {
      return accepted;
    }

    if (!this._delegates.paste) {
      // no delegate: the objects already loaded, no viewpoint check
      for (const [ key, { relation } ] of wanted) {
        const objet = this._liveObject(key);
        const problem = objet
          ? this._pasteProblem(objet, relation)
          : 'absent du modèle chargé';

        if (problem) {
          skip(key, problem);
        } else {
          accepted.set(key, objet!);
        }
      }

      return accepted;
    }

    this._toolbox?.setBusy(true);

    const result = checkPasteResult(
      await this._delegates.paste([ ...wanted.keys() ], this._toolboxContext()));

    guard();

    const hydrated = this._hydrated!;

    absorbPasteTypes(hydrated, result);

    const refused = new Set<ObjectKey>();

    for (const refusal of result.refused || []) {
      if (wanted.has(refusal.key) && !refused.has(refusal.key)) {
        refused.add(refusal.key);
        report.refused.push({
          key: refusal.key,
          label: wanted.get(refusal.key)!.label,
          reason: refusal.reason
        });
      }
    }

    // keys that were not asked are ignored; the first answer counts
    const returned = new Map<ObjectKey, { chemin: string, data: CartographyObject }>();

    for (const ref of result.objects) {
      const key = ref.data.cle;

      if (wanted.has(key) && !refused.has(key) && !returned.has(key)) {
        returned.set(key, { chemin: ref.chemin, data: structuredClone(ref.data) });
      }
    }

    const documents = hydrated.documents || (hydrated.documents = []);

    for (const [ key, { relation } ] of wanted) {
      if (refused.has(key)) {
        continue;
      }

      const ref = returned.get(key);

      if (!ref) {
        skip(key, 'l\'hôte ne l\'a pas rendu');
        continue;
      }

      const problem = this._pasteProblem(ref.data, relation);

      if (problem) {
        skip(key, problem);
        continue;
      }

      if (documents.some((doc) => doc.data && doc.data.cle === key)) {
        // a loaded object: the host's data replaces it, and every
        // drawing of it follows (the pasted one is drawn from it)
        try {
          this.updateObject(ref.data);
        } catch (error) {
          skip(key, String((error as Error).message || error));
          continue;
        }
      } else {
        documents.push(ref);
      }

      accepted.set(key, ref.data);
    }

    return accepted;
  }

  /** Why an object cannot be pasted as copied, or null. */
  private _pasteProblem(objet: CartographyObject, relation: boolean): string | null {
    const isRelation = !!(objet.source && objet.cible);

    if (relation && !isRelation) {
      return 'ce n\'est plus une relation';
    }

    if (!relation && isRelation) {
      return 'ce n\'est plus un élément';
    }

    // the rules must translate it, or placing it would fail midway
    try {
      translateObject(objet, isRelation,
        indexRules(this._hydrated!.regles.data), schemasOf(this._hydrated!));
    } catch (error) {
      return String((error as Error).message || error);
    }

    return null;
  }

  /**
   * Places the clip in the displayed view, in ONE command (one undo,
   * one `changed`), then selects what was pasted. Nothing that can
   * fail is left for the command: every check is done before.
   */
  private _placePaste(
      clip: Clip,
      origin: { x: number, y: number },
      accepted: Map<ObjectKey, CartographyObject>,
      there: Set<ObjectKey>,
      report: PasteReport
  ): void {

    const context = this._placementContext();
    const { view } = context;
    const registry = this._viewer.get('elementRegistry');

    const shapeOfKey = (key: ObjectKey) => {
      const node = findNodeOfKey(view, key);

      return node ? registry.get(node.id) : null;
    };

    const nameOfKey = (key: ObjectKey) =>
      clip.nodes.find((node) => node.key === key)?.label ||
      this._viewer._elementsById?.[ archimateIdOf(key) ]?.name ||
      key;

    // elements placed by this paste: accepted (and not there yet)
    const pasted = new Set(clip.nodes
      .filter((node) => node.key && accepted.has(node.key))
      .map((node) => node.key!));

    // a relation is placed only with both ends in the view afterwards
    const relations: { relation: ClipRelation, objet: CartographyObject }[] = [];

    for (const relation of clip.relations) {
      const objet = accepted.get(relation.key);

      if (!objet) {
        continue;
      }

      const missing = [ ...new Set([ objet.source!, objet.cible! ]) ]
        .filter((end) => !pasted.has(end) && !findNodeOfKey(view, end))
        .map((end) => `« ${ nameOfKey(end) } »`);

      if (missing.length) {
        report.skipped.push({
          key: relation.key,
          label: relation.label,
          reason: missing.length > 1
            ? `ses extrémités ${ missing.join(' et ') } ne sont pas dans la vue`
            : `son extrémité ${ missing[ 0 ] } n'est pas dans la vue`
        });
        continue;
      }

      relations.push({ relation, objet });
    }

    const viewOnly = clip.nodes.some((node) => node.kind !== 'element');

    if (!pasted.size && !viewOnly && !relations.length) {
      return; // nothing to place: no command, no undo step, no event
    }

    const created: any[] = [];

    const left = Math.round(origin.x);
    const top = Math.round(origin.y);

    this._viewer.get('commandStack').execute(PASTE_COMMAND, { run: () => {

      // where each copied node ended up: its shape, and how far it
      // moved from its copied place (the nodes drawn in it move alike)
      const resolved: (PastePlacement | null)[] = [];
      const byKey = new Map<ObjectKey, PastePlacement>();

      clip.nodes.forEach((node, index) => {
        let host: any;
        let dx = left;
        let dy = top;

        const copiedParent = node.parent !== undefined ? resolved[ node.parent ] : null;

        if (copiedParent) {
          ({ shape: host, dx, dy } = copiedParent);
        } else if (node.outerParent) {
          const outer = shapeOfKey(node.outerParent.key);

          if (outer) {
            host = outer;
            dx = outer.x - node.outerParent.x;
            dy = outer.y - node.outerParent.y;
          }
        }

        const existing = (shape: any): PastePlacement | null => shape
          ? { shape, dx: shape.x - node.x, dy: shape.y - node.y, pasted: false }
          : null;

        if (node.kind === 'element') {
          const key = node.key!;

          if (byKey.has(key)) {
            resolved[ index ] = existing(byKey.get(key)!.shape);
            return;
          }

          if (there.has(key)) {
            resolved[ index ] = existing(shapeOfKey(key));
            return;
          }

          const objet = accepted.get(key);

          if (!objet) {
            resolved[ index ] = null;
            return;
          }
        }

        const options = { size: { width: node.width, height: node.height }, host };

        // createShape takes the center
        const center = {
          x: node.x + dx + Math.round(node.width / 2),
          y: node.y + dy + Math.round(node.height / 2)
        };

        let shape;

        if (node.kind === 'element') {
          shape = placeElement(context, accepted.get(node.key!)!, center, options);
          report.placed.push(node.key!);
        } else if (node.kind === 'generic') {
          shape = placeGeneric(context, center, node.generique!, options);
          report.generics++;
        } else if (node.kind === 'note') {
          shape = placeNote(context, center, node.label, options, node.couleur);
          report.notes++;
        } else {
          shape = placeFrame(context, center, node.label, options);
          report.frames++;
        }

        const placement = { shape, dx, dy, pasted: true };

        resolved[ index ] = placement;
        created.push(shape);

        if (node.key) {
          byKey.set(node.key, placement);
        }
      });

      const modeling = this._viewer.get('modeling');
      const docking = this._viewer.get('connectionDocking', false);

      const middle = (shape: any) => ({
        x: shape.x + shape.width / 2,
        y: shape.y + shape.height / 2
      });

      // the copied line: each end keeps its side and its place along
      // it (`ancre_*`, `place_*`), wherever its block is now; when both
      // ends were pasted together, by the same move, the line keeps its
      // copied bendpoints too, and its labels their place along it
      const keepCopiedPath = (connection: any, copied: ClipRelation | ClipLink) => {
        const source = copied.sourceNode !== undefined ? resolved[ copied.sourceNode ] : null;
        const target = copied.targetNode !== undefined ? resolved[ copied.targetNode ] : null;

        const together = !!(source && target && source.pasted && target.pasted &&
            source.dx === target.dx && source.dy === target.dy &&
            connection.source === source.shape && connection.target === target.shape);

        const viewConnection = connection.businessObject;
        const ends = copied.ends || {};

        if (ends.source || ends.cible) {
          viewConnection.uaEnds = structuredClone(ends);
        }

        if (copied.sides && (copied.sides.source || copied.sides.cible)) {
          viewConnection.uaSides = structuredClone(copied.sides);
        }

        const bendpoints = together
          ? copied.bendpoints.map((point) => ({
            x: point.x + source!.dx,
            y: point.y + source!.dy
          }))
          : [];

        // without placed end nor bendpoint, the line from center to
        // center drawn by the placement is the copied one
        if ((ends.source || ends.cible || bendpoints.length) && docking) {
          const endPoint = (shape: any, end: EndPlace | undefined) => {
            const bounds = end && boundsOf(shape);

            return bounds ? pointOnSide(bounds, end!) : middle(shape);
          };

          const waypoints = [
            endPoint(connection.source, ends.source),
            ...bendpoints,
            endPoint(connection.target, ends.cible)
          ];

          modeling.updateWaypoints(connection, docking.getCroppedWaypoints({
            type: connection.type,
            businessObject: viewConnection,
            source: connection.source,
            target: connection.target,
            waypoints
          }));
        }

        if (together && copied.labels) {
          viewConnection.uaLabels = structuredClone(copied.labels);
        }
      };

      for (const { relation, objet } of relations) {
        const connection = placeExistingRelation(context, objet);

        keepCopiedPath(connection, relation);
        this._addLabelsTo(connection);

        created.push(connection);
        report.placed.push(relation.key);
      }

      // links drawn only: pasted as new ones, when both ends are there
      for (const link of clip.links || []) {
        const source = resolved[ link.sourceNode ];
        const target = resolved[ link.targetNode ];

        if (!source || !target) {
          continue;
        }

        const connection = placeGenericLink(context, source.shape, target.shape, link.generique);

        keepCopiedPath(connection, link);
        this._addLabelsTo(connection);

        created.push(connection);
        report.generics++;
      }
    } });

    // what was pasted becomes the selection
    if (created.length) {
      this._viewer.get('selection').select(created);
    }
  }

  /**
   * Searches the objects (elements and relationships) placed in the
   * views of the model: those whose label — the name drawn on the
   * diagram, or the key of an object without name — contains the
   * text, case and accents ignored. Resolves to their key and label;
   * labels that start with the text first, then the others, each
   * group in alphabetical order. An empty text lists every placed
   * object; no model loaded gives an empty list.
   *
   * With the `search` delegate, the host decides: it receives every
   * placed object with the verdict above and its live data, and
   * returns the keys to keep, in order. Its rejection, or an answer
   * that is not an array of keys, rejects the search.
   *
   * Read-only: nothing changes on the diagram, no event.
   */
  async search(texte: string): Promise<ObjectMatch[]> {
    if (typeof texte !== 'string') {
      throw new TypeError('search : le texte cherché doit être une chaîne');
    }

    if (!this._hydrated || !this._built) {
      return [];
    }

    const placed = this._placedObjects();

    if (!this._delegates.search) {
      return searchObjects(placed.values(), texte);
    }

    // every placed object carries data (checked at load, absorbed at
    // drop and connect); the host gets copies, it cannot alter the model
    const objects: (ObjectMatch & { original?: string, objet: CartographyObject })[] = [];

    for (const { cle, libelle, original } of placed.values()) {
      const objet = this._liveObject(cle);

      if (objet) {
        objects.push({ cle, libelle, original, objet: structuredClone(objet) });
      }
    }

    const cles = await this._delegates.search(texte, searchCandidates(objects, texte));

    return delegatedMatches(cles, placed);
  }

  /**
   * Selects the object of the given key (as search() returns it):
   * every placement of it in the displayed view. When the displayed
   * view does not place it, the first view that does is opened first
   * (`vue.changed`). The selection is scrolled into sight when it is
   * out of the screen, zoom unchanged. Emits `selection`, like a
   * click; the model and the drawing do not change.
   *
   * Resolves to false, changing nothing, when no model is loaded or no
   * view places the object.
   */
  async select(cle: ObjectKey): Promise<boolean> {
    if (typeof cle !== 'string') {
      throw new TypeError('select : la clé de l\'objet doit être une chaîne');
    }

    if (!this._hydrated || !this._built) {
      return false;
    }

    const placed = this._placedObjects().get(cle);

    if (!placed) {
      return false;
    }

    if (!this._currentVue || !placed.vueIds.includes(this._currentVue.id)) {
      await this.setCurrentVue(placed.vueIds[ 0 ]);
    }

    // the shapes and connections that place the object (not their labels)
    const placements = viewElementsOf(this._viewer).filter((element) =>
      !element.labelTarget &&
      element.businessObject &&
      element.businessObject.hostKey === cle);

    if (!placements.length) {
      return false;
    }

    this._viewer.get('selection').select(placements);

    // hidden component: no screen to scroll on
    const canvas = this._viewer.get('canvas');
    const container: HTMLElement = canvas.getContainer();

    if (container.clientWidth && container.clientHeight) {
      canvas.resized();
      canvas.scrollToElement(placements);
    }

    return true;
  }

  /** The objects placed in the views of the live model, by key. */
  private _placedObjects(): Map<ObjectKey, PlacedObject> {
    const hydrated = this._hydrated!;
    const culture = displayedCulture(hydrated);

    return placedObjects(hydrated.vues || [], this._built!.viewsByVueId,
      (cle) => (culture === null ? undefined : labelIn(hydrated, culture, cle)));
  }

  /**
   * Live data of an object: its loaded document (as updated by
   * `updateObject`), or a relationship drawn in this session.
   */
  private _liveObject(cle: ObjectKey): CartographyObject | undefined {
    if (!this._hydrated) {
      return undefined;
    }

    return (this._hydrated.documents || [])
      .find((doc) => doc.data && doc.data.cle === cle)?.data ||
      this._newRelationships.find((relation) => relation.cle === cle);
  }

  /** What the component can export (urban-* export standard). */
  getExportCapabilities(): Promise<ExportCapabilities> {
    return UrbanArchimateEditor.getExportCapabilities();
  }

  /** Same, without any editor: static, before any load. */
  static getExportCapabilities(): Promise<ExportCapabilities> {
    return Promise.resolve(exportCapabilities());
  }

  /**
   * Produces an export of the loaded model (urban-* export standard):
   * any view, from the live state of the drawing, without changing
   * the view, the selection or the zoom, and without any event.
   */
  exportDiagram(request: ExportRequest): Promise<ExportResult> {
    return runExport({
      model: this._hydrated ? this._liveModel() : null,
      currentVueId: this._currentVue ? this._currentVue.id : null,
      tokenSource: this._canvasHost,

      // an export shows the state of the drawing: the objects in error
      // too (never the « non traduit » mark)
      createEditor: (container) => renderTwinEditor(container, {
        objectsInError: this.getObjectsInError(),
        relationStyles: this._relationStyles
      }),
      exchange: () => this.exportExchange()
    }, request);
  }

  /**
   * Export of a hydrated model without any editor (an element loaded
   * but never attached to the page). `tokenSource` gives the theme
   * tokens when it is in a document; `objectsInError` the objects the
   * host reports in error (see `setObjectsInError`), `relationStyles`
   * the style of the relationships (see `setRelationStyles`).
   */
  static exportModel(
      input: string | HydratedModel | null,
      request: ExportRequest,
      tokenSource: Element | null = null,
      objectsInError: ObjectKey[] = [],
      relationStyles: Record<string, RelationStyle> = {}
  ): Promise<ExportResult> {
    let model: HydratedModel | null = null;

    try {
      model = input ? loadHydratedModel(input).model : null;
    } catch {
      model = null;
    }

    return runExport({
      model,
      currentVueId: null,
      tokenSource,
      createEditor: (container) => renderTwinEditor(container, { objectsInError, relationStyles }),
      exchange: () => exportExchange(model!)
    }, request);
  }

  /**
   * The live state of the model as a hydrated model: the saved form
   * (views, retained keys, graphics) over the loaded documents, plus
   * the relationships drawn in this session.
   */
  private _liveModel(): HydratedModel {
    const hydrated = this._hydrated!;
    const saved = this.save();
    const kept = new Set(saved.modele.documents || []);

    // read-only mode: the legend box the host shows or hides (display
    // only, never saved) is in the exports as on the screen
    for (const [ vueId, place ] of this._legendDisplay) {
      const vueGraphics = saved.graphique.vues?.[ vueId ];

      if (vueGraphics) {
        vueGraphics.legende = legendPlace(place);
      }
    }

    const model: HydratedModel = {
      ...hydrated,
      graphique: { ...hydrated.graphique, data: saved.graphique },
      documents: [
        ...(hydrated.documents || []).filter((doc) => kept.has(doc.chemin)),
        ...saved.nouvellesRelations.map((relation) => ({
          chemin: `nouvelles-relations/${ relation.cle }.yaml`,
          data: relation
        }))
      ],
      vues: saved.modele.vues
    };

    if (saved.modele.elements) {
      model.elements = saved.modele.elements;
    }

    if (saved.modele.relationships) {
      model.relationships = saved.modele.relationships;
    }

    return model;
  }

  on(event: string, listener: Listener): void {
    if (!this._listeners.has(event)) {
      this._listeners.set(event, new Set());
    }

    this._listeners.get(event)!.add(listener);
  }

  off(event: string, listener: Listener): void {
    this._listeners.get(event)?.delete(listener);
  }

  destroy(): void {
    if (this._onEscape) {
      window.removeEventListener('keydown', this._onEscape);
      this._onEscape = null;
    }
    if (this._onTab) {
      window.removeEventListener('keydown', this._onTab);
      this._onTab = null;
    }
    for (const [ type, listener, capture ] of this._rootListeners) {
      this._root.removeEventListener(type, listener, capture);
    }
    this._rootListeners = [];
    if (this._toolboxTimer) {
      clearTimeout(this._toolboxTimer);
      this._toolboxTimer = null;
    }
    this._resizeObserver?.disconnect();
    this._resizeObserver = null;
    this._viewer.destroy();
    this._toolbox?.destroy();
    this._grid?.destroy();
    this._viewTabs?.destroy();
    this._contextMenu.destroy();
    this._notice.destroy();
    this._listeners.clear();
  }

  private _emit(event: string, payload: unknown): void {
    for (const listener of this._listeners.get(event) || []) {
      try {
        listener(payload);
      } catch (error) {
        console.error(`écouteur « ${ event } » en erreur`, error);
      }
    }
  }
}


/** Default font of the diagram labels when no theme is reachable. */
export const DIAGRAM_FONT_DEFAULT = '\'IBM Plex Sans\', system-ui, sans-serif';

/**
 * Font of the labels drawn in the diagram: the `--ua-police-diagramme`
 * token as resolved on the canvas (the host may override it), else the
 * component default.
 */
/** Stable signature of a toolbox context (keys only). */
const NON_TEXT_INPUTS = new Set([
  'button', 'checkbox', 'color', 'file', 'image', 'radio', 'range',
  'reset', 'submit'
]);

/** A field where Ctrl + A / C / V act on text. */
function isTextField(target: EventTarget | undefined): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }

  if (target.isContentEditable ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement) {
    return true;
  }

  return target instanceof HTMLInputElement && !NON_TEXT_INPUTS.has(target.type);
}

/** Text selected on the page, in the component's shadow tree or not. */
function hasTextSelection(element: HTMLElement): boolean {
  const scope = element.getRootNode() as { getSelection?: () => Selection | null };
  const selection = scope.getSelection?.() || document.getSelection();

  return !!selection && !selection.isCollapsed && String(selection).trim() !== '';
}

function signatureOf(
    context: import('../contract/types.ts').ToolboxContext
): string {
  return JSON.stringify([
    context.vueId,
    [ ...(context.elements || []) ].sort(),
    [ ...(context.elementsVue || []) ].sort()
  ]);
}

function diagramFont(element: HTMLElement): string {
  const value = element.isConnected
    ? getComputedStyle(element).getPropertyValue('--ua-police-diagramme').trim()
    : '';

  return value || DIAGRAM_FONT_DEFAULT;
}

/** Keys of the notation palette, read from `--ua-notation-<key>`. */
export const NOTATION_KEYS = [
  'strategie', 'metier', 'application', 'technologie', 'physique',
  'implementation', 'motivation', 'autre', 'element', 'note',
  'trait', 'relation', 'texte', 'fond', 'erreur'
] as const;

/**
 * The notation palette as set by the theme: every `--ua-notation-*` token
 * resolved on the canvas. Unset tokens are left out (the renderer falls
 * back to its defaults, identical to the component stylesheet).
 */
function notationTokens(element: HTMLElement): Record<string, string> {
  const palette: Record<string, string> = {};

  if (!element.isConnected) {
    return palette;
  }

  const computed = getComputedStyle(element);

  for (const key of NOTATION_KEYS) {
    const value = computed.getPropertyValue(`--ua-notation-${ key }`).trim();

    if (value) {
      palette[key] = value;
    }
  }

  return palette;
}


/** The read-only editor of the export render twin (src/export/twin.ts). */
/**
 * Checks the list given to `setObjectsInError`: an array of keys
 * (texts). Throws a `TypeError` otherwise. Returns a copy.
 */
export function checkObjectsInError(cles: unknown): ObjectKey[] {
  if (!Array.isArray(cles) || cles.some((cle) => typeof cle !== 'string')) {
    throw new TypeError('setObjectsInError : la liste doit être un tableau de clés (textes)');
  }

  return [ ...cles ];
}

/** Space between the drawing (or the screen edge) and the legend box. */
const LEGEND_GAP = 40;

/** Whether two lists of ids are the same (absent: none). */
function sameIds(a: string[] | undefined, b: string[] | undefined): boolean {
  const left = a || [];
  const right = b || [];

  return left.length === right.length && left.every((id, index) => id === right[ index ]);
}

/** Whether a drawn element is a note (a view node of type Label). */
function isNote(element: any): boolean {
  const businessObject = element && element.businessObject;

  return !!businessObject && businessObject.hostNodeId !== undefined &&
    businessObject.type === 'Label';
}

/**
 * The render twin of an export: read-only, without the « non traduit »
 * mark, with the display state of the host (objects in error, style of
 * the relationships).
 */
function renderTwinEditor(
    container: HTMLElement,
    display: Pick<EditorOptions, 'objectsInError' | 'relationStyles'> = {}
): UrbanArchimateEditor {
  return new UrbanArchimateEditor({
    container, readOnly: true, propertyPanel: false, untranslatedMark: false,
    ...display
  });
}

/** Checks the answer of the `addView` delegate (see `_requestAddView`). */
function checkNewView(answer: unknown): NewView {
  const view = answer as Partial<NewView> | null;

  if (typeof view !== 'object' || view === null) {
    throw new TypeError('addView : la réponse doit être { nom, pointDeVue? } ou null');
  }

  if (typeof view.nom !== 'string' || !view.nom.trim()) {
    throw new TypeError('addView : « nom » doit être un texte non vide');
  }

  if (view.pointDeVue !== undefined && view.pointDeVue !== null &&
      typeof view.pointDeVue !== 'string') {
    throw new TypeError('addView : « pointDeVue » doit être un texte');
  }

  return {
    nom: view.nom.trim(),
    pointDeVue: view.pointDeVue ? view.pointDeVue.trim() || undefined : undefined
  };
}
