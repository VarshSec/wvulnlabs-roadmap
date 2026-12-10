/**
 * extract-catalog.mjs
 * -------------------
 * Phase 0 audit tool.
 *
 * Reads the ORIGINAL single-file application (web-vuln-lab-os-SOLO(9).html),
 * extracts its embedded static catalog declarations, evaluates them in an
 * isolated Node VM (no DOM, no network), and emits a machine-readable
 * catalog snapshot plus an integrity report.
 *
 * The original HTML files are NEVER modified by this script.
 *
 * Usage:  node tools/extract-catalog.mjs "<path-to-html>" [outDir]
 */

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { parse } from 'acorn';

const srcPath = resolve(process.argv[2] ?? '');
const outDir = resolve(process.argv[3] ?? 'catalog');
mkdirSync(outDir, { recursive: true });

const html = readFileSync(srcPath, 'utf8');

// ---------------------------------------------------------------- extract script
const scriptStart = html.indexOf('<script>');
const scriptEnd = html.lastIndexOf('</script>');
if (scriptStart < 0 || scriptEnd < 0) throw new Error('no inline <script> block found');
const script = html.slice(scriptStart + '<script>'.length, scriptEnd);

/**
 * Split the inline script into top-level statements using a real JS parser.
 * A hand-rolled scanner breaks on regex literals (the original file contains
 * several), so we use acorn and slice the source by node start/end offsets.
 */
function splitTopLevel(src) {
  const ast = parse(src, { ecmaVersion: 2022, sourceType: 'script', locations: false });
  return ast.body
    .map((node) => src.slice(node.start, node.end))
    .map((s) => s.trim())
    .filter(Boolean);
}

const statements = splitTopLevel(script);

const sandbox = { console, Math, Date, JSON, Object, Array, String, Number, Boolean, Set, Map, RegExp, Error, isNaN, parseInt, parseFloat };
sandbox.globalThis = sandbox;
sandbox.window = sandbox;
vm.createContext(sandbox);

const extracted = {};
const failed = [];
const executed = [];

function runStatement(stmt, label) {
  try {
    const asVar = stmt.replace(/^(const|let|var)\s+/, 'var ');
    vm.runInContext(asVar, sandbox, { filename: `${label}.js` });
    executed.push(label);
    return true;
  } catch (e) {
    failed.push(`${label}: ${e.message}`);
    return false;
  }
}

// --- pass 1: plain data declarations -----------------------------------------
const SIMPLE = [
  ['TOPIC_URL', 'const TOPIC_URL ='],
  ['WEB_VULNS', 'const WEB_VULNS ='],
  ['PLAT', 'const PLAT ='],
  ['PLATFORMS', 'const PLATFORMS ='],
  ['VULN_HINTS', 'const VULN_HINTS ='],
  ['VULN_METHOD', 'const VULN_METHOD ='],
  ['VULN_BRIEF_A', 'const VULN_BRIEF_A ='],
  ['VULN_BRIEF_B', 'const VULN_BRIEF_B ='],
  ['RESOURCE_LABEL', 'const RESOURCE_LABEL ='],
  ['CURATED_RESOURCE', 'const CURATED_RESOURCE ='],
  ['CATEGORIES', 'const CATEGORIES ='],
  ['VULN_CATEGORY', 'const VULN_CATEGORY ='],
  ['ATTACK_CHAINS', 'const ATTACK_CHAINS ='],
  ['ASSESSMENTS', 'const ASSESSMENTS ='],
  ['BUG_HUNTER_TARGETS', 'const BUG_HUNTER_TARGETS ='],
  ['HUNT_STAGES', 'const HUNT_STAGES ='],
  ['VULN_HUNT', 'const VULN_HUNT ='],
  ['HUNTS', 'const HUNTS ='],
  ['CANON_EXTRA', 'const CANON_EXTRA ='],
  ['VARIANTS', 'const VARIANTS ='],
  ['TECHNIQUES', 'const TECHNIQUES ='],
  ['VULN_TECH', 'const VULN_TECH ='],
  ['WORKBENCH_RESOURCES', 'const WORKBENCH_RESOURCES ='],
  ['REVIEW_TYPES', 'const REVIEW_TYPES ='],
  ['REVIEW_STEPS', 'const REVIEW_STEPS ='],
  ['MASTERY_WEIGHTS', 'const MASTERY_WEIGHTS ='],
  ['WEAK_CATEGORIES', 'const WEAK_CATEGORIES ='],
  ['EVIDENCE_TYPES', 'const EVIDENCE_TYPES ='],
  ['SCRIPT_PAYLOAD', 'var SCRIPT_PAYLOAD='],
  ['decisionChecks', 'const decisionChecks='],
];
for (const [name, prefix] of SIMPLE) {
  const stmt = statements.find((s) => s.startsWith(prefix) || new RegExp(`^(const|let|var)\\s+${name}\\s*=`).test(s));
  if (!stmt) { failed.push(`${name}: statement not found (${prefix})`); continue; }
  runStatement(stmt, name);
  if (sandbox[name] !== undefined) extracted[name] = sandbox[name];
}

