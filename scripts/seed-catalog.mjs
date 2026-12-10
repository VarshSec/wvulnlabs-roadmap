/**
 * seed-catalog.mjs
 * ----------------
 * Loads the catalogue into D1.
 *
 * Input : public/catalog.json (the normalised catalogue produced from the
 *         Phase 0 audit of the original application)
 * Output: SQL executed against the D1 database named by --db
 *
 * The seed is idempotent: every insert is an UPSERT on the canonical primary
 * key, so running it twice leaves the database in the same state.
 *
 * Usage:
 *   node scripts/seed-catalog.mjs [--db=wvlabos-dev] [--local] [--file=out.sql]
 */

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const hit = args.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
};
const flag = (name) => args.includes(`--${name}`);

const dbName = arg('db', 'wvlabos-dev');
const local = !flag('remote');
const catalogPath = resolve(arg('catalog', 'public/catalog.json'));
const outFile = resolve(arg('file', '.tmp/seed-catalog.sql'));

const catalog = JSON.parse(readFileSync(catalogPath, 'utf8'));
const now = new Date().toISOString();

/** Escape a value for a SQL string literal. */
function q(value) {
  if (value === null || value === undefined) return 'NULL';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : 'NULL';
  if (typeof value === 'boolean') return value ? '1' : '0';
  return `'${String(value).replace(/'/g, "''")}'`;
}

/** Build an INSERT ... ON CONFLICT statement. */
function upsert(table, columns, rows, conflict, updates) {
  if (rows.length === 0) return '';
  const parts = [];
  for (const row of rows) {
    const values = columns.map((c) => q(row[c])).join(', ');
    // A relation table with no updatable columns uses DO NOTHING.
    const conflictSql =
      updates.length > 0
        ? `ON CONFLICT(${conflict}) DO UPDATE SET ${updates.map((c) => `${c} = excluded.${c}`).join(', ')}`
        : `ON CONFLICT(${conflict}) DO NOTHING`;
    parts.push(`INSERT INTO ${table} (${columns.join(', ')}) VALUES (${values}) ${conflictSql};`);
  }
  return parts.join('\n');
}

const sql = [];

// ------------------------------------------------------------------ sources
sql.push(
  upsert(
    'sources',
    ['id', 'label', 'homepage', 'docs_url', 'api_base', 'requires_secret', 'created_at'],
    [
      { id: 'nvd', label: 'NVD / CVE', homepage: 'https://nvd.nist.gov', docs_url: 'https://nvd.nist.gov/developers/vulnerabilities', api_base: 'https://services.nvd.nist.gov/rest/json/cves/2.0', requires_secret: 'NVD_API_KEY', created_at: now },
      { id: 'github', label: 'GitHub', homepage: 'https://github.com', docs_url: 'https://docs.github.com/en/rest', api_base: 'https://api.github.com', requires_secret: 'GITHUB_TOKEN', created_at: now },
      { id: 'owasp', label: 'OWASP', homepage: 'https://owasp.org', docs_url: 'https://owasp.org/projects/', api_base: null, requires_secret: null, created_at: now },
      { id: 'portswigger', label: 'PortSwigger Web Security Academy', homepage: 'https://portswigger.net/web-security', docs_url: 'https://portswigger.net/web-security', api_base: null, requires_secret: null, created_at: now },
      { id: 'platforms', label: 'Practice environments', homepage: 'https://owasp.org/projects/', docs_url: 'https://owasp.org/projects/', api_base: null, requires_secret: null, created_at: now },
    ],
    'id',
    ['label', 'homepage', 'docs_url', 'api_base', 'requires_secret'],
  ),
);

// ---------------------------------------------------------------- categories
sql.push(
  upsert(
    'categories',
    ['id', 'name', 'description', 'sort_order'],
    (catalog.categories ?? []).map((c) => ({
      id: c.id,
      name: c.name,
      description: c.desc ?? '',
      sort_order: c.order ?? 0,
    })),
    'id',
    ['name', 'description', 'sort_order'],
  ),
);

