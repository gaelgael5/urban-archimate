import type { ToolGroup } from '../contract/types.ts';

/** A tool armed for placement. */
export interface ArmedTool {

  /**
   * 'host' (drop delegate) | 'generic' (generic element, no delegate)
   * | 'note' | 'cadre'.
   */
  kind: string;

  /** Tool key (host and generic tools). */
  cle?: string;

  /** Type of a generic tool. */
  generique?: { type: string, archimate: string };

  /** Label of the tool (the default name of a generic element). */
  libelle?: string;
}

export interface ToolboxOptions {

  /** Element the toolbox panel is rendered into. */
  container: HTMLElement;

  /** Called when a tool is selected (armed) or cleared (null). */
  onArm: (tool: ArmedTool | null) => void;

  /** Called when a tool is dragged and dropped (viewport coordinates). */
  onDrop?: (tool: ArmedTool, clientX: number, clientY: number) => void;

  /** Called when the panel is collapsed (true) or reopened (false). */
  onCollapse?: (repliee: boolean) => void;

  /**
   * Accordion mode: every group starts collapsed, opening one folds
   * the one that was open (at most one open at a time). Off by
   * default: groups are independent and start open.
   */
  accordeon?: boolean;
}

/**
 * The toolbox panel. Its whole content comes from the host (groups,
 * labels, icons, keys); the component itself only adds the view tools
 * (note and group frame), which never reach the host. No catalogue of
 * icons or types is embedded.
 */
export class Toolbox {

  private _container: HTMLElement;
  private _onArm: ToolboxOptions['onArm'];
  private _onDrop: ToolboxOptions['onDrop'];
  private _onCollapse: ToolboxOptions['onCollapse'];

  private _groups: ToolGroup[] = [];
  private _filter = '';

  /** Collapsed groups, by ToolGroup id — survives setGroups. */
  private _groupesReplies = new Set<string>();

  /** Accordion mode: the only open group (null: all collapsed). */
  private _accordeon = false;
  private _groupeOuvert: string | null = null;
  private _armed: { element: HTMLElement, tool: ArmedTool } | null = null;
  private _armMessage = '';
  private _suppressClick = false;

  private _list: HTMLElement;
  private _status: HTMLElement;

  constructor(options: ToolboxOptions) {
    this._container = options.container;
    this._onArm = options.onArm;
    this._onDrop = options.onDrop;
    this._onCollapse = options.onCollapse;
    this._accordeon = !!options.accordeon;

    this._container.classList.add('ua-toolbox');

    // header: the collapse button; collapsed, the whole panel goes
    // away and the host of the panel shows its own reopen control
    const header = document.createElement('div');
    header.className = 'ua-toolbox-entete';

    const collapse = document.createElement('button');
    collapse.type = 'button';
    collapse.className = 'ua-toolbox-replier';
    collapse.title = 'Masquer la boîte à outils';
    collapse.textContent = '‹';
    collapse.addEventListener('click', () => this.setCollapsed(true));

    header.appendChild(collapse);
    this._container.appendChild(header);

    const search = document.createElement('input');
    search.type = 'search';
    search.placeholder = 'Rechercher un outil…';
    search.className = 'ua-toolbox-recherche';
    search.addEventListener('input', () => {
      this._filter = search.value.trim().toLowerCase();
      this._render();
    });
    this._container.appendChild(search);

    this._list = document.createElement('div');
    this._list.className = 'ua-toolbox-groupes';
    this._container.appendChild(this._list);

    this._status = document.createElement('div');
    this._status.className = 'ua-toolbox-statut';
    this._container.appendChild(this._status);

    this._render();
  }

  /** Replaces the host groups (after load or a view change). */
  setGroups(groups: ToolGroup[]): void {
    this._groups = groups || [];

    // accordion: the open group stays open while it still exists;
    // gone, everything is collapsed (new groups arrive collapsed)
    if (this._accordeon && this._groupeOuvert !== null) {
      const ids = this._groups.map((group) => group.id || group.libelle || '');
      ids.push('__vue');

      if (!ids.includes(this._groupeOuvert)) {
        this._groupeOuvert = null;
      }
    }

    this._render();
  }

  /** Accordion mode: collapses every group (used on a model load). */
  collapseAll(): void {
    if (this._accordeon) {
      this._groupeOuvert = null;
      this._render();
    }
  }