// --- pass 2: LAB_DB (declared array + follow-up push statements) -------------
{
  const decl = statements.find((s) => /^const\s+LAB_DB\s*=/.test(s));
  if (!decl) failed.push('LAB_DB: declaration not found');
  else {
    runStatement(decl, 'LAB_DB');
    const pushes = statements.filter((s) => /^LAB_DB\.(push|unshift)\b/.test(s) || /^LAB_DB\s*=/.test(s));
    for (const p of pushes) {
      const before = (sandbox.LAB_DB ?? []).length;
      const ok = runStatement(p, `LAB_DB_push_${executed.length}`);
      const after = (sandbox.LAB_DB ?? []).length;
      if (process.env.DEBUG_EXTRACT) {
        console.error(`[push] ok=${ok} ${before} -> ${after} :: ${p.slice(0, 60).replace(/\n/g, ' ')}`);
      }
    }
    extracted.LAB_DB = sandbox.LAB_DB;
  }
}

// --- pass 3: helper functions needed by normalizeDB() ------------------------
for (const fn of ['tierOf', 'inferVariant', 'platName', 'variantsFor']) {
  const stmt = statements.find((s) => s.startsWith(`function ${fn}(`));
  if (stmt) runStatement(stmt, fn); else failed.push(`${fn}: function not found`);
}
// VARIANT_BY_ID index (needed by variantsFor) and VULN_BY_KEY index.
for (const idx of ['VARIANT_BY_ID', 'VULN_BY_KEY']) {
  const stmt = statements.find((s) => new RegExp(`^(const|let|var)\\s+${idx}\\s*=`).test(s));
  if (stmt) runStatement(stmt, idx); else failed.push(`${idx}: not found`);
}
// index-building follow-up statements (e.g. WEB_VULNS.forEach(v=>VULN_BY_KEY[v.key]=v))
for (const idx of ['VARIANT_BY_ID', 'VULN_BY_KEY']) {
  const stmt = statements.find((s) => new RegExp(`^[A-Z_]+\\.forEach\\(.*\\b${idx}\\b`).test(s));
  if (stmt) runStatement(stmt, `${idx}_index`); else failed.push(`${idx}: index statement not found`);
}