// ----------------------------------------------------------------- platforms
// Two registries coexist in the source catalogue: `platformMeta` (25 entries —
// the ids the labs actually reference) and `platforms` (112 directory entries
// — the discovery pool). Both are seeded, and the directory entries are
// matched back to their meta id by display name so the foreign keys resolve.
const metaIdByName = new Map();
for (const [id, meta] of Object.entries(catalog.platformMeta ?? {})) {
  metaIdByName.set(String(meta?.name ?? id).toLowerCase(), id);
}

const platformRows = new Map();
for (const [id, meta] of Object.entries(catalog.platformMeta ?? {})) {
  platformRows.set(id, {
    id,
    name: String(meta?.name ?? id),
    url: '',
    platform_type: 'ONLINE_LAB',
    access_level: 'FREE',
    is_web: 0,
    note: '',
    color: String(meta?.c ?? '#aebab2'),
    tier: null,
    verified_source: 'catalogue platform metadata',
    verified_at: now,
    source_url: null,
    created_at: now,
    updated_at: now,
  });
}

for (const p of catalog.platforms ?? []) {
  const matched = metaIdByName.get(String(p.n).toLowerCase());
  const id = matched ?? slugify(p.n);
  const existing = platformRows.get(id);
  const row = {
    ...(existing ?? {
      id,
      name: p.n,
      url: p.u,
      platform_type: p.t,
      access_level: p.a,
      is_web: p.web ? 1 : 0,
      note: p.note ?? '',
      color: '#aebab2',
      tier: null,
      verified_source: 'catalogue directory (OWASP / project pages)',
      verified_at: now,
      source_url: p.u,
      created_at: now,
      updated_at: now,
    }),
    // The directory entry is richer than the bare metadata.
    url: p.u,
    name: p.n,
    platform_type: p.t,
    access_level: p.a,
    is_web: p.web ? 1 : 0,
    note: p.note ?? '',
    source_url: p.u,
    updated_at: now,
  };
  platformRows.set(id, row);
}

sql.push(
  upsert(
    'platforms',
    ['id', 'name', 'url', 'platform_type', 'access_level', 'is_web', 'note', 'color', 'tier', 'verified_source', 'verified_at', 'source_url', 'created_at', 'updated_at'],
    [...platformRows.values()],
    'id',
    ['name', 'url', 'platform_type', 'access_level', 'is_web', 'note', 'color', 'verified_source', 'verified_at', 'source_url', 'updated_at'],
  ),
);

// Every lab must reference a platform that exists.
const missingPlatforms = [
  ...new Set(
    (catalog.labs ?? [])
      .map((l) => l.plat ?? l.platformId ?? '')
      .filter((id) => id && !platformRows.has(id)),
  ),
];
if (missingPlatforms.length) {
  console.error(
    `\nERROR: ${missingPlatforms.length} lab platform id(s) have no platform row: ${missingPlatforms.join(', ')}\n` +
      'The catalogue and the platform registry are inconsistent — refusing to seed.',
  );
  process.exit(1);
}

// ------------------------------------------------------------ vulnerabilities
sql.push(
  upsert(
    'vulnerabilities',
    ['id', 'name', 'tag', 'family_id', 'curriculum_day', 'summary', 'points_json', 'quiz_json', 'brief_json', 'hints_json', 'method_text', 'topic_url', 'canonical_only', 'created_at', 'updated_at'],
    (catalog.vulnerabilities ?? []).map((v) => ({
      id: v.key,
      name: v.name,
      tag: v.tag ?? '',
      family_id: catalog.vulnCategory?.[v.key] ?? null,
      curriculum_day: v.day ?? null,
      summary: v.summary ?? '',
      points_json: JSON.stringify(v.points ?? []),
      quiz_json: JSON.stringify(v.quiz ?? []),
      brief_json: catalog.briefs?.[v.key] ? JSON.stringify(catalog.briefs[v.key]) : null,
      hints_json: JSON.stringify(catalog.hints?.[v.key] ?? []),
      method_text: catalog.methods?.[v.key] ?? null,
      topic_url: catalog.topicUrls?.[v.key] ?? null,
      canonical_only: v.canonicalOnly ? 1 : 0,
      created_at: now,
      updated_at: now,
    })),
    'id',
    ['name', 'tag', 'family_id', 'curriculum_day', 'summary', 'points_json', 'quiz_json', 'brief_json', 'hints_json', 'method_text', 'topic_url', 'canonical_only', 'updated_at'],
  ),
);

