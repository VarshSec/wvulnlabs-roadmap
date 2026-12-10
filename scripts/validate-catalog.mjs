/**
 * validate-catalog.mjs
 * --------------------
 * Verifies that the seeded D1 catalogue matches the Phase 0 audit exactly.
 *
 * This is the integrity gate: if the counts differ from the source, the seed
 * is wrong and the deployment must not proceed.
 *
 * The expected counts come from the seed's own counts manifest, so the seed
 * and the validator can never disagree about what "correct" means.
 *
 * Usage:
 *   node scripts/validate-catalog.mjs [--db=wvlabos-dev] [--local]
 */

import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const hit = args.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
};
const local = !args.includes('--remote');
const dbName = arg('db', 'wvlabos-dev');
const manifestPath = resolve(arg('manifest', '.tmp/seed-catalog.counts.json'));

if (!existsSync(manifestPath)) {
  console.error(
    `Missing ${manifestPath}. Run: node scripts/seed-catalog.mjs --file=.tmp/seed-catalog.sql`,
  );
  process.exit(1);
}

const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
const expected = {
  labs: manifest.counts.labs,
  vulnerabilities: manifest.counts.vulnerabilities,
  categories: manifest.counts.categories,
  platforms: manifest.counts.platforms,
  variants: manifest.counts.variants,
  techniques: manifest.counts.techniques,
  attack_chains: manifest.counts.attack_chains,
  hunt_stages: manifest.counts.hunt_stages,
  hunts: manifest.counts.hunts,
  assessments: manifest.counts.assessments,
  bug_hunter_targets: manifest.counts.bug_hunter_targets,
  workbench_resources: manifest.counts.workbench_resources,
  vuln_techniques: manifest.counts.vuln_techniques,
};

/**
 * Run wrangler directly through its CLI entry point.
 * Calling the binary avoids the npx shim, which does not accept arguments
 * containing shell metacharacters on Windows.
 */
const WRANGLER = resolve('node_modules/wrangler/bin/wrangler.js');

/** Run a query against D1 and return its rows. */
function sql(query) {
  const args2 = ['d1', 'execute', dbName, `--command=${query}`, '--json'];
  if (local) args2.push('--local');
  else args2.push('--remote');
  const out = execFileSync(process.execPath, [WRANGLER, ...args2], { encoding: 'utf8' });
  const parsed = JSON.parse(out);
  return Array.isArray(parsed) ? parsed[0]?.results ?? [] : parsed?.results ?? [];
}

/** Read a single count. */
function count(table) {
  return Number(sql(`SELECT COUNT(*) AS n FROM ${table}`)[0]?.n ?? 0);
}

const actual = {};
for (const table of Object.keys(expected)) actual[table] = count(table);

const mismatches = [];
for (const table of Object.keys(expected)) {
  if (actual[table] !== expected[table]) {
    mismatches.push({ table, expected: expected[table], actual: actual[table] });
  }
}

// Referential integrity checks.
const orphanVuln = Number(
  sql('SELECT COUNT(*) AS n FROM labs l LEFT JOIN vulnerabilities v ON v.id = l.vulnerability_id WHERE v.id IS NULL')[0]
    ?.n ?? 0,
);
const orphanPlatform = Number(
  sql('SELECT COUNT(*) AS n FROM labs l LEFT JOIN platforms p ON p.id = l.platform_id WHERE p.id IS NULL')[0]?.n ?? 0,
);
const labResources = Number(sql("SELECT COUNT(*) AS n FROM labs WHERE resource_type = 'LAB'")[0]?.n ?? 0);
const distinctLabPlatforms = Number(sql('SELECT COUNT(DISTINCT platform_id) AS n FROM labs')[0]?.n ?? 0);

console.log('\nCATALOG VALIDATION');
console.log('-------------------');
for (const table of Object.keys(expected)) {
  const ok = actual[table] === expected[table];
  console.log(
    `${ok ? 'ok  ' : 'FAIL'} ${table.padEnd(22)} expected ${String(expected[table]).padStart(4)}  actual ${String(actual[table]).padStart(4)}`,
  );
}

console.log(`\nindividual LAB records:        ${labResources}`);
console.log(`platform rows seeded:           ${actual.platforms}`);
console.log(`  directory entries:            ${manifest.counts.platformDirectoryEntries}`);
console.log(`  metadata entries:             ${manifest.counts.platformMetadataEntries}`);
console.log(`  (merged by display name)`);
console.log(`distinct platforms used by labs:${String(distinctLabPlatforms).padStart(4)}`);
console.log(`orphan lab -> vulnerability:    ${orphanVuln}`);
console.log(`orphan lab -> platform:         ${orphanPlatform}`);

if (mismatches.length > 0 || orphanVuln > 0 || orphanPlatform > 0) {
  console.error('\nCATALOG VALIDATION FAILED');
  for (const m of mismatches) {
    console.error(`  ${m.table}: expected ${m.expected}, got ${m.actual}`);
  }
  process.exit(1);
}

console.log('\nCATALOG VALIDATION PASSED — the seeded catalogue matches the audit exactly.');
