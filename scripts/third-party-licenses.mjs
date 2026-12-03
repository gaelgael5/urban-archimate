/**
 * Writes THIRD-PARTY-LICENSES.txt: the license (and NOTICE) texts of
 * every package actually bundled into dist/urban-archimate.js, plus
 * the archimate-js code this repository incorporates.
 *
 * The list comes from the bundle's sourcemap, not from package.json:
 * a dependency that stops being bundled leaves the file, and a new
 * transitive one enters it, without anyone editing a list by hand.
 *
 * It also checks that every bundled package is named in the license
 * synthesis (docs/licenses.md and docs/licences.md), so the human
 * documentation cannot silently fall behind the bundle.
 *
 * Usage (after `vite build`): node scripts/third-party-licenses.mjs
 */

import {
  copyFileSync, existsSync, readFileSync, readdirSync, writeFileSync
} from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
const SOURCEMAP = join(DIST, 'urban-archimate.js.map');
const OUTPUT = 'THIRD-PARTY-LICENSES.txt';
const SYNTHESES = [ 'docs/licenses.md', 'docs/licences.md' ];

const fail = (message) => {
  console.error(`third-party-licenses: ${ message }`);
  process.exit(1);
};

if (!existsSync(SOURCEMAP)) {
  fail('dist/urban-archimate.js.map is missing: run `vite build` first');
}

// package directories that contributed at least one source file; the
// LAST node_modules segment wins, so nested versions stay distinct
const packageDirs = new Set();

for (const source of JSON.parse(readFileSync(SOURCEMAP, 'utf8')).sources) {
  const absolute = resolve(DIST, source);
  const marker = `${ sep }node_modules${ sep }`;
  const index = absolute.lastIndexOf(marker);

  if (index === -1) {
    continue;
  }

  const rest = absolute.slice(index + marker.length).split(sep);
  const name = rest[ 0 ].startsWith('@') ? `${ rest[ 0 ] }/${ rest[ 1 ] }` : rest[ 0 ];

  packageDirs.add(join(absolute.slice(0, index + marker.length), name));
}

const repositoryUrl = (pkg) => {
  let url = typeof pkg.repository === 'string'
    ? pkg.repository
    : (pkg.repository && pkg.repository.url) || pkg.homepage || '';

  url = url.replace(/^git\+/, '').replace(/^git:\/\//, 'https://')
    .replace(/\.git$/, '');

  // "owner/repo" shorthand means GitHub
  if (/^[\w.-]+\/[\w.-]+$/.test(url)) {
    url = `https://github.com/${ url }`;
  }

  return url;
};

const filesMatching = (dir, pattern) => readdirSync(dir)
  .filter((file) => pattern.test(file))
  .sort()
  .map((file) => readFileSync(join(dir, file), 'utf8').trim());

const entries = [ ...packageDirs ].map((dir) => {
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  const licenses = filesMatching(dir, /^(licen[cs]e|copying)/i);

  if (!licenses.length) {
    fail(`${ pkg.name } ${ pkg.version } ships no LICENSE file: check its terms by hand`);
  }

  return {
    name: pkg.name,
    version: pkg.version,
    license: typeof pkg.license === 'string' ? pkg.license : 'see text',
    url: repositoryUrl(pkg),
    texts: licenses,
    notices: filesMatching(dir, /^notice/i)
  };
}).sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version));

// the code incorporated from archimate-js lives in lib/ (not in
// node_modules): its notice comes from NOTICE
entries.unshift({
  name: 'archimate-js',
  version: '0.0.4 (commit 9c73897, incorporated in lib/)',
  license: 'MIT',
  url: 'https://github.com/archimodel/archimate-js',
  texts: [ `MIT License

Copyright (c) 2022 Vincent Boulet

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.` ],
  notices: []
});

// the synthesis must name every bundled package
const missing = [];

for (const file of SYNTHESES) {
  const path = join(ROOT, file);
  const text = existsSync(path) ? readFileSync(path, 'utf8') : '';

  for (const entry of entries) {
    if (!text.includes(`\`${ entry.name }\``)) {
      missing.push(`${ entry.name } (${ file })`);
    }
  }
}

if (missing.length) {
  fail(`bundled packages missing from the license synthesis: ${ missing.join(', ') }`);
}

const RULE = '-'.repeat(72);

const lines = [
  'urban-archimate — third-party licenses / licences tierces',
  '='.repeat(72),
  'Generated by scripts/third-party-licenses.mjs from the bundle sourcemap.',
  'Généré par scripts/third-party-licenses.mjs à partir de la sourcemap.',
  '',
  'urban-archimate.js bundles code from the projects below. Their licenses',
  'require the following notices to accompany every copy of that code.',
  '',
  'urban-archimate.js embarque du code des projets ci-dessous. Leurs',
  'licences exigent que les notices suivantes accompagnent chaque copie.',
  '',
  'urban-archimate itself: MIT License, see LICENSE and NOTICE.',
  'urban-archimate lui-même : licence MIT, voir LICENSE et NOTICE.',
  '',
  'Summary / Résumé',
  '',
  ...entries.map((entry) => `  ${ entry.name } ${ entry.version } — ${ entry.license }`),
  ''
];

for (const entry of entries) {
  lines.push(RULE, `${ entry.name } ${ entry.version } — ${ entry.license }`);

  if (entry.url) {
    lines.push(entry.url);
  }

  lines.push(RULE, '', ...entry.texts.flatMap((text) => [ text, '' ]));

  for (const notice of entry.notices) {
    lines.push('NOTICE', '', notice, '');
  }
}

const content = `${ lines.join('\n').trimEnd() }\n`;

writeFileSync(join(ROOT, OUTPUT), content);
copyFileSync(join(ROOT, OUTPUT), join(DIST, OUTPUT));

console.log(`${ OUTPUT }: ${ entries.length } projects`);