// ------------------------------------------------------------------- variants
sql.push(
  upsert(
    'variants',
    ['id', 'vulnerability_id', 'name', 'note'],
    (catalog.variants ?? []).map((v) => ({
      id: v.id,
      vulnerability_id: v.vulnerabilityId,
      name: v.name,
      note: v.note ?? null,
    })),
    'id',
    ['vulnerability_id', 'name', 'note'],
  ),
);

// ----------------------------------------------------------------- techniques
sql.push(
  upsert(
    'techniques',
    ['id', 'name', 'note'],
    (catalog.techniques ?? []).map((t) => ({ id: t.id, name: t.name, note: t.note ?? null })),
    'id',
    ['name', 'note'],
  ),
);

// The vulnerability -> technique relation is derived from the labs themselves,
// so the catalogue and the relation table always agree.
const vulnTech = { ...(catalog.vulnTech ?? {}) };
for (const l of catalog.labs ?? []) {
  const ids = l.techniqueIds ?? [];
  if (!ids.length) continue;
  const vk = l.v ?? l.vulnerabilityId;
  if (!vk) continue;
  vulnTech[vk] = [...new Set([...(vulnTech[vk] ?? []), ...ids])];
}

sql.push(
  upsert(
    'vuln_techniques',
    ['vulnerability_id', 'technique_id'],
    Object.entries(vulnTech).flatMap(([vk, ids]) =>
      (ids ?? []).map((id) => ({ vulnerability_id: vk, technique_id: id })),
    ),
    'vulnerability_id, technique_id',
    [],
  ),
);

// ----------------------------------------------------------------------- labs
sql.push(
  upsert(
    'labs',
    [
      'id', 'title', 'url', 'vulnerability_id', 'family_id', 'platform_id', 'platform_name',
      'resource_type', 'resource_note', 'lab_type', 'difficulty', 'category', 'subtype',
      'technology', 'access_level', 'estimated_minutes', 'environment', 'is_local',
      'individual_challenge', 'objective', 'attack_surface_json', 'blind_brief',
      'curriculum_day', 'tier', 'tags_json', 'variant_id', 'technique_ids_json',
      'is_linked', 'is_verified', 'verified_source', 'verification_date', 'verification_json',
      'platform_url', 'topic_url', 'run_command', 'quality', 'source_id', 'source_url',
      'created_at', 'updated_at',
    ],
    (catalog.labs ?? []).map((l) => ({
      id: l.id,
      title: l.title,
      url: l.url ?? null,
      vulnerability_id: l.v ?? l.vulnerabilityId ?? '',
      family_id: l.familyId ?? catalog.vulnCategory?.[l.v] ?? null,
      platform_id: l.plat ?? l.platformId ?? 'unknown',
      platform_name: catalog.platformMeta?.[l.plat ?? '']?.name ?? null,
      resource_type: l.resourceType ?? 'LAB',
      resource_note: l.resourceNote ?? null,
      lab_type: l.type ?? 'intermediate',
      difficulty: l.difficulty ?? l.diff ?? null,
      category: l.category ?? null,
      subtype: l.subtype ?? null,
      technology: l.technology ?? l.tech ?? null,
      access_level: l.acc ?? null,
      estimated_minutes: l.estimatedMinutes ?? l.est ?? null,
      environment: l.environment ?? (l.local ? 'local' : 'remote'),
      is_local: l.local || l.environment === 'local' ? 1 : 0,
      individual_challenge: l.individualChallenge === false ? 0 : 1,
      objective: l.objective ?? l.obj ?? null,
      attack_surface_json: JSON.stringify(l.attackSurface ?? l.as ?? []),
      blind_brief: l.blind ?? null,
      curriculum_day: l.curriculumDay ?? l.day ?? null,
      tier: l.tier ?? null,
      tags_json: JSON.stringify(l.tags ?? []),
      variant_id: l.variantId ?? null,
      technique_ids_json: JSON.stringify(l.techniqueIds ?? []),
      is_linked: l.linked === false ? 0 : 1,
      is_verified: l.verified ? 1 : 0,
      verified_source: l.verifiedSource ?? null,
      verification_date: l.verificationDate ?? null,
      verification_json: l.verification ? JSON.stringify(l.verification) : null,
      platform_url: l.platformUrl ?? null,
      topic_url: l.topicUrl ?? null,
      run_command: l.cmd ?? null,
      quality: l.quality ?? null,
      source_id: l.sourceId ?? null,
      source_url: l.sourceUrl ?? null,
      created_at: now,
      updated_at: now,
    })),
    'id',
    [
      'title', 'url', 'vulnerability_id', 'family_id', 'platform_id', 'platform_name',
      'resource_type', 'resource_note', 'lab_type', 'difficulty', 'category', 'subtype',
      'technology', 'access_level', 'estimated_minutes', 'environment', 'is_local',
      'individual_challenge', 'objective', 'attack_surface_json', 'blind_brief',
      'curriculum_day', 'tier', 'tags_json', 'variant_id', 'technique_ids_json',
      'is_linked', 'is_verified', 'verified_source', 'verification_date', 'verification_json',
      'platform_url', 'topic_url', 'run_command', 'quality', 'source_id', 'source_url',
      'updated_at',
    ],
  ),
);

