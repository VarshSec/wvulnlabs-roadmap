/**
 * fix-characters.mjs
 * ------------------
 * Repairs the mojibake that a few source files picked up when a shell
 * round-trip decoded UTF-8 as Windows-1252 and re-encoded it.
 *
 * The mapping is **explicit**: each entry lists the exact code-point
 * sequence the corruption produced and the character it should decode to.
 * The patterns are built from code points rather than written literally, so
 * this file cannot itself be damaged by the same class of bug.
 *
 * A file is only rewritten when:
 *   - the repair applies cleanly, and
 *   - no corruption marker remains, and
 *   - the result is still valid UTF-8.
 *
 * Usage: node scripts/fix-characters.mjs [--check]
 */

import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const CHECK_ONLY = process.argv.includes('--check');

/** Build a string from code points. */
const cp = (...points) => String.fromCodePoint(...points);

/**
 * The corruption patterns.
 *
 * `from` is the sequence of characters the broken decode produced;
 * `to` is the character the original UTF-8 bytes decode to.
 */
const REPLACEMENTS = [
  // ↑ U+2191 — original bytes E2 86 91
  { from: cp(0xe2, 0x2020, 0x2018), to: '↑' },
  // ↓ U+2193 — original bytes E2 86 93
  { from: cp(0xe2, 0x2020, 0x201c), to: '↓' },
  // ← U+2190 — original bytes E2 86 90
  { from: cp(0xe2, 0x2020, 0x0090), to: '←' },
  // — U+2014 — original bytes E2 80 94
  { from: cp(0xe2, 0x20ac, 0x201d), to: '—' },
  // · U+00B7 — original bytes C2 B7
  { from: cp(0x00c2, 0x00b7), to: '·' },
  // ▶ U+25B6 — original bytes E2 96 B6
  { from: cp(0xe2, 0x2013, 0x00b6), to: '▶' },
  // … U+2026 — original bytes E2 80 A6
  { from: cp(0xe2, 0x20ac, 0x00a6), to: '…' },
  // " U+201C — original bytes E2 80 9C
  { from: cp(0xe2, 0x20ac, 0x0153), to: '“' },
  // " U+201D — original bytes E2 80 9D
  { from: cp(0xe2, 0x20ac, 0x009d), to: '”' },
  // ❚ U+275A — original bytes E2 9D A1
  { from: cp(0xe2, 0x009d, 0x0161), to: '❚' },
  // → U+218F — a doubly corrupted → U+2192
  { from: cp(0x218f), to: '→' },
];

/** Characters that only survive a broken decode. */
const CORRUPTION = new RegExp(`[${REPLACEMENTS.map((r) => r.from[0]).join('')}]`);

const SKIP_DIRS = new Set([
  'node_modules', 'dist', '.git', '.wrangler', '.tmp',
  'coverage', 'test-results', 'playwright-report', 'docs', 'catalog',
]);

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx|css|mjs|js|json|html)$/.test(name)) out.push(p);
  }
  return out;
}

let fixed = 0;
let checked = 0;

for (const file of walk('.')) {
  const original = readFileSync(file, 'utf8');
  let text = original.charCodeAt(0) === 0xfeff ? original.slice(1) : original;

  for (const { from, to } of REPLACEMENTS) {
    text = text.split(from).join(to);
  }

  if (text === original) continue;

  checked++;
  if (CORRUPTION.test(text)) {
    console.log(`SKIP  ${file} — a corruption marker remains`);
    continue;
  }
  if (text.includes('\uFFFD')) {
    console.log(`SKIP  ${file} — the repair introduced a replacement character`);
    continue;
  }

  if (CHECK_ONLY) {
    console.log(`WOULD FIX  ${file}`);
  } else {
    writeFileSync(file, text, 'utf8');
    console.log(`FIXED ${file}`);
  }
  fixed++;
}

console.log(`\n${checked} file(s) changed; ${fixed} ${CHECK_ONLY ? 'would be ' : ''}fixed.`);
