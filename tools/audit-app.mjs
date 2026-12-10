/**
 * audit-app.mjs
 * -------------
 * Phase 0 audit harness.
 *
 * Boots the ORIGINAL single-file application inside a minimal DOM stub and
 * captures the application's OWN self-reported integrity numbers
 * (qaSummary / validateDatabase / validateBlindEngine / validateWorkbench /
 * validateCanonicalRelations / validatePracticeModes / validateBlindLeakage /
 * validateWorkbenchEmbedding / validateNoHardcodedCounts).
 *
 * It also snapshots the *effective* runtime catalog (after the app's own
 * boot-time normalizeDB() and the WEB_VULNS.push() of the LDAP/XPath
 * vulnerabilities), which is the ground truth for the D1 migration.
 *
 * The original HTML file is opened read-only and never modified.
 *
 * Usage:  node tools/audit-app.mjs "<path-to-html>" [outDir]
 */

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { parse } from 'acorn';

// ------------------------------------------------------------------ DOM stub
class ClassList {
  constructor() { this._s = new Set(); }
  add(...c) { c.forEach((x) => this._s.add(x)); }
  remove(...c) { c.forEach((x) => this._s.delete(x)); }
  toggle(c, force) { if (force === undefined) { this._s.has(c) ? this._s.delete(c) : this._s.add(c); } else if (force) this._s.add(c); else this._s.delete(c); }
  contains(c) { return this._s.has(c); }
}

function makeEl(tag = 'div') {
  const el = {
    tagName: String(tag).toUpperCase(),
    _html: '',
    textContent: '',
    value: '',
    checked: false,
    disabled: false,
    className: '',
    id: '',
    dataset: {},
    style: new Proxy({}, { get: (t, k) => t[k] ?? '', set: (t, k, v) => { t[k] = v; return true; } }),
    classList: new ClassList(),
    children: [],
    attributes: {},
    get innerHTML() { return this._html; },
    set innerHTML(v) { this._html = String(v); },
    get outerHTML() { return this._html; },
    appendChild(c) { this.children.push(c); return c; },
    removeChild(c) { this.children = this.children.filter((x) => x !== c); return c; },
    remove() {},
    insertBefore(c) { this.children.push(c); return c; },
    setAttribute(k, v) { this.attributes[k] = v; if (k === 'class') this.className = v; if (k === 'id') this.id = v; },
    getAttribute(k) { return this.attributes[k] ?? null; },
    removeAttribute(k) { delete this.attributes[k]; },
    hasAttribute(k) { return k in this.attributes; },
    addEventListener() {},
    removeEventListener() {},
    focus() {},
    blur() {},
    scrollIntoView() {},
    closest() { return null; },
    querySelector() { return makeEl('div'); },
    querySelectorAll() { return []; },
    getBoundingClientRect() { return { top: 0, left: 0, width: 0, height: 0, right: 0, bottom: 0 }; },
    get clientWidth() { return 0; },
    get clientHeight() { return 0; },
    get offsetWidth() { return 0; },
    get offsetHeight() { return 0; },
    cloneNode() { return makeEl(tag); },
    dispatchEvent() { return true; },
  };
  return el;
}

const documentStub = {
  _els: new Map(),
  getElementById(id) {
    if (!this._els.has(id)) this._els.set(id, makeEl('div'));
    return this._els.get(id);
  },
  querySelector() { return makeEl('div'); },
  querySelectorAll() { return []; },
  createElement(tag) { return makeEl(tag); },
  createTextNode(t) { return { textContent: t }; },
  body: makeEl('body'),
  head: makeEl('head'),
  documentElement: makeEl('html'),
  addEventListener() {},
  removeEventListener() {},
  createEvent() { return { initEvent() {} }; },
};

// -------------------------------------------------------------- localStorage
function makeStorage(seed = {}) {
  const map = new Map(Object.entries(seed));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    clear: () => map.clear(),
    key: (i) => [...map.keys()][i] ?? null,
    get length() { return map.size; },
    _dump: () => Object.fromEntries(map),
  };
}