// --------------------------------------------------------------- attack chains
sql.push(
  upsert(
    'attack_chains',
    ['id', 'title', 'difficulty', 'estimated_minutes', 'target_lab_id', 'objective', 'links_json', 'steps_json', 'why'],
    (catalog.chains ?? []).map((c) => ({
      id: c.id,
      title: c.title,
      difficulty: c.difficulty ?? null,
      estimated_minutes: c.est ?? null,
      target_lab_id: c.targetId ?? null,
      objective: c.objective ?? '',
      links_json: JSON.stringify(c.links ?? []),
      steps_json: JSON.stringify(c.steps ?? []),
      why: c.why ?? '',
    })),
    'id',
    ['title', 'difficulty', 'estimated_minutes', 'target_lab_id', 'objective', 'links_json', 'steps_json', 'why'],
  ),
);

// --------------------------------------------------------------- hunt content
sql.push(
  upsert(
    'hunt_stages',
    ['id', 'num', 'name', 'goal', 'mindset', 'look_json', 'mistakes_json', 'vulns_json', 'exercise'],
    (catalog.huntStages ?? []).map((s) => ({
      id: s.id,
      num: s.num ?? null,
      name: s.name,
      goal: s.goal ?? '',
      mindset: s.mindset ?? '',
      look_json: JSON.stringify(s.look ?? []),
      mistakes_json: JSON.stringify(s.mistakes ?? []),
      vulns_json: JSON.stringify(s.vulns ?? []),
      exercise: s.exercise ?? '',
    })),
    'id',
    ['num', 'name', 'goal', 'mindset', 'look_json', 'mistakes_json', 'vulns_json', 'exercise'],
  ),
);

