/**
 * Writes schema/export-capabilities.json from the component's own
 * capabilities (src/export/capabilities.ts): the twin file the Python
 * package publishes as static/export-capabilities.json, so a server
 * can announce the formats without a browser (urban-* standard §1.1).
 *
 * Run by `npm run build`; a browser test checks that the element
 * returns exactly this file, and the CI that it is committed up to
 * date.
 *
 * Usage: npx vite-node scripts/export-capabilities.mjs
 */

import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { exportCapabilities } from '../src/export/capabilities.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUTPUT = join(ROOT, 'schema/export-capabilities.json');

writeFileSync(OUTPUT, `${ JSON.stringify(exportCapabilities(), null, 2) }\n`);

console.log('schema/export-capabilities.json écrit');