// --- pass 4: replicate the app's boot-time normalizeDB() ---------------------
// The original application mutates every lab record at boot (defaults for
// difficulty, environment, tier, resourceType, objective, platformUrl, ...).
// We replicate that exactly so the extracted catalog matches runtime truth.
{
  const normalize = `
function labVulnName(l){ return (VULN_BY_KEY[l.v] && VULN_BY_KEY[l.v].name) || l.v; }
function normalizeDB(){
  LAB_DB.forEach(function(l){
    if(l.v==='nosql'){ var _t=(l.title||'').toLowerCase(); if(/ldap/.test(_t)) l.v='ldap'; else if(/xpath|xml\\/xpath|xml injection/.test(_t)) l.v='xpath'; }
    if(!l.variantId){ var _vv=inferVariant(l); if(_vv) l.variantId=_vv; }
    if(!l.techniqueIds && VULN_TECH[l.v]) l.techniqueIds=VULN_TECH[l.v].slice(0,4);
    if(!l.familyId) l.familyId=VULN_CATEGORY[l.v]||null;
    if(!l.vulnerabilityId) l.vulnerabilityId=l.v;
    if(!l.tier) l.tier = tierOf(l.plat);
    if(!l.environment) l.environment = l.local? 'local':'remote';
    if(!l.technology) l.technology = l.tech||'Web';
    if(!l.tech) l.tech = l.technology;
    if(!l.difficulty) l.difficulty = l.diff || 'unknown';
    if(!l.diff) l.diff = l.difficulty;
    if(!l.category){ const v=VULN_BY_KEY[l.v]; l.category = v? v.tag : 'WEB'; }
    if(!l.vulnerability) l.vulnerability = labVulnName(l);
    if(!l.subtype) l.subtype = l.individualSubtitle || (l.tags&&l.tags.length>2? l.tags[2] : '');
    if(!l.tags) l.tags = [l.v, l.plat];
    if(!l.individualChallenge) l.individualChallenge = (l.resourceType||'LAB')==='LAB';
    if(l.estimatedMinutes===undefined) l.estimatedMinutes = l.est || 30;
    if(!l.verifiedSource && l.source) l.verifiedSource = l.source;
    if(l.linked===undefined) l.linked = !!(l.url && l.url.indexOf('http')===0);
    if(l.verified===undefined) l.verified = !!(l.verifiedSource || l.verificationDate);
    const ov=CURATED_RESOURCE[l.id];
    if(ov){ l.resourceType = ov.resourceType; l.resourceNote = ov.resourceNote; l.individualChallenge = false; }
    else if(!l.resourceType){ l.resourceType = 'LAB'; }
    if(l.resourceType==='LAB' && l.plat==='portswigger' && /\\/web-security\\/[a-z-]+$/.test(l.url||'')){
      l.resourceType='POOL';
      l.resourceNote='Browse this topic and pick one lab - this record is the pool, not an individual lab.';
      l.individualChallenge=false;
    }
    if(!l.obj && !l.blind) l.obj = 'Practise '+labVulnName(l)+' on '+platName(l.plat)+(l.subtype?' - '+l.subtype:'')+'.';
    if(!l.blind && l.type==='blind'){
      l.blind='You are given this target with no description of the flaw. Determine what is wrong, exploit it, and prove the impact.';
    }
    if(!l.platformUrl){ const P=PLATFORMS.filter(p=>p.n===platName(l.plat))[0]; if(P) l.platformUrl=P.u; }
    if(!l.topicUrl && l.v && TOPIC_URL[l.v]) l.topicUrl=TOPIC_URL[l.v];
  });
}
normalizeDB();
`;
  try {
    vm.runInContext(normalize, sandbox, { filename: 'normalizeDB.js' });
    executed.push('normalizeDB');
    extracted.LAB_DB = sandbox.LAB_DB;
  } catch (e) {
    failed.push(`normalizeDB: ${e.message}`);
  }
}

// ------------------------------------------------------------------ integrity
const report = { source: srcPath, extracted: Object.keys(extracted), failed, issues: [], counts: {} };

const LAB_DB = extracted.LAB_DB ?? [];
const WEB_VULNS = extracted.WEB_VULNS ?? [];
const PLAT = extracted.PLAT ?? {};
const PLATFORMS = extracted.PLATFORMS ?? [];

report.counts = {
  labs: LAB_DB.length,
  vulnerabilities: WEB_VULNS.length,
  platformsDir: PLATFORMS.length,
  platformMeta: Object.keys(PLAT).length,
  categories: (extracted.CATEGORIES ?? []).length,
  attackChains: (extracted.ATTACK_CHAINS ?? []).length,
  assessments: (extracted.ASSESSMENTS ?? []).length,
  bugHunterTargets: (extracted.BUG_HUNTER_TARGETS ?? []).length,
  huntStages: (extracted.HUNT_STAGES ?? []).length,
  hunts: (extracted.HUNTS ?? []).length,
  variants: (extracted.VARIANTS ?? []).length,
  techniques: (extracted.TECHNIQUES ?? []).length,
  workbenchResources: (extracted.WORKBENCH_RESOURCES ?? []).length,
  vulnBriefs: Object.keys({ ...(extracted.VULN_BRIEF_A ?? {}), ...(extracted.VULN_BRIEF_B ?? {}) }).length,
};

const vulnKeys = new Set(WEB_VULNS.map((v) => v.key));
const labIds = new Set();
const dupIds = [];
const seenFieldSets = new Set();
for (const l of LAB_DB) {
  if (labIds.has(l.id)) dupIds.push(l.id);
  labIds.add(l.id);
  seenFieldSets.add(Object.keys(l).sort().join(','));
}

