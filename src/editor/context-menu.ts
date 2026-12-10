/**
 * Context menu of the drawing: the component opens its own menu on a
 * right click (instead of the browser's), at the place of the click,
 * always fully on screen.
 *
 * The entries are given when the menu opens, so each feature adds its
 * own (select all; copy and paste later) without rewriting the menu.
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

  /** What choosing the entry does (the menu is closed first). */
  run: () => void;
}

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

export class ContextMenu {

  private _container: HTMLElement;
  private _restoreFocus: (() => void) | undefined;
  private _menu: HTMLElement | null = null;

  private _onPointerDown = (event: PointerEvent) => {
    if (this._menu && !event.composedPath().includes(this._menu)) {
      this.close();
    }
  };

  private _onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this._closeAndRestoreFocus();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      this._moveFocus(event.key === 'ArrowDown' ? 1 : -1);
    }
  };

  private _onWindowChange = () => {
    this.close();
  };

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
  open(entries: ContextMenuEntry[], clientX: number, clientY: number): void {
    this.close();

    const menu = document.createElement('div');
    menu.className = 'ua-context-menu';
    menu.setAttribute('role', 'menu');

    // no browser menu over the component's menu
    menu.addEventListener('contextmenu', (event) => event.preventDefault());

    for (const entry of entries) {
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

      if (entry.shortcut) {
        const shortcut = document.createElement('span');
        shortcut.className = 'ua-context-menu-shortcut';
        shortcut.textContent = entry.shortcut;
        button.appendChild(shortcut);
      }

      button.addEventListener('click', () => {
        this._closeAndRestoreFocus();
        entry.run();
      });

      menu.appendChild(button);
    }

    menu.style.left = `${ clientX }px`;
    menu.style.top = `${ clientY }px`;

    this._container.appendChild(menu);
    this._menu = menu;

    this._keepInWindow(menu, clientX, clientY);

    window.addEventListener('pointerdown', this._onPointerDown, true);
    window.addEventListener('keydown', this._onKeyDown, true);
    window.addEventListener('blur', this._onWindowChange);
    window.addEventListener('resize', this._onWindowChange);

    this._enabledEntries()[ 0 ]?.focus({ preventScroll: true });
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

    this._menu.remove();
    this._menu = null;
  }

  destroy(): void {
    this.close();
  }

  private _closeAndRestoreFocus(): void {
    this.close();
    this._restoreFocus?.();
  }

  /** Moves the menu so that it stays fully inside the window. */
  private _keepInWindow(menu: HTMLElement, clientX: number, clientY: number): void {
    const { width, height } = menu.getBoundingClientRect();

    const maxLeft = window.innerWidth - width - EDGE_MARGIN;
    const maxTop = window.innerHeight - height - EDGE_MARGIN;

    menu.style.left = `${ Math.max(EDGE_MARGIN, Math.min(clientX, maxLeft)) }px`;
    menu.style.top = `${ Math.max(EDGE_MARGIN, Math.min(clientY, maxTop)) }px`;
  }

  private _enabledEntries(): HTMLButtonElement[] {
    return this._menu
      ? Array.from(this._menu.querySelectorAll<HTMLButtonElement>(
        '.ua-context-menu-entry:not(:disabled)'))
      : [];
  }

  /** Arrow keys: focus the next (or previous) enabled entry, wrapping. */
  private _moveFocus(step: number): void {
    const entries = this._enabledEntries();

    if (!entries.length) {
      return;
    }

    const root = this._menu!.getRootNode() as Document | ShadowRoot;
    const current = entries.indexOf(root.activeElement as HTMLButtonElement);
    const next = current === -1
      ? (step > 0 ? 0 : entries.length - 1)
      : (current + step + entries.length) % entries.length;

    entries[ next ].focus({ preventScroll: true });
  }
}
