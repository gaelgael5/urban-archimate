import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');

/**
 * The published site redistributes the component (and the code it
 * bundles) plus the IBM Plex fonts: it serves their notices at
 * ./THIRD-PARTY-LICENSES.txt, linked from the page footer.
 */
function thirdPartyNotices() {
  return {
    name: 'urban-archimate-third-party-notices',
    generateBundle() {
      const fonts = [ 'ibm-plex-sans', 'ibm-plex-mono' ].map((font) => {
        const pkg = JSON.parse(readFileSync(
          resolve(ROOT, `node_modules/@fontsource/${ font }/package.json`), 'utf8'));
        const license = readFileSync(
          resolve(ROOT, `node_modules/@fontsource/${ font }/LICENSE`), 'utf8').trim();

        return [
          '-'.repeat(72),
          `${ pkg.name } ${ pkg.version } — ${ pkg.license } (demonstration site only)`,
          'https://github.com/IBM/plex',
          '-'.repeat(72),
          '',
          license,
          ''
        ].join('\n');
      });

      this.emitFile({
        type: 'asset',
        fileName: 'THIRD-PARTY-LICENSES.txt',
        source: [
          readFileSync(resolve(ROOT, 'THIRD-PARTY-LICENSES.txt'), 'utf8').trimEnd(),
          '',
          '',
          'Fonts of the demonstration site / polices du site de démonstration',
          '='.repeat(72),
          '',
          ...fonts
        ].join('\n')
      });
    }
  };
}

// build of the demonstration site (GitHub Pages)
export default defineConfig({
  root: resolve(import.meta.dirname),
  base: './',
  plugins: [ thirdPartyNotices() ],
  build: {
    outDir: resolve(import.meta.dirname, '../dist-site'),
    emptyOutDir: true
  }
});