if (dupIds.length) report.issues.push({ kind: 'duplicate_lab_id', ids: dupIds });

// labs whose vulnerability key is not in WEB_VULNS
const orphanVuln = LAB_DB.filter((l) => l.v && !vulnKeys.has(l.v)).map((l) => ({ id: l.id, v: l.v }));
if (orphanVuln.length) report.issues.push({ kind: 'lab_unknown_vulnerability', rows: orphanVuln });

// labs whose platform id is not in PLAT
const orphanPlat = LAB_DB.filter((l) => l.plat && !PLAT[l.plat]).map((l) => ({ id: l.id, plat: l.plat }));
if (orphanPlat.length) report.issues.push({ kind: 'lab_unknown_platform', rows: orphanPlat });

// labs missing required fields
const missing = { url: [], objective: [], difficulty: [], type: [] };
for (const l of LAB_DB) {
  if (!l.url) missing.url.push(l.id);
  if (!l.obj) missing.objective.push(l.id);
  if (!l.diff && !l.difficulty) missing.difficulty.push(l.id);
  if (!l.type) missing.type.push(l.id);
}
for (const [k, v] of Object.entries(missing)) {
  if (v.length) report.issues.push({ kind: `lab_missing_${k}`, ids: v });
}

// non-https / suspicious URLs
const badUrl = LAB_DB.filter((l) => l.url && !/^https?:\/\//i.test(l.url)).map((l) => ({ id: l.id, url: l.url }));
if (badUrl.length) report.issues.push({ kind: 'lab_non_http_url', rows: badUrl });

// duplicate lab URLs
const urlMap = new Map();
for (const l of LAB_DB) {
  if (!l.url) continue;
  urlMap.set(l.url, (urlMap.get(l.url) ?? 0) + 1);
}
const dupUrls = [...urlMap.entries()].filter(([, n]) => n > 1).map(([u, n]) => ({ url: u, count: n }));
if (dupUrls.length) report.issues.push({ kind: 'duplicate_lab_url', rows: dupUrls });

// vulnerabilities with no labs
const labsPerVuln = new Map();
for (const l of LAB_DB) labsPerVuln.set(l.v, (labsPerVuln.get(l.v) ?? 0) + 1);
const noLabs = WEB_VULNS.filter((v) => !labsPerVuln.get(v.key)).map((v) => v.key);
if (noLabs.length) report.issues.push({ kind: 'vulnerability_without_labs', keys: noLabs });

// attack chains referencing unknown vulnerabilities
const chainBad = (extracted.ATTACK_CHAINS ?? []).filter((c) => (c.links ?? []).some((k) => !vulnKeys.has(k)))
  .map((c) => ({ id: c.id, links: c.links }));
if (chainBad.length) report.issues.push({ kind: 'chain_unknown_vulnerability', rows: chainBad });

// chains referencing unknown target labs
const chainTargetBad = (extracted.ATTACK_CHAINS ?? []).filter((c) => c.targetId && !labIds.has(c.targetId))
  .map((c) => ({ id: c.id, targetId: c.targetId }));
if (chainTargetBad.length) report.issues.push({ kind: 'chain_unknown_target_lab', rows: chainTargetBad });

// VULN_CATEGORY gaps
const catIds = new Set((extracted.CATEGORIES ?? []).map((c) => c.id));
const vc = extracted.VULN_CATEGORY ?? {};
const catMissing = Object.entries(vc).filter(([, c]) => !catIds.has(c)).map(([k, c]) => ({ key: k, category: c }));
if (catMissing.length) report.issues.push({ kind: 'vuln_category_unknown', rows: catMissing });
const vulnNoCat = WEB_VULNS.filter((v) => !vc[v.key]).map((v) => v.key);
if (vulnNoCat.length) report.issues.push({ kind: 'vulnerability_missing_category', keys: vulnNoCat });

// HUNTS / HUNT_STAGES / VARIANTS / TECHNIQUES integrity
const huntStageIds = new Set((extracted.HUNT_STAGES ?? []).map((s) => s.id));
const huntBadStage = (extracted.HUNTS ?? []).filter((h) => (h.stages ?? []).some((s) => !huntStageIds.has(s)))
  .map((h) => ({ id: h.id, stages: h.stages }));
if (huntBadStage.length) report.issues.push({ kind: 'hunt_unknown_stage', rows: huntBadStage });

// distinct lab shapes (schema drift)
report.labFieldShapes = [...seenFieldSets].map((s) => s.split(','));

// distributions
const tally = (arr, fn) => arr.reduce((m, x) => { const k = fn(x) ?? 'undefined'; m[k] = (m[k] ?? 0) + 1; return m; }, {});
report.distributions = {
  labType: tally(LAB_DB, (l) => l.type),
  labDifficulty: tally(LAB_DB, (l) => l.diff ?? l.difficulty),
  labPlatform: tally(LAB_DB, (l) => l.plat),
  labAccess: tally(LAB_DB, (l) => l.acc),
  labResourceType: tally(LAB_DB, (l) => l.resourceType),
  labEnv: tally(LAB_DB, (l) => (l.local ? 'local' : l.environment ?? 'remote')),
  labVuln: tally(LAB_DB, (l) => l.v),
  workbenchCategory: tally(extracted.WORKBENCH_RESOURCES ?? [], (r) => r.category),
  workbenchIframe: tally(extracted.WORKBENCH_RESOURCES ?? [], (r) => String(r.iframeAllowed)),
  platformType: tally(PLATFORMS, (p) => p.t),
  platformAccess: tally(PLATFORMS, (p) => p.a),
  platformWeb: tally(PLATFORMS, (p) => String(p.web)),
};

// per-vulnerability lab type matrix (needed for mastery engine parity)
report.vulnMatrix = WEB_VULNS.map((v) => {
  const labs = LAB_DB.filter((l) => l.v === v.key);
  return {
    key: v.key, day: v.day, name: v.name, category: vc[v.key] ?? null,
    labs: labs.length,
    types: tally(labs, (l) => l.type),
    platforms: [...new Set(labs.map((l) => l.plat))],
  };
});

// ---------------------------------------------------------------------- write
const catalog = {
  _meta: {
    source: srcPath,
    generatedAt: new Date().toISOString(),
    stateVersion: 7,
    storeKey: 'wvlabos_state_v1',
    legacyKey: 'cmc_labos_v1',
  },
  topics: extracted.TOPIC_URL ?? {},
  vulnerabilities: WEB_VULNS,
  platforms: PLAT,
  platformDirectory: PLATFORMS,
  categories: extracted.CATEGORIES ?? [],
  vulnCategory: vc,
  labs: LAB_DB,
  hints: extracted.VULN_HINTS ?? {},
  methods: extracted.VULN_METHOD ?? {},
  briefs: { ...(extracted.VULN_BRIEF_A ?? {}), ...(extracted.VULN_BRIEF_B ?? {}) },
  resourceLabels: extracted.RESOURCE_LABEL ?? {},
  curatedResources: extracted.CURATED_RESOURCE ?? {},
  attackChains: extracted.ATTACK_CHAINS ?? [],
  assessments: extracted.ASSESSMENTS ?? [],
  bugHunterTargets: extracted.BUG_HUNTER_TARGETS ?? [],
  huntStages: extracted.HUNT_STAGES ?? [],
  vulnHunt: extracted.VULN_HUNT ?? {},
  hunts: extracted.HUNTS ?? [],
  canonExtra: extracted.CANON_EXTRA ?? [],
  variants: extracted.VARIANTS ?? [],
  techniques: extracted.TECHNIQUES ?? [],
  vulnTech: extracted.VULN_TECH ?? {},
  workbenchResources: extracted.WORKBENCH_RESOURCES ?? [],
  reviewTypes: extracted.REVIEW_TYPES ?? [],
  reviewSteps: extracted.REVIEW_STEPS ?? [],
  masteryWeights: extracted.MASTERY_WEIGHTS ?? {},
  weakCategories: extracted.WEAK_CATEGORIES ?? {},
  evidenceTypes: extracted.EVIDENCE_TYPES ?? [],
};

writeFileSync(resolve(outDir, 'catalog.json'), JSON.stringify(catalog, null, 2));
writeFileSync(resolve(outDir, 'catalog-report.json'), JSON.stringify(report, null, 2));

console.log(JSON.stringify({ counts: report.counts, issueKinds: report.issues.map((i) => ({ kind: i.kind, n: i.ids?.length ?? i.rows?.length ?? i.keys?.length })), failed }, null, 2));
