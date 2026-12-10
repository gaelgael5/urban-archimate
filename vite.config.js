import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const { version } = JSON.parse(
  readFileSync(resolve(import.meta.dirname, 'package.json'), 'utf8'));

// the built file travels alone (hosts serve it as is): it names its
// license and points to the third-party notices shipped beside it
const banner = `/*! urban-archimate ${ version } | MIT License | see LICENSE and NOTICE
 * Bundles third-party code (diagram-js, moddle, ajv, js-yaml, preact,
 * archimate-js, ...) under MIT, ISC, BSD-3-Clause and Apache-2.0
 * licenses: see THIRD-PARTY-LICENSES.txt shipped with this file. */`;

export default defineConfig({
  build: {
    lib: {
      entry: resolve(import.meta.dirname, 'src/index.ts'),
      name: 'UrbanArchimate',
      fileName: 'urban-archimate',
      formats: [ 'es' ]
    },
    sourcemap: true,
    rolldownOptions: {
      output: { banner }
    }
  }
});
