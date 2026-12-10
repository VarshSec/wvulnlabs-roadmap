/**
 * package-zip.mjs
 * ---------------
 * Packs the project into a single zip archive.
 *
 * The archive contains the source, the migrations, the scripts, the tests and
 * the documentation, plus the built `dist/` output so the archive can be
 * deployed as-is.
 *
 * Deliberately excluded: `node_modules` (reinstall with `npm ci`), `.git`,
 * `.wrangler` (local D1 state), `.tmp` and the test artefacts.
 *
 * Usage: node scripts/package-zip.mjs [output.zip]
 */

import { createWriteStream, existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { deflateRawSync, crc32 } from 'node:zlib';
import { join, relative, resolve, sep } from 'node:path';

const OUT = resolve(process.argv[2] ?? 'wvlabos.zip');
const ROOT = resolve('.');

const INCLUDE = [
  'src',
  'shared',
  'functions',
  'migrations',
  'scripts',
  'tools',
  'tests',
  'docs',
  'public',
  'catalog',
  'dist',
];

const FILES = [
  'index.html',
  'package.json',
  'package-lock.json',
  'vite.config.ts',
  'vitest.config.ts',
  'playwright.config.ts',
  'tsconfig.base.json',
  'tsconfig.app.json',
  'tsconfig.functions.json',
  'tsconfig.node.json',
  'eslint.config.js',
  'wrangler.jsonc',
  'wrangler.dev.jsonc',
  '.gitignore',
  'README.md',
];

/** Walk a directory and collect files. */
function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

// ---------------------------------------------------------------- collect
const files = [];
for (const dir of INCLUDE) {
  for (const f of walk(resolve(dir))) files.push(f);
}
for (const f of FILES) {
  const full = resolve(f);
  if (existsSync(full)) files.push(full);
}

// De-duplicate and normalise to forward-slash paths.
const seen = new Set();
const entries = [];
for (const full of files) {
  const rel = relative(ROOT, full).split(sep).join('/');
  if (seen.has(rel)) continue;
  seen.add(rel);
  entries.push({ path: rel, data: readFileSync(full) });
}
entries.sort((a, b) => (a.path < b.path ? -1 : 1));

// ------------------------------------------------------------------- zip
/** Convert a DOS date/time to the fields the zip format uses. */
function dosDateTime(date) {
  const year = Math.max(1980, date.getFullYear());
  return {
    time:
      (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2),
    date: ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate(),
  };
}

const now = new Date();
const { time, date } = dosDateTime(now);

const localParts = [];
const centralParts = [];
let offset = 0;

for (const entry of entries) {
  const nameBytes = Buffer.from(entry.path, 'utf8');
  const crc = crc32(entry.data) >>> 0;
  const deflated = deflateRawSync(entry.data, { level: 9 });

  // Store uncompressed when compression would make it bigger.
  const useDeflate = deflated.length < entry.data.length;
  const body = useDeflate ? deflated : entry.data;
  const method = useDeflate ? 8 : 0;

  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4); // version needed
  local.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
  local.writeUInt16LE(method, 8);
  local.writeUInt16LE(time, 10);
  local.writeUInt16LE(date, 12);
  local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(body.length, 18);
  local.writeUInt32LE(entry.data.length, 22);
  local.writeUInt16LE(nameBytes.length, 26);
  local.writeUInt16LE(0, 28);
  localParts.push(local, nameBytes, body);

  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(20, 4); // version made by
  central.writeUInt16LE(20, 6); // version needed
  central.writeUInt16LE(0x0800, 8);
  central.writeUInt16LE(method, 10);
  central.writeUInt16LE(time, 12);
  central.writeUInt16LE(date, 14);
  central.writeUInt32LE(crc, 16);
  central.writeUInt32LE(body.length, 20);
  central.writeUInt32LE(entry.data.length, 24);
  central.writeUInt16LE(nameBytes.length, 28);
  central.writeUInt16LE(0, 30); // extra
  central.writeUInt16LE(0, 32); // comment
  central.writeUInt16LE(0, 34); // disk
  central.writeUInt16LE(0, 36); // internal attrs
  // 0o100644 (regular file, 0644) in the high 16 bits, shifted unsigned so
  // the value stays inside the unsigned 32-bit range.
  central.writeUInt32LE((0o100644 << 16) >>> 0, 38);
  central.writeUInt32LE(offset, 42);
  centralParts.push(central, nameBytes);

  offset += local.length + nameBytes.length + body.length;
}

const central = Buffer.concat(centralParts);
const end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0);
end.writeUInt16LE(0, 4);
end.writeUInt16LE(0, 6);
end.writeUInt16LE(entries.length, 8);
end.writeUInt16LE(entries.length, 10);
end.writeUInt32LE(central.length, 12);
end.writeUInt32LE(offset, 16);
end.writeUInt16LE(0, 20);

const out = createWriteStream(OUT);
out.write(Buffer.concat(localParts));
out.write(central);
out.write(end);
out.end();

await new Promise((resolvePromise, reject) => {
  out.on('close', resolvePromise);
  out.on('error', reject);
});

const size = statSync(OUT).size;
console.log(
  `wrote ${OUT} — ${entries.length} files, ${(size / 1024 / 1024).toFixed(2)} MB ` +
    `(uncompressed ${(entries.reduce((n, e) => n + e.data.length, 0) / 1024 / 1024).toFixed(2)} MB)`,
);
