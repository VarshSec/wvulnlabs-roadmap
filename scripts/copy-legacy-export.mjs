/**
 * copy-legacy-export.mjs
 * ----------------------
 * The legacy exporter is a standalone page that must be served from the same
 * origin as the application so it can read the browser's own storage. Its
 * source lives in tools/; this copies it into the static output directory.
 */

import { copyFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const source = resolve('tools/legacy-export.html');
const target = resolve('public/legacy-export.html');

mkdirSync(resolve('public'), { recursive: true });
copyFileSync(source, target);
console.log(`copied ${source} -> ${target}`);
