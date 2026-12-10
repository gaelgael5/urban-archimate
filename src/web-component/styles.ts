/**
 * Styles of the component's shadow DOM, shared by the custom element
 * and by the off-screen render twin of the exports (same styles, same
 * drawing).
 */

import diagramCss from 'diagram-js/assets/diagram-js.css?inline';
import uiCss from '../../assets/urban-archimate-ui.css?inline';

const COMPONENT_CSS = `
:host {
  display: block;
  width: 100%;
  height: 100%;
  font-family: var(--ua-police, system-ui, sans-serif);
}

.ua-racine {
  width: 100%;
  height: 100%;
}

/* minimal context pad glyphs (no embedded icon catalogue) */
.ua-pad-relier::before {
  content: '→';
  font-weight: 700;
}

.ua-pad-retirer::before {
  content: '✕';
  font-weight: 700;
}
`;

export const COMPONENT_STYLES = [ diagramCss, uiCss, COMPONENT_CSS ].join('\n');

/** Every theme token the component declares (`--ua-*`). */
export const THEME_TOKENS: string[] = Array.from(
  new Set(Array.from(uiCss.matchAll(/(--ua-[a-z0-9-]+)\s*:/g), (match) => match[ 1 ]))
).sort();