  /** Shows the busy indicator while the host answers a drop. */
  setBusy(busy: boolean): void {
    this._status.classList.toggle('ua-toolbox-occupe', busy);
    this._status.textContent = busy ? 'Pose en cours…' : '';
  }

  /** Displays an error message (e.g. from the host). */
  showError(message: string): void {
    this._status.classList.remove('ua-toolbox-occupe');
    this._status.textContent = message;
    this._status.classList.add('ua-toolbox-erreur');
  }

  clearError(): void {
    this._status.textContent = '';
    this._status.classList.remove('ua-toolbox-erreur');
  }

  /** Collapses the panel entirely, or brings it back. */
  setCollapsed(repliee: boolean): void {
    this._container.classList.toggle('ua-toolbox-repliee', repliee);
    this._onCollapse?.(repliee);
  }

  /** Clears the armed tool (after a placement or an escape). */
  disarm(): void {
    if (this._armed) {
      this._armed.element.classList.remove('ua-outil-arme');
      this._armed = null;
    }

    // only clear the status when it still shows the arming hint
    if (this._armMessage && this._status.textContent === this._armMessage) {
      this._status.textContent = '';
    }
    this._armMessage = '';
  }

  destroy(): void {
    this._container.classList.remove('ua-toolbox', 'ua-toolbox-repliee');
    this._container.innerHTML = '';
  }

  private _arm(element: HTMLElement, tool: ArmedTool, libelle: string): void {
    if (this._armed && this._armed.element === element) {
      // clicking the armed tool again disarms it
      this.disarm();
      this._onArm(null);
      return;
    }

    this.disarm();
    this.clearError();

    element.classList.add('ua-outil-arme');
    this._armed = { element, tool };

    this._armMessage =
      `Cliquez sur le dessin pour poser « ${ libelle } » (Échap pour annuler).`;
    this._status.textContent = this._armMessage;

    this._onArm(tool);
  }

  /**
   * Drag of a tool button: past a small threshold the button follows
   * the pointer as a ghost, and releasing it hands the drop point to
   * the host of the panel. A plain click (no movement) still arms.
   */
  private _beginDrag(
      button: HTMLElement,
      entry: { tool: ArmedTool, libelle: string },
      down: PointerEvent
  ): void {

    const threshold = 6;
    let ghost: HTMLElement | null = null;

    const move = (event: PointerEvent) => {
      if (!ghost) {
        if (Math.hypot(event.clientX - down.clientX,
          event.clientY - down.clientY) < threshold) {
          return;
        }

        ghost = document.createElement('div');
        ghost.className = 'ua-outil-fantome';
        ghost.textContent = entry.libelle;
        this._container.appendChild(ghost);

        button.classList.add('ua-outil-glisse');

        try {
          button.setPointerCapture(down.pointerId);
        } catch {
          // synthetic pointers (tests) cannot be captured; the window
          // listeners still see every move and the release
        }
      }

      ghost.style.left = `${ event.clientX + 12 }px`;
      ghost.style.top = `${ event.clientY + 12 }px`;
    };

    const up = (event: PointerEvent) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);

      if (!ghost) {
        return; // no movement: the click event will arm the tool
      }

      ghost.remove();
      button.classList.remove('ua-outil-glisse');

      // the browser fires a click on the capturing button right after
      // pointerup: it must not arm the tool we just dropped
      this._suppressClick = true;
      setTimeout(() => { this._suppressClick = false; }, 0);