sql.push(
  upsert(
    'hunts',
    ['id', 'title', 'url', 'vulnerability_id', 'platform_id', 'stage', 'skills_json', 'technology', 'objective', 'difficulty', 'estimated_minutes', 'run_command', 'verified_source'],
    (catalog.hunts ?? []).map((h) => ({
      id: h.id,
      title: h.title,
      url: h.url ?? null,
      vulnerability_id: h.v || null,
      platform_id: h.plat || null,
      stage: h.stage ?? null,
      skills_json: JSON.stringify(h.skills ?? []),
      technology: h.technology ?? null,
      objective: h.objective ?? '',
      difficulty: h.difficulty ?? null,
      estimated_minutes: h.est ?? null,
      run_command: h.cmd ?? null,
      verified_source: h.verifiedSource ?? null,
    })),
    'id',
    ['title', 'url', 'vulnerability_id', 'platform_id', 'stage', 'skills_json', 'technology', 'objective', 'difficulty', 'estimated_minutes', 'run_command', 'verified_source'],
  ),
);

sql.push(
  upsert(
    'assessments',
    ['id', 'title', 'objective', 'difficulty', 'estimated_minutes', 'phases_json'],
    (catalog.assessments ?? []).map((a) => ({
      id: a.id,
      title: a.title,
      objective: a.objective ?? '',
      difficulty: a.difficulty ?? null,
      estimated_minutes: a.est ?? null,
      phases_json: JSON.stringify(a.phases ?? []),
    })),
    'id',
    ['title', 'objective', 'difficulty', 'estimated_minutes', 'phases_json'],
  ),
);

sql.push(
  upsert(
    'bug_hunter_targets',
    ['id', 'title', 'url', 'objective', 'difficulty', 'estimated_minutes'],
    (catalog.bugHunterTargets ?? []).map((b) => ({
      id: b.id,
      title: b.title,
      url: b.url ?? null,
      objective: b.objective ?? '',
      difficulty: b.difficulty ?? null,
      estimated_minutes: b.est ?? null,
    })),
    'id',
    ['title', 'url', 'objective', 'difficulty', 'estimated_minutes'],
  ),
);

sql.push(
  upsert(
    'workbench_resources',
    ['id', 'title', 'url', 'category', 'iframe_allowed', 'is_neutral', 'vulns_json', 'verified_at'],
    (catalog.workbenchResources ?? []).map((w) => ({
      id: w.id,
      title: w.title,
      url: w.url,
      category: w.category,
      iframe_allowed: w.iframeAllowed === true ? 'true' : w.iframeAllowed === false ? 'false' : 'unknown',
      is_neutral: w.neutral ? 1 : 0,
      vulns_json: JSON.stringify(w.vulns ?? []),
      verified_at: now,
    })),
    'id',
    ['title', 'url', 'category', 'iframe_allowed', 'is_neutral', 'vulns_json', 'verified_at'],
  ),
);

// ------------------------------------------------------------------- metadata
sql.push(
  upsert(
    'catalog_meta',
    ['key', 'value', 'updated_at'],
    [
      { key: 'seeded_at', value: now, updated_at: now },
      { key: 'source', value: 'Phase 0 audit of web-vuln-lab-os-SOLO(9).html', updated_at: now },
      { key: 'review_types', value: JSON.stringify(catalog.reviewTypes ?? []), updated_at: now },
      {
        key: 'counts',
        value: JSON.stringify({
          labs: catalog.labs?.length ?? 0,
          vulnerabilities: catalog.vulnerabilities?.length ?? 0,
          platforms: catalog.platforms?.length ?? 0,
          categories: catalog.categories?.length ?? 0,
          variants: catalog.variants?.length ?? 0,
          techniques: catalog.techniques?.length ?? 0,
          chains: catalog.chains?.length ?? 0,
          hunts: catalog.hunts?.length ?? 0,
          huntStages: catalog.huntStages?.length ?? 0,
          assessments: catalog.assessments?.length ?? 0,
          bugHunterTargets: catalog.bugHunterTargets?.length ?? 0,
          workbenchResources: catalog.workbenchResources?.length ?? 0,
        }),
        updated_at: now,
      },
    ],
    'key',
    ['value', 'updated_at'],
  ),
);

