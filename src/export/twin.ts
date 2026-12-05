/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * The render twin of the exports: a read-only editor created off
 * screen, with the component's styles and the theme tokens of the
 * real element, that loads the LIVE state of the model and opens the
 * requested view — then is destroyed.
 *
 * One path for every case of the standard (§2): visible, hidden,
 * off screen, never attached; any view, without touching the view
 * the user sees, and without any event reaching the host (the twin
 * has no listener). The drawing goes through the exact code of the
 * screen, connection labels included.
 */

import type { HydratedModel } from '../contract/types.ts';
import { COMPONENT_STYLES, THEME_TOKENS } from '../web-component/styles.ts';

/** What the twin needs from an editor (UrbanArchimateEditor). */
export interface TwinEditor {
  load(model: HydratedModel): Promise<unknown>;
  setCurrentVue(vueId: string): Promise<void>;
  readonly currentVue: { id: string } | null;
  getDiagram(): any;
  destroy(): void;
}

export type TwinFactory = (container: HTMLElement) => TwinEditor;

/**
 * Runs `work` on the viewer of a twin showing `vueId`. The theme
 * tokens are copied from `tokenSource` when it is in a document.
 */
export async function withRenderTwin<T>(
    model: HydratedModel,
    vueId: string,
    tokenSource: Element | null,
    createEditor: TwinFactory,
    work: (viewer: any) => T | Promise<T>
): Promise<T> {

  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText = [
    'position:fixed', 'left:-100000px', 'top:0', 'width:1600px',
    'height:1200px', 'visibility:hidden', 'pointer-events:none',
    'overflow:hidden', 'z-index:-1'
  ].join(';');

  if (tokenSource && tokenSource.isConnected) {
    const computed = getComputedStyle(tokenSource);

    for (const token of THEME_TOKENS) {
      const value = computed.getPropertyValue(token).trim();

      if (value) {
        host.style.setProperty(token, value);
      }
    }
  }

  const shadow = host.attachShadow({ mode: 'open' });

  const style = document.createElement('style');
  style.textContent = COMPONENT_STYLES;
  shadow.appendChild(style);

  const container = document.createElement('div');
  container.className = 'ua-racine';
  shadow.appendChild(container);

  (document.body || document.documentElement).appendChild(host);

  let editor: TwinEditor | null = null;

  try {
    editor = createEditor(container);

    await editor.load(model);

    if (!editor.currentVue || editor.currentVue.id !== vueId) {
      await editor.setCurrentVue(vueId);
    }

    return await work(editor.getDiagram());
  } finally {
    editor?.destroy();
    host.remove();
  }
}
