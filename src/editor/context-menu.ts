/**
 * Context menu of the drawing: the component opens its own menu on a
 * right click (instead of the browser's), at the place of the click,
 * always fully on screen.
 *
 * The entries are given when the menu opens, so each feature adds its
 * own (select all; copy and paste; align) without rewriting the menu.
 * An entry can open a submenu (beside it, on hover, click, Enter,
 * Space or the right arrow); separators split entries into groups.
 */

/** One entry of the context menu. */
export interface ContextMenuEntry {

  /** Stable identifier of the entry (`data-entry` attribute). */
  id: string;

  /** Text of the entry. */
  label: string;

  /** Keyboard shortcut written next to the label (display only). */
  shortcut?: string;

  /** A disabled entry is greyed out and cannot be chosen. */
  disabled?: boolean;

  /**
   * What choosing the entry does (the menu is closed first). Absent on
   * an entry that opens a submenu.
   */
  run?: () => void;

  /** The entries of the submenu this entry opens. */
  entries?: ContextMenuItem[];
}

/** A line between two groups of entries. */
export interface ContextMenuSeparator {
  separator: true;
}

export type ContextMenuItem = ContextMenuEntry | ContextMenuSeparator;

export interface ContextMenuOptions {

  /** Where the menu element goes (inside the component). */
  container: HTMLElement;

  /**
   * Gives the focus back to the drawing when the menu closes from the
   * keyboard or by choosing an entry (not on a click elsewhere: the
   * focus goes where the click went).
   */
  restoreFocus?: () => void;
}

/** Gap kept between the menu and the edges of the window, in pixels. */
const EDGE_MARGIN = 4;

const isSeparator = (item: ContextMenuItem): item is ContextMenuSeparator =>
  (item as ContextMenuSeparator).separator === true;

export class ContextMenu {

  private _container: HTMLElement;
  private _restoreFocus: (() => void) | undefined;
  private _menu: HTMLElement | null = null;

  /** The open submenu, and the entry that opened it. */
  private _submenu: HTMLElement | null = null;
  private _submenuParent: HTMLButtonElement | null = null;

  private _onPointerDown = (event: PointerEvent) => {
    const path = event.composedPath();

    if (this._menu && !path.includes(this._menu) &&
        !(this._submenu && path.includes(this._submenu))) {
      this.close();
    }
  };

  private _onKeyDown = (event: KeyboardEvent) => {
    const inSubmenu = !!this._submenu && this._submenu.contains(this._activeElement());

    if (event.key === 'Escape' || (event.key === 'ArrowLeft' && inSubmenu)) {
      event.preventDefault();
      event.stopPropagation();

      if (inSubmenu) {
        // back to the entry that opened it
        const parent = this._submenuParent;
        this._closeSubmenu();
        parent?.focus({ preventScroll: true });
      } else {
        this._closeAndRestoreFocus();
      }
    } else if (event.key === 'ArrowRight' && !inSubmenu) {
      const active = this._activeElement();

      if (active instanceof HTMLButtonElement && active.dataset.submenu !== undefined) {
        event.preventDefault();
        this._openSubmenu(active, true);
      }
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      this._moveFocus(
        inSubmenu ? this._submenu! : this._menu!,
        event.key === 'ArrowDown' ? 1 : -1);
    }
  };

  private _onWindowChange = () => {
    this.close();
  };

  /** Submenus of the open menu, by the id of the entry opening each. */
  private _submenus = new Map<string, ContextMenuItem[]>();

  constructor(options: ContextMenuOptions) {
    this._container = options.container;
    this._restoreFocus = options.restoreFocus;
  }

  /** Whether the menu is shown. */
  get isOpen(): boolean {
    return !!this._menu;
  }

  /**
   * Opens the menu at the given point of the window (a menu already
   * open is replaced), moved back inside the window when it would
   * overflow an edge. The first enabled entry takes the focus.
   */
  open(entries: ContextMenuItem[], clientX: number, clientY: number): void {
    this.close();

    const menu = this._build(entries, false);

    menu.style.left = `${ clientX }px`;
    menu.style.top = `${ clientY }px`;

    this._container.appendChild(menu);
    this._menu = menu;

    this._keepInWindow(menu, clientX, clientY);

    window.addEventListener('pointerdown', this._onPointerDown, true);
    window.addEventListener('keydown', this._onKeyDown, true);
    window.addEventListener('blur', this._onWindowChange);
    window.addEventListener('resize', this._onWindowChange);

    this._enabledEntries(menu)[ 0 ]?.focus({ preventScroll: true });
  }

  /** Closes the menu; nothing happens when it is not open. */
  close(): void {
    if (!this._menu) {
      return;
    }

    window.removeEventListener('pointerdown', this._onPointerDown, true);
    window.removeEventListener('keydown', this._onKeyDown, true);
    window.removeEventListener('blur', this._onWindowChange);
    window.removeEventListener('resize', this._onWindowChange);

    this._closeSubmenu();
    this._submenus.clear();

    this._menu.remove();
    this._menu = null;
  }

  destroy(): void {
    this.close();
  }

  /** The element of a menu (the main menu, or a submenu). */
  private _build(items: ContextMenuItem[], submenu: boolean): HTMLElement {
    const menu = document.createElement('div');
    menu.className = submenu ? 'ua-context-menu ua-context-submenu' : 'ua-context-menu';
    menu.setAttribute('role', 'menu');

    // no browser menu over the component's menu
    menu.addEventListener('contextmenu', (event) => event.preventDefault());

    items.forEach((item, index) => {
      if (isSeparator(item)) {
        // never at the start, the end, or twice in a row
        const previous = items[ index - 1 ];
        const next = items[ index + 1 ];

        if (previous && next && !isSeparator(previous)) {
          const line = document.createElement('div');
          line.className = 'ua-context-menu-separator';
          line.setAttribute('role', 'separator');
          menu.appendChild(line);
        }

        return;
      }

      menu.appendChild(this._buildEntry(item, submenu));
    });

    return menu;
  }