      if (event.type === 'pointerup') {
        this._onDrop!(entry.tool, event.clientX, event.clientY);
      }
    };

    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  }

  private _render(): void {
    // a re-render (refreshed groups) keeps the armed tool
    const arme = this._armed ? this._armed.tool : null;

    this._list.innerHTML = '';
    this._armed = null;

    for (const group of this._groups) {
      this._renderGroup(
        group.id || group.libelle || '',
        group.libelle || group.id,
        (group.outils || []).map((outil) => ({
          tool: (outil.generique
            ? {
              kind: 'generic',
              cle: outil.cle,
              libelle: outil.libelle,
              generique: { type: outil.generique.type, archimate: outil.generique.archimate }
            }
            : { kind: 'host', cle: outil.cle }) as ArmedTool,
          libelle: outil.libelle,
          icone: outil.icone
        })));
    }

    // view tools, provided by the component itself
    this._renderGroup('__vue', 'Vue', [
      { tool: { kind: 'note' }, libelle: 'Note', icone: undefined },
      { tool: { kind: 'cadre' }, libelle: 'Cadre de regroupement', icone: undefined }
    ]);

    if (arme) {
      // the same tool, in the refreshed groups, stays armed; if it
      // is gone, the host of the panel is told the arming dropped
      const bouton = this._list.querySelector<HTMLElement>(arme.cle
        ? `.ua-outil[data-cle="${ arme.cle }"]`
        : `.ua-outil[data-kind="${ arme.kind }"]`);

      if (bouton) {
        bouton.classList.add('ua-outil-arme');
        this._armed = { element: bouton, tool: arme };
      } else {
        this._onArm(null);
      }
    }
  }

  private _renderGroup(
      id: string,
      libelle: string,
      entries: { tool: ArmedTool, libelle: string, icone?: string }[]
  ): void {

    const visible = entries.filter((entry) =>
      !this._filter || entry.libelle.toLowerCase().includes(this._filter));

    // under a text filter, a group without a match stays out
    if (this._filter && !visible.length) {
      return;
    }

    // a matching filter shows its tools even in a collapsed group;
    // clearing it brings each group back to its remembered state
    const replie = !this._filter && (this._accordeon
      ? (id !== this._groupeOuvert || !entries.length)
      : (this._groupesReplies.has(id) || !entries.length));

    const section = document.createElement('div');
    section.className = 'ua-toolbox-groupe' +
      (replie ? ' ua-toolbox-groupe-replie' : '');

    const header = document.createElement('button');
    header.type = 'button';
    header.className = 'ua-toolbox-groupe-titre';
    header.setAttribute('aria-expanded', String(!replie));
    header.disabled = !entries.length;

    const chevron = document.createElement('span');
    chevron.className = 'ua-toolbox-chevron';
    chevron.textContent = replie ? '▸' : '▾';
    header.appendChild(chevron);

    const texte = document.createElement('span');
    texte.textContent = libelle;
    header.appendChild(texte);

    const compte = document.createElement('span');
    compte.className = 'ua-toolbox-compte';
    compte.textContent = String(entries.length);
    header.appendChild(compte);

    header.dataset.groupe = id;

    header.addEventListener('click', () => {
      if (this._filter) {
        return; // le filtre prime : les états reviennent en l'effaçant
      }

      if (this._accordeon) {
        // ouvrir un groupe replie celui qui était ouvert
        this._groupeOuvert = this._groupeOuvert === id ? null : id;
        this._render();

        // le re-rendu ne doit pas perdre le focus clavier
        for (const bouton of this._list.querySelectorAll<HTMLElement>(
          '.ua-toolbox-groupe-titre')) {
          if (bouton.dataset.groupe === id) {
            bouton.focus();
            break;
          }
        }
        return;
      }

      const nouveau = !this._groupesReplies.has(id);

      if (nouveau) {
        this._groupesReplies.add(id);
      } else {
        this._groupesReplies.delete(id);
      }

      section.classList.toggle('ua-toolbox-groupe-replie', nouveau);
      header.setAttribute('aria-expanded', String(!nouveau));
      chevron.textContent = nouveau ? '▸' : '▾';
    });

    section.appendChild(header);

    for (const entry of visible) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'ua-outil';
      button.title = entry.libelle;

      if (entry.tool.cle) {
        button.dataset.cle = entry.tool.cle;
      }
      button.dataset.kind = entry.tool.kind;

      // a generic tool (mock-up) looks like what it places: dashed
      if (entry.tool.kind === 'generic') {
        button.classList.add('ua-outil-generique');
      }

      const icon = document.createElement('span');
      icon.className = 'ua-outil-icone';

      if (entry.icone) {
        if (entry.icone.trim().startsWith('<svg')) {
          icon.innerHTML = entry.icone;
        } else {
          const img = document.createElement('img');
          img.src = entry.icone;
          img.alt = '';
          icon.appendChild(img);
        }
      }

      const label = document.createElement('span');
      label.className = 'ua-outil-libelle';
      label.textContent = entry.libelle;

      button.appendChild(icon);
      button.appendChild(label);

      button.addEventListener('click', () => {
        if (this._suppressClick) {
          this._suppressClick = false;
          return;
        }
        this._arm(button, entry.tool, entry.libelle);
      });

      if (this._onDrop) {
        button.addEventListener('pointerdown', (event) => {
          if (event.button === 0) {
            this._beginDrag(button, entry, event);
          }
        });
      }

      section.appendChild(button);
    }

    this._list.appendChild(section);
  }
}