// ------------------------------------------------------------------- harness
export async function auditApp(htmlPath, { seedState = null, seedLegacy = null } = {}) {
  const html = readFileSync(htmlPath, 'utf8');
  const s = html.indexOf('<script>');
  const e = html.lastIndexOf('</script>');
  if (s < 0 || e < 0) throw new Error('no inline script');
  const script = html.slice(s + '<script>'.length, e);

  const storage = makeStorage();
  if (seedState) storage.setItem('wvlabos_state_v1', typeof seedState === 'string' ? seedState : JSON.stringify(seedState));
  if (seedLegacy) storage.setItem('cmc_labos_v1', typeof seedLegacy === 'string' ? seedLegacy : JSON.stringify(seedLegacy));

  const sandbox = {
    console: { log: () => {}, warn: () => {}, error: () => {}, info: () => {} },
    document: documentStub,
    localStorage: storage,
    location: { href: 'https://example.invalid/', protocol: 'https:', pathname: '/', search: '', hash: '' },
    history: { pushState() {}, replaceState() {} },
    navigator: { userAgent: 'audit-harness', clipboard: { writeText: async () => {} } },
    fetch: async () => { throw new Error('network disabled in audit harness'); },
    setTimeout, clearTimeout, setInterval, clearInterval,
    requestAnimationFrame: (cb) => setTimeout(cb, 0),
    Math, Date, JSON, Object, Array, String, Number, Boolean, Set, Map, WeakMap, RegExp, Error, TypeError, Promise, Symbol, Proxy, Reflect, Intl, URL, URLSearchParams, parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent, escape, unescape,
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  sandbox.window.addEventListener = () => {};
  sandbox.document.addEventListener = () => {};
  vm.createContext(sandbox);

  // Parse + run every top-level statement except the final boot() call and
  // anything that would perform network/storage side effects at load time.
  const ast = parse(script, { ecmaVersion: 2022, sourceType: 'script' });
  const stmts = ast.body.map((n) => ({ n, src: script.slice(n.start, n.end) }));
  const errors = [];
  for (const { n, src: text } of stmts) {
    const isBoot = n.type === 'ExpressionStatement' && /^\s*boot\(\)\s*;?\s*$/.test(text);
    if (isBoot) continue;
    try {
      vm.runInContext(text, sandbox, { filename: 'app.js', timeout: 20000 });
    } catch (err) {
      errors.push({ stmt: text.slice(0, 120).replace(/\s+/g, ' '), error: String(err.message) });
      // keep going: later statements may still be loadable
    }
  }

  const run = (expr) => {
    try {
      return vm.runInContext(expr, sandbox, { timeout: 20000 });
    } catch (err) {
      return { __error: String(err.message) };
    }
  };

  // The app normally calls normalizeDB() + loadState() inside boot().
  run('normalizeDB(); loadState();');

  const result = {
    loadErrors: errors,
    qaSummary: run('typeof qaSummary==="function" ? qaSummary() : null'),
    validateDatabase: run('typeof validateDatabase==="function" ? validateDatabase() : null'),
    validateBlindEngine: run('typeof validateBlindEngine==="function" ? validateBlindEngine() : null'),
    validateCanonicalRelations: run('typeof validateCanonicalRelations==="function" ? validateCanonicalRelations() : null'),
    validatePracticeModes: run('typeof validatePracticeModes==="function" ? validatePracticeModes() : null'),
    validateBlindLeakage: run('typeof validateBlindLeakage==="function" ? validateBlindLeakage() : null'),
    validateWorkbench: run('typeof validateWorkbench==="function" ? validateWorkbench() : null'),
    validateWorkbenchEmbedding: run('typeof validateWorkbenchEmbedding==="function" ? validateWorkbenchEmbedding() : null'),
    validateNoHardcodedCounts: run('typeof validateNoHardcodedCounts==="function" ? validateNoHardcodedCounts() : null'),
    dbCounts: run('typeof dbCounts==="function" ? dbCounts() : null'),
    blindStats: run('typeof blindEngine!=="undefined" && blindEngine.stats ? blindEngine.stats() : null'),
    stateVersion: run('typeof STATE_VERSION!=="undefined" ? STATE_VERSION : null'),
    storeKey: run('typeof STORE_KEY!=="undefined" ? STORE_KEY : null'),
    legacyKey: run('typeof LEGACY_KEY!=="undefined" ? LEGACY_KEY : null'),
    labCount: run('typeof LAB_DB!=="undefined" ? LAB_DB.length : null'),
    vulnCount: run('typeof WEB_VULNS!=="undefined" ? WEB_VULNS.length : null'),
    platformCount: run('typeof PLATFORMS!=="undefined" ? PLATFORMS.length : null'),
    chainCount: run('typeof ATTACK_CHAINS!=="undefined" ? ATTACK_CHAINS.length : null'),
    stateAfterLoad: run('typeof STATE!=="undefined" ? JSON.parse(JSON.stringify(STATE)) : null'),
    nav: run('typeof NAV!=="undefined" ? NAV : null'),
  };

  // Effective runtime catalog (after normalizeDB + WEB_VULNS.push)
  result.effectiveLabs = run('JSON.parse(JSON.stringify(LAB_DB))');
  result.effectiveVulns = run('JSON.parse(JSON.stringify(WEB_VULNS))');
  result.effectivePlatforms = run('JSON.parse(JSON.stringify(PLATFORMS))');
  result.effectiveVariants = run('JSON.parse(JSON.stringify(VARIANTS))');
  result.effectiveTechniques = run('JSON.parse(JSON.stringify(TECHNIQUES))');
  result.effectiveWorkbench = run('JSON.parse(JSON.stringify(WORKBENCH_RESOURCES))');
  result.effectiveCurated = run('JSON.parse(JSON.stringify(CURATED_RESOURCE))');
  result.effectiveChains = run('JSON.parse(JSON.stringify(ATTACK_CHAINS))');
  result.effectiveHunts = run('JSON.parse(JSON.stringify(HUNTS))');
  result.effectiveHuntStages = run('JSON.parse(JSON.stringify(HUNT_STAGES))');
  result.effectiveBugHunter = run('JSON.parse(JSON.stringify(BUG_HUNTER_TARGETS))');
  result.effectiveAssessments = run('JSON.parse(JSON.stringify(ASSESSMENTS))');
  result.effectiveCategories = run('JSON.parse(JSON.stringify(CATEGORIES))');
  result.effectiveVulnCategory = run('JSON.parse(JSON.stringify(VULN_CATEGORY))');
  result.effectiveVulnTech = run('JSON.parse(JSON.stringify(VULN_TECH))');
  result.effectiveBriefs = run('JSON.parse(JSON.stringify(VULN_BRIEF))');
  result.effectiveHints = run('JSON.parse(JSON.stringify(VULN_HINTS))');
  result.effectiveMethods = run('JSON.parse(JSON.stringify(VULN_METHOD))');
  result.effectiveTopicUrl = run('JSON.parse(JSON.stringify(TOPIC_URL))');
  result.effectivePlats = run('JSON.parse(JSON.stringify(PLAT))');
  result.effectiveReviewTypes = run('JSON.parse(JSON.stringify(REVIEW_TYPES))');
  result.effectiveDecisionChecks = run('JSON.parse(JSON.stringify(decisionChecks))');

  return result;
}

// ---------------------------------------------------------------------- main
if (import.meta.url === `file://${process.argv[1].replace(/\\/g, '/')}` || process.argv[1]?.endsWith('audit-app.mjs')) {
  const srcPath = resolve(process.argv[2] ?? '');
  const outDir = resolve(process.argv[3] ?? 'catalog');
  mkdirSync(outDir, { recursive: true });
  const res = await auditApp(srcPath);
  writeFileSync(resolve(outDir, 'app-audit.json'), JSON.stringify(res, null, 2));
  console.log(JSON.stringify({
    loadErrors: res.loadErrors.length,
    labCount: res.labCount,
    vulnCount: res.vulnCount,
    platformCount: res.platformCount,
    chainCount: res.chainCount,
    dbCounts: res.dbCounts,
    validateDatabase: res.validateDatabase,
    validateBlindEngine: res.validateBlindEngine,
    validateCanonicalRelations: res.validateCanonicalRelations,
    validatePracticeModes: res.validatePracticeModes,
    validateBlindLeakage: res.validateBlindLeakage,
    validateWorkbench: res.validateWorkbench,
    validateWorkbenchEmbedding: res.validateWorkbenchEmbedding,
    validateNoHardcodedCounts: res.validateNoHardcodedCounts,
  }, null, 2));
  console.log('\n===== qaSummary =====\n' + (res.qaSummary ?? '(unavailable)'));
  if (res.loadErrors.length) {
    console.log('\n===== load errors =====');
    for (const e of res.loadErrors.slice(0, 20)) console.log('-', e.error, '::', e.stmt);
  }
}