  private _buildEntry(entry: ContextMenuEntry, inSubmenu: boolean): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'ua-context-menu-entry';
    button.setAttribute('role', 'menuitem');
    button.dataset.entry = entry.id;
    button.disabled = !!entry.disabled;

    const label = document.createElement('span');
    label.className = 'ua-context-menu-label';
    label.textContent = entry.label;
    button.appendChild(label);

    if (entry.entries) {
      // an entry that opens a submenu (submenus do not nest)
      this._submenus.set(entry.id, entry.entries);
      button.dataset.submenu = entry.id;
      button.setAttribute('aria-haspopup', 'menu');
      button.setAttribute('aria-expanded', 'false');

      const arrow = document.createElement('span');
      arrow.className = 'ua-context-menu-arrow';
      arrow.setAttribute('aria-hidden', 'true');
      arrow.textContent = '›';
      button.appendChild(arrow);

      button.addEventListener('click', () => {
        this._openSubmenu(button, true);
      });

      button.addEventListener('mouseenter', () => {
        if (!button.disabled) {
          this._openSubmenu(button, false);
        }
      });

      return button;
    }

    if (entry.shortcut) {
      const shortcut = document.createElement('span');
      shortcut.className = 'ua-context-menu-shortcut';
      shortcut.textContent = entry.shortcut;
      button.appendChild(shortcut);
    }

    if (!inSubmenu) {
      // hovering another entry of the main menu closes the submenu
      button.addEventListener('mouseenter', () => {
        this._closeSubmenu();
      });
    }

    button.addEventListener('click', () => {
      this._closeAndRestoreFocus();
      entry.run?.();
    });

    return button;
  }

  /**
   * Opens the submenu of an entry beside it (on its right, or on the
   * left of the menu when there is no room); `focus`: its first
   * enabled entry takes the focus (keyboard, click).
   */
  private _openSubmenu(parent: HTMLButtonElement, focus: boolean): void {
    const items = this._submenus.get(parent.dataset.submenu || '');

    if (!items || parent.disabled) {
      return;
    }

    if (this._submenuParent !== parent) {
      this._closeSubmenu();

      const submenu = this._build(items, true);
      submenu.dataset.submenuOf = parent.dataset.submenu;

      this._container.appendChild(submenu);
      this._submenu = submenu;
      this._submenuParent = parent;
      parent.setAttribute('aria-expanded', 'true');
      parent.classList.add('ua-context-menu-entry-open');

      this._placeSubmenu(submenu, parent);
    }

    if (focus) {
      this._enabledEntries(this._submenu!)[ 0 ]?.focus({ preventScroll: true });
    }
  }

  private _closeSubmenu(): void {
    if (this._submenuParent) {
      this._submenuParent.setAttribute('aria-expanded', 'false');
      this._submenuParent.classList.remove('ua-context-menu-entry-open');
    }

    this._submenu?.remove();
    this._submenu = null;
    this._submenuParent = null;
  }

  private _closeAndRestoreFocus(): void {
    this.close();
    this._restoreFocus?.();
  }

  /** Beside its entry, fully inside the window. */
  private _placeSubmenu(submenu: HTMLElement, parent: HTMLElement): void {
    const entry = parent.getBoundingClientRect();
    const menu = this._menu!.getBoundingClientRect();
    const { width, height } = submenu.getBoundingClientRect();

    let left = menu.right - 2;

    if (left + width > window.innerWidth - EDGE_MARGIN) {
      left = menu.left - width + 2;
    }

    const maxTop = window.innerHeight - height - EDGE_MARGIN;

    submenu.style.left = `${ Math.max(EDGE_MARGIN, left) }px`;
    submenu.style.top = `${ Math.max(EDGE_MARGIN, Math.min(entry.top - 4, maxTop)) }px`;
  }

  /** Moves the menu so that it stays fully inside the window. */
  private _keepInWindow(menu: HTMLElement, clientX: number, clientY: number): void {
    const { width, height } = menu.getBoundingClientRect();

    const maxLeft = window.innerWidth - width - EDGE_MARGIN;
    const maxTop = window.innerHeight - height - EDGE_MARGIN;

    menu.style.left = `${ Math.max(EDGE_MARGIN, Math.min(clientX, maxLeft)) }px`;
    menu.style.top = `${ Math.max(EDGE_MARGIN, Math.min(clientY, maxTop)) }px`;
  }

  private _enabledEntries(menu: HTMLElement): HTMLButtonElement[] {
    return Array.from(menu.querySelectorAll<HTMLButtonElement>(
      '.ua-context-menu-entry:not(:disabled)'));
  }

  /** The focused element, inside the component's shadow root. */
  private _activeElement(): Element | null {
    const root = (this._menu?.getRootNode() || document) as Document | ShadowRoot;

    return root.activeElement;
  }

  /** Arrow keys: focus the next (or previous) enabled entry, wrapping. */
  private _moveFocus(menu: HTMLElement, step: number): void {
    const entries = this._enabledEntries(menu);

    if (!entries.length) {
      return;
    }

    const current = entries.indexOf(this._activeElement() as HTMLButtonElement);
    const next = current === -1
      ? (step > 0 ? 0 : entries.length - 1)
      : (current + step + entries.length) % entries.length;

    entries[ next ].focus({ preventScroll: true });
  }
}
