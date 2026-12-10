/**
 * A short message over the drawing (bottom left), read out by screen
 * readers: what a paste did, or why it failed. A plain report goes
 * away by itself; a report that names refused or left-aside objects
 * stays until closed, or until the next message.
 */

/** How long a plain report stays, in milliseconds. */
const PLAIN_DELAY = 6000;

export class Notice {

  private _container: HTMLElement;
  private _element: HTMLElement | null = null;
  private _timer: ReturnType<typeof setTimeout> | null = null;

  constructor(container: HTMLElement) {
    this._container = container;
  }

  /** Lines of the message shown, or an empty list. */
  get lines(): string[] {
    return this._element
      ? [ ...this._element.querySelectorAll('.ua-notice-line') ]
        .map((line) => line.textContent || '')
      : [];
  }

  /**
   * Shows the message (replacing the previous one). `persistent`: it
   * stays until closed; otherwise it goes away after a few seconds.
   * `error`: shown as an error.
   */
  show(lines: string[], options: { persistent?: boolean, error?: boolean } = {}): void {
    this.hide();

    const element = document.createElement('div');
    element.className = 'ua-notice' + (options.error ? ' ua-notice-error' : '');
    element.setAttribute('role', options.error ? 'alert' : 'status');

    const list = document.createElement('ul');
    list.className = 'ua-notice-lines';

    for (const texte of lines) {
      const line = document.createElement('li');
      line.className = 'ua-notice-line';
      line.textContent = texte;
      list.appendChild(line);
    }

    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'ua-notice-close';
    close.setAttribute('aria-label', 'Fermer le message');
    close.textContent = '×';
    close.addEventListener('click', () => this.hide());

    element.append(list, close);
    this._container.appendChild(element);
    this._element = element;

    if (!options.persistent && !options.error) {
      this._timer = setTimeout(() => this.hide(), PLAIN_DELAY);
    }
  }

  hide(): void {
    if (this._timer) {
      clearTimeout(this._timer);
      this._timer = null;
    }

    this._element?.remove();
    this._element = null;
  }

  destroy(): void {
    this.hide();
  }
}