// ------------------------------------------------------------ catalogue reset
// The catalogue is owned by the seed. Rows that are no longer in the catalogue
// are removed so the database always matches the audit exactly.
// User data is never touched — this only covers catalogue tables.
const catalogueIds = {
  labs: (catalog.labs ?? []).map((l) => l.id),
  vulnerabilities: (catalog.vulnerabilities ?? []).map((v) => v.key),
  categories: (catalog.categories ?? []).map((c) => c.id),
  platforms: [...platformRows.keys()],
  variants: (catalog.variants ?? []).map((v) => v.id),
  techniques: (catalog.techniques ?? []).map((t) => t.id),
  attack_chains: (catalog.chains ?? []).map((c) => c.id),
  hunt_stages: (catalog.huntStages ?? []).map((s) => s.id),
  hunts: (catalog.hunts ?? []).map((h) => h.id),
  assessments: (catalog.assessments ?? []).map((a) => a.id),
  bug_hunter_targets: (catalog.bugHunterTargets ?? []).map((b) => b.id),
  workbench_resources: (catalog.workbenchResources ?? []).map((w) => w.id),
};

const cleanup = [];
for (const [table, ids] of Object.entries(catalogueIds)) {
  if (!ids.length) {
    cleanup.push(`DELETE FROM ${table};`);
    continue;
  }
  const list = ids.map((id) => `'${String(id).replace(/'/g, "''")}'`).join(',');
  cleanup.push(`DELETE FROM ${table} WHERE id NOT IN (${list});`);
}

const body = [cleanup.join('\n'), ...sql.filter(Boolean)].join('\n');
mkdirSync(dirname(outFile), { recursive: true });
writeFileSync(outFile, body, 'utf8');
// The counts manifest is the contract between the seed and the validator, so
// the two can never disagree about what "correct" means.
const manifest = {
  seededAt: now,
  source: 'Phase 0 audit of web-vuln-lab-os-SOLO(9).html',
  counts: {
    labs: catalog.labs?.length ?? 0,
    vulnerabilities: catalog.vulnerabilities?.length ?? 0,
    categories: catalog.categories?.length ?? 0,
    platforms: platformRows.size,
    platformDirectoryEntries: catalog.platforms?.length ?? 0,
    platformMetadataEntries: Object.keys(catalog.platformMeta ?? {}).length,
    variants: catalog.variants?.length ?? 0,
    techniques: catalog.techniques?.length ?? 0,
    attack_chains: catalog.chains?.length ?? 0,
    hunt_stages: catalog.huntStages?.length ?? 0,
    hunts: catalog.hunts?.length ?? 0,
    assessments: catalog.assessments?.length ?? 0,
    bug_hunter_targets: catalog.bugHunterTargets?.length ?? 0,
    workbench_resources: catalog.workbenchResources?.length ?? 0,
    vuln_techniques: Object.values(vulnTech).reduce((n, ids) => n + ids.length, 0),
  },
};
const manifestPath = resolve(dirname(outFile), 'seed-catalog.counts.json');
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');

console.log(
  `seed SQL written to ${outFile} — ${(body.length / 1024).toFixed(0)} KB, ` +
    `${(catalog.labs ?? []).length} labs, ${(catalog.vulnerabilities ?? []).length} vulnerabilities, ` +
    `${platformRows.size} platforms (${catalog.platforms?.length ?? 0} directory + ` +
    `${Object.keys(catalog.platformMeta ?? {}).length} metadata, merged)`,
);
console.log(`counts manifest written to ${manifestPath}`);

if (flag('execute')) {
  const args2 = ['d1', 'execute', dbName, `--file=${outFile}`];
  if (!local) args2.push('--remote');
  console.log(`\n$ wrangler ${args2.join(' ')}`);
  // Call wrangler's CLI entry point directly — the npx shim does not accept
  // arguments containing shell metacharacters on Windows.
  const WRANGLER = resolve('node_modules/wrangler/bin/wrangler.js');
  execFileSync(process.execPath, [WRANGLER, ...args2], { stdio: 'inherit' });
  console.log('\nseed complete.');
}

/** Turn a platform display name into a stable slug. */
function slugify(name) {
  return String(name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}
