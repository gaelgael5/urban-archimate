import type { ModelView } from '../contract/types.ts';

export interface ViewTabsOptions {
  container: HTMLElement;

  onSelect: (vueId: string) => void;
  onAdd: (nom: string, pointDeVue?: string) => void;
  /**
   * Called on « + » before the tab bar opens its own form: true when
   * the host takes the gesture (its own dialog), and the form is not
   * shown. Asked at each click: the host delegates may change.
   */
  onAddRequest?: () => boolean;
  onRename: (vueId: string, nom: string) => void;
  onDelete: (vueId: string) => void;

  /** Read-only: the double click does not open the rename field. */
  readOnly?: boolean;
}

/**
 * The tab bar of the model views: switch, add (name + optional
 * ArchiMate viewpoint), rename (double click), delete (two-step
 * confirmation). The viewpoint of each view is displayed; what a
 * viewpoint allows is the host's business.
 */
export class ViewTabs {

  private _options: ViewTabsOptions;
  private _bar: HTMLElement;
  private _vues: ModelView[] = [];
  private _currentId: string | null = null;

  // what the tabs show (id, name, viewpoint of each view): while it does
  // not change, the tabs stay the same elements
  private _drawn = '';

  constructor(options: ViewTabsOptions) {
    this._options = options;

    this._bar = document.createElement('div');
    this._bar.className = 'ua-vues';
    options.container.appendChild(this._bar);

    this._render();
  }

  /**
   * Shows the views and the current one. When only the current view
   * changes, the tabs are not rebuilt, only the active mark moves: a
   * rebuild between the two clicks of a double click would replace
   * the element under the mouse, and the browser would never send
   * `dblclick` (bug c835b3d3). A rename field open stays open.
   */
  update(vues: ModelView[], currentId: string | null): void {
    this._vues = vues || [];
    this._currentId = currentId;

    if (tabsOf(this._vues) === this._drawn) {
      this._markActive();
    } else {
      this._render();
    }
  }

  destroy(): void {
    this._bar.remove();
  }

  private _render(): void {
    this._drawn = tabsOf(this._vues);
    this._bar.innerHTML = '';

    for (const vue of this._vues) {
      this._bar.appendChild(this._renderTab(vue));
    }

    this._bar.appendChild(this._renderAdd());
  }

  private _markActive(): void {
    for (const tab of this._bar.querySelectorAll<HTMLElement>('.ua-vue-onglet')) {
      tab.classList.toggle('ua-vue-active', tab.dataset.vueId === this._currentId);
    }
  }

  /** The view of a tab as last given (the tabs outlive an update). */
  private _vue(vueId: string): ModelView | undefined {
    return this._vues.find((vue) => vue.id === vueId);
  }

  private _renderTab(vue: ModelView): HTMLElement {
    const tab = document.createElement('div');
    tab.className = 'ua-vue-onglet';
    tab.dataset.vueId = vue.id;

    if (vue.id === this._currentId) {
      tab.classList.add('ua-vue-active');
    }

    const label = document.createElement('span');
    label.className = 'ua-vue-nom';
    label.textContent = vue.nom || vue.id;
    tab.appendChild(label);

    if (vue.point_de_vue) {
      const viewpoint = document.createElement('span');
      viewpoint.className = 'ua-vue-point-de-vue';
      viewpoint.textContent = vue.point_de_vue;
      viewpoint.title = `Point de vue : ${ vue.point_de_vue }`;
      tab.appendChild(viewpoint);
    }

    // a click shows the view; the view already shown is left alone (no
    // reload: zoom and position stay), and the second click of a double
    // click belongs to the rename gesture
    label.addEventListener('click', (event) => {
      if (event.detail > 1 || vue.id === this._currentId) {
        return;
      }

      this._options.onSelect(vue.id);
    });

    // rename on double click
    label.addEventListener('dblclick', () => {
      if (this._options.readOnly || !label.isConnected) {
        return;
      }

      const current = this._vue(vue.id) || vue;
      const input = document.createElement('input');
      input.className = 'ua-vue-renommer';
      input.value = current.nom || current.id;

      // the field closes once: Enter, Escape or leaving it
      let closed = false;

      const close = (nom: string | null) => {
        if (closed) {
          return;
        }

        closed = true;

        const shown = this._vue(vue.id) || current;

        if (nom && nom !== shown.nom) {
          this._options.onRename(vue.id, nom);
        }

        // no update came back (same name, or the rename was refused):
        // the name is shown again, in place — rebuilding the bar now
        // would replace the tab the mouse is clicking
        if (input.isConnected) {
          input.replaceWith(label);
        }
      };

      input.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
          close(input.value.trim());
        } else if (event.key === 'Escape') {
          close(null);
        }
      });
      input.addEventListener('blur', () => close(input.value.trim()));

      tab.replaceChild(input, label);
      input.focus();
      input.select();
    });

    // two-step delete confirmation (no native dialog)
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'ua-vue-supprimer';
    remove.title = 'Supprimer la vue';
    remove.textContent = '×';

    remove.addEventListener('click', () => {
      if (remove.dataset.confirm === '1') {
        this._options.onDelete(vue.id);
      } else {
        remove.dataset.confirm = '1';
        remove.textContent = 'Confirmer ?';
        remove.classList.add('ua-vue-supprimer-confirmation');

        setTimeout(() => {
          delete remove.dataset.confirm;
          remove.textContent = '×';
          remove.classList.remove('ua-vue-supprimer-confirmation');
        }, 3000);
      }
    });

    tab.appendChild(remove);

    return tab;
  }

  private _renderAdd(): HTMLElement {
    const wrapper = document.createElement('div');
    wrapper.className = 'ua-vue-ajout';

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'ua-vue-ajouter';
    button.title = 'Ajouter une vue';
    button.textContent = '+';

    button.addEventListener('click', () => {
      if (this._options.onAddRequest?.()) {
        return;
      }

      const form = document.createElement('form');
      form.className = 'ua-vue-ajout-formulaire';

      const nom = document.createElement('input');
      nom.placeholder = 'Nom de la vue';
      nom.name = 'nom';

      const pointDeVue = document.createElement('input');
      pointDeVue.placeholder = 'Point de vue (facultatif)';
      pointDeVue.name = 'point_de_vue';

      const ok = document.createElement('button');
      ok.type = 'submit';
      ok.textContent = 'Ajouter';

      form.appendChild(nom);
      form.appendChild(pointDeVue);
      form.appendChild(ok);

      form.addEventListener('submit', (event) => {
        event.preventDefault();

        if (nom.value.trim()) {
          this._options.onAdd(
            nom.value.trim(),
            pointDeVue.value.trim() || undefined);
        }
      });

      wrapper.replaceChild(form, button);
      nom.focus();
    });

    wrapper.appendChild(button);

    return wrapper;
  }
}

/** What the tabs show, to know whether they must be rebuilt. */
function tabsOf(vues: ModelView[]): string {
  return JSON.stringify(vues.map((vue) => [ vue.id, vue.nom, vue.point_de_vue ]));
}
