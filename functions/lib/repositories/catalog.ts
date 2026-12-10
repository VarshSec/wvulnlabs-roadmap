/**
 * Catalogue reads.
 *
 * The catalogue is shared and read-only for users.
 *
 * `getCatalogue()` returns exactly the same shape as the static
 * `public/catalog.json` the client falls back to, so the client behaves
 * identically whether it reads the catalogue from D1 or from the fallback.
 */

import type { Env } from '../db';
import { query, queryOne } from '../db';
import type {
  Assessment,
  AttackChain,
  Catalog,
  Lab,
  Platform,
  ReviewType,
  Vulnerability,
  VulnerabilityBrief,
  WorkbenchResource,
} from '../../../shared/types/index.js';

export interface CatalogFilters {
  q?: string;
  type?: string;
  status?: string;
  env?: string;
  platform?: string;
  vuln?: string;
  limit?: number;
  offset?: number;
  sort?: 'relevance' | 'title' | 'difficulty' | 'minutes';
}

/** A catalogue row as the API returns it. */
export interface CatalogLab {
  id: string;
  title: string;
  url: string | null;
  vulnerabilityId: string;
  vulnerabilityName: string | null;
  vulnerabilityTag: string | null;
  familyId: string | null;
  familyName: string | null;
  platformId: string;
  platformName: string | null;
  platformColor: string | null;
  resourceType: string;
  resourceNote: string | null;
  labType: string;
  difficulty: string | null;
  subtype: string | null;
  technology: string | null;
  accessLevel: string | null;
  estimatedMinutes: number | null;
  environment: string | null;
  isLocal: number;
  individualChallenge: number;
  objective: string | null;
  blindBrief: string | null;
  curriculumDay: number | null;
  tier: string | null;
  isVerified: number;
  verifiedSource: string | null;
  verificationDate: string | null;
  verificationJson: string | null;
  platformUrl: string | null;
  topicUrl: string | null;
  runCommand: string | null;
  quality: number | null;
  sourceId: string | null;
  sourceUrl: string | null;
}

/** The shape the `v_lab_catalog` view returns. */
type LabRow = Record<string, unknown>;

/** Map a view row to the API shape. */
function toLab(row: LabRow): CatalogLab {
  return {
    id: String(row.id ?? ''),
    title: String(row.title ?? ''),
    url: (row.url as string | null) ?? null,
    vulnerabilityId: String(row.vulnerability_id ?? ''),
    vulnerabilityName: (row.vulnerability_name as string | null) ?? null,
    vulnerabilityTag: (row.vulnerability_tag as string | null) ?? null,
    familyId: (row.family_id as string | null) ?? null,
    familyName: (row.family_name as string | null) ?? null,
    platformId: String(row.platform_id ?? ''),
    platformName: (row.platform_name as string | null) ?? null,
    platformColor: (row.platform_color as string | null) ?? null,
    resourceType: String(row.resource_type ?? 'LAB'),
    resourceNote: (row.resource_note as string | null) ?? null,
    labType: String(row.lab_type ?? 'intermediate'),
    difficulty: (row.difficulty as string | null) ?? null,
    subtype: (row.subtype as string | null) ?? null,
    technology: (row.technology as string | null) ?? null,
    accessLevel: (row.access_level as string | null) ?? null,
    estimatedMinutes: (row.estimated_minutes as number | null) ?? null,
    environment: (row.environment as string | null) ?? null,
    isLocal: Number(row.is_local ?? 0),
    individualChallenge: Number(row.individual_challenge ?? 0),
    objective: (row.objective as string | null) ?? null,
    blindBrief: (row.blind_brief as string | null) ?? null,
    curriculumDay: (row.curriculum_day as number | null) ?? null,
    tier: (row.tier as string | null) ?? null,
    isVerified: Number(row.is_verified ?? 0),
    verifiedSource: (row.verified_source as string | null) ?? null,
    verificationDate: (row.verification_date as string | null) ?? null,
    verificationJson: (row.verification_json as string | null) ?? null,
    platformUrl: (row.platform_url as string | null) ?? null,
    topicUrl: (row.topic_url as string | null) ?? null,
    runCommand: (row.run_command as string | null) ?? null,
    quality: (row.quality as number | null) ?? null,
    sourceId: (row.source_id as string | null) ?? null,
    sourceUrl: (row.source_url as string | null) ?? null,
  };
}

/**
 * Search and filter the catalogue.
 * All predicates are bound parameters; the only interpolated values are
 * server-controlled sort fragments chosen from a fixed allow-list.
 */
export async function searchLabs(
  env: Env,
  filters: CatalogFilters,
): Promise<{ labs: CatalogLab[]; total: number }> {
  const where: string[] = [];
  const params: unknown[] = [];

  const q = filters.q?.trim().toLowerCase();
  if (q) {
    // The predicates run against the `v_lab_catalog` view, so they use the
    // view's column names.
    where.push(
      `(LOWER(l.title) LIKE ? OR LOWER(COALESCE(l.subtype,'')) LIKE ? OR LOWER(COALESCE(l.vulnerability_name,'')) LIKE ? OR LOWER(COALESCE(l.platform_name,'')) LIKE ? OR LOWER(COALESCE(l.technology,'')) LIKE ? OR LOWER(COALESCE(l.tags_json,'')) LIKE ?)`,
    );
    const like = `%${q}%`;
    params.push(like, like, like, like, like, like);
  }

  switch (filters.type) {
    case 'blind':
      where.push("l.lab_type = 'blind'");
      break;
    case 'guided':
      where.push("l.lab_type = 'guided'");
      break;
    case 'intermediate':
      where.push("l.lab_type = 'intermediate'");
      break;
    case 'second':
      where.push("l.lab_type = 'second'");
      break;
    case 'pool':
      where.push("l.resource_type <> 'LAB'");
      break;
    default:
      break;
  }

  if (filters.env === 'local') where.push('l.is_local = 1');
  if (filters.env === 'remote') where.push('l.is_local = 0');
  if (filters.platform && filters.platform !== 'all') {
    where.push('l.platform_id = ?');
    params.push(filters.platform);
  }
  if (filters.vuln && filters.vuln !== 'all') {
    where.push('l.vulnerability_id = ?');
    params.push(filters.vuln);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const ORDER: Record<string, string> = {
    relevance: 'l.title COLLATE NOCASE ASC',
    title: 'l.title COLLATE NOCASE ASC',
    difficulty:
      "CASE l.difficulty WHEN 'intro' THEN 1 WHEN 'easy' THEN 2 WHEN 'apprentice' THEN 3 WHEN 'intermediate' THEN 4 WHEN 'medium' THEN 4 WHEN 'practitioner' THEN 5 WHEN 'hard' THEN 6 WHEN 'expert' THEN 7 ELSE 8 END, l.title COLLATE NOCASE ASC",
    minutes: 'COALESCE(l.estimated_minutes, 30) ASC, l.title COLLATE NOCASE ASC',
  };
  const orderSql = ORDER[filters.sort ?? 'relevance'] ?? ORDER.relevance!;

  const totalRow = await queryOne<{ n: number }>(
    env,
    `SELECT COUNT(*) AS n FROM v_lab_catalog l ${whereSql}`,
    params,
  );

  const limit = Math.min(Math.max(filters.limit ?? 50, 1), 500);
  const offset = Math.max(filters.offset ?? 0, 0);

  const rows = await query<LabRow>(
    env,
    `SELECT l.* FROM v_lab_catalog l ${whereSql} ORDER BY ${orderSql} LIMIT ? OFFSET ?`,
    [...params, limit, offset],
  );

  return { labs: rows.map(toLab), total: totalRow?.n ?? 0 };
}

/** One catalogue record. */
export async function getLab(env: Env, id: string): Promise<CatalogLab | null> {
  const row = await queryOne<LabRow>(env, 'SELECT * FROM v_lab_catalog WHERE id = ? LIMIT 1', [id]);
  return row ? toLab(row) : null;
}

/** Map a `v_lab_catalog` row into the shared `Lab` shape. */
function toSharedLab(row: LabRow): Lab {
  const lab: Lab = {
    id: String(row.id ?? ''),
    title: String(row.title ?? ''),
    url: String(row.url ?? ''),
    v: String(row.vulnerability_id ?? ''),
    vulnerabilityId: String(row.vulnerability_id ?? ''),
    familyId: row.family_id ? String(row.family_id) : null,
    category: row.category ? String(row.category) : null,
    plat: String(row.platform_id ?? ''),
    platformId: String(row.platform_id ?? ''),
    resourceType: String(row.resource_type ?? 'LAB') as Lab['resourceType'],
    type: String(row.lab_type ?? 'intermediate') as Lab['type'],
    estimatedMinutes: row.estimated_minutes ? Number(row.estimated_minutes) : undefined,
    individualChallenge: Number(row.individual_challenge ?? 0) === 1,
    objective: row.objective ? String(row.objective) : undefined,
    tags: [],
  };
  if (row.resource_note) lab.resourceNote = String(row.resource_note);
  if (row.platform_url) lab.platformUrl = String(row.platform_url);
  if (row.topic_url) lab.topicUrl = String(row.topic_url);
  if (row.difficulty) {
    lab.difficulty = String(row.difficulty) as Lab['difficulty'];
    lab.diff = String(row.difficulty) as Lab['diff'];
  }
  if (row.subtype) lab.subtype = String(row.subtype);
  if (row.technology) {
    lab.technology = String(row.technology);
    lab.tech = String(row.technology);
  }
  if (row.access_level) lab.acc = String(row.access_level) as Lab['acc'];
  if (row.estimated_minutes) lab.est = Number(row.estimated_minutes);
  if (row.environment) lab.environment = String(row.environment) as Lab['environment'];
  lab.local = Number(row.is_local ?? 0) === 1;
  if (row.obj) lab.obj = String(row.obj);
  if (row.blind_brief) lab.blind = String(row.blind_brief);
  if (row.curriculum_day) lab.curriculumDay = Number(row.curriculum_day);
  if (row.tier) lab.tier = String(row.tier) as Lab['tier'];
  lab.linked = Number(row.is_linked ?? 0) === 1;
  lab.verified = Number(row.is_verified ?? 0) === 1;
  if (row.verified_source) lab.verifiedSource = String(row.verified_source);
  if (row.verification_date) lab.verificationDate = String(row.verification_date);
  if (row.verification_json) {
    lab.verification = safeParse<Lab['verification']>(row.verification_json, undefined as Lab['verification']);
  }
  if (row.run_command) lab.cmd = String(row.run_command);
  if (row.quality) lab.quality = Number(row.quality);
  if (row.source_id) lab.sourceId = String(row.source_id);
  if (row.source_url) lab.sourceUrl = String(row.source_url);
  return lab;
}

/** The full catalogue, in the shared `Catalog` shape. */
export async function getCatalogue(env: Env): Promise<Catalog> {
  const [
    labRows,
    vulnRows,
    catRows,
    platRows,
    variantRows,
    techRows,
    chainRows,
    stageRows,
    huntRows,
    assessmentRows,
    bugRows,
    wbRows,
    vtRows,
    vpRows,
    metaRows,
  ] = await Promise.all([
    query<LabRow>(env, 'SELECT * FROM v_lab_catalog'),
    query<Record<string, unknown>>(env, 'SELECT * FROM vulnerabilities'),
    query<Record<string, unknown>>(env, 'SELECT * FROM categories'),
    query<Record<string, unknown>>(env, 'SELECT * FROM platforms'),
    query<Record<string, unknown>>(env, 'SELECT * FROM variants'),
    query<Record<string, unknown>>(env, 'SELECT * FROM techniques'),
    query<Record<string, unknown>>(env, 'SELECT * FROM attack_chains'),
    query<Record<string, unknown>>(env, 'SELECT * FROM hunt_stages'),
    query<Record<string, unknown>>(env, 'SELECT * FROM hunts'),
    query<Record<string, unknown>>(env, 'SELECT * FROM assessments'),
    query<Record<string, unknown>>(env, 'SELECT * FROM bug_hunter_targets'),
    query<Record<string, unknown>>(env, 'SELECT * FROM workbench_resources'),
    query<Record<string, unknown>>(env, 'SELECT * FROM vuln_techniques'),
    query<Record<string, unknown>>(env, 'SELECT * FROM vuln_prerequisites'),
    query<Record<string, unknown>>(env, 'SELECT * FROM catalog_meta'),
  ]);

  const techniquesByVuln: Record<string, string[]> = {};
  for (const r of vtRows) {
    const vk = String(r.vulnerability_id);
    (techniquesByVuln[vk] ??= []).push(String(r.technique_id));
  }

  const prereqsByVuln: Record<string, string[]> = {};
  for (const r of vpRows) {
    const vk = String(r.vulnerability_id);
    (prereqsByVuln[vk] ??= []).push(String(r.prerequisite_id));
  }

  const categoryIds = new Set(catRows.map((c) => String(c.id)));
  const vulnCategory: Record<string, string> = {};
  for (const v of vulnRows) {
    const fam = v.family_id ? String(v.family_id) : '';
    if (fam && categoryIds.has(fam)) vulnCategory[String(v.id)] = fam;
  }

  const meta: Record<string, string> = Object.fromEntries(
    metaRows.map((m) => [String(m.key), String(m.value)]),
  );

  return {
    labs: labRows.map((row) => toSharedLab(row)),
    vulnerabilities: vulnRows.map((v) => ({
      key: String(v.id),
      name: String(v.name ?? ''),
      day: v.curriculum_day === null || v.curriculum_day === undefined ? undefined : Number(v.curriculum_day),
      tag: String(v.tag ?? ''),
      kg: prereqsByVuln[String(v.id)] ?? [],
      summary: String(v.summary ?? ''),
      points: safeParse<string[]>(v.points_json, []),
      quiz: safeParse<Vulnerability['quiz']>(v.quiz_json, []),
      canonicalOnly: Number(v.canonical_only ?? 0) === 1,
    })),
    categories: catRows.map((c) => ({
      id: String(c.id),
      name: String(c.name ?? ''),
      order: Number(c.sort_order ?? 0),
      desc: String(c.description ?? ''),
    })),
    platforms: platRows.map((p) => ({
      n: String(p.name ?? ''),
      u: String(p.url ?? ''),
      t: String(p.platform_type ?? 'ONLINE_LAB'),
      a: String(p.access_level ?? 'FREE') as Platform['a'],
      web: (Number(p.is_web ?? 0) === 1 ? 1 : 0) as 0 | 1,
      note: String(p.note ?? ''),
    })),
    platformMeta: Object.fromEntries(
      platRows.map((p) => [String(p.id), { name: String(p.name ?? p.id), c: String(p.color ?? '#aebab2') }]),
    ),
    variants: variantRows.map((v) => ({
      id: String(v.id),
      vulnerabilityId: String(v.vulnerability_id),
      name: String(v.name ?? ''),
      note: v.note ? String(v.note) : undefined,
    })),
    techniques: techRows.map((t) => ({
      id: String(t.id),
      name: String(t.name ?? ''),
      note: t.note ? String(t.note) : undefined,
    })),
    chains: chainRows.map((c) => ({
      id: String(c.id),
      title: String(c.title ?? ''),
      difficulty: String(c.difficulty ?? ''),
      est: Number(c.estimated_minutes ?? 30),
      targetId: String(c.target_lab_id ?? ''),
      objective: String(c.objective ?? ''),
      links: safeParse<string[]>(c.links_json, []),
      steps: safeParse<AttackChain['steps']>(c.steps_json, []),
      why: String(c.why ?? ''),
    })),
    huntStages: stageRows.map((s) => ({
      id: String(s.id),
      num: String(s.num ?? ''),
      name: String(s.name ?? ''),
      goal: String(s.goal ?? ''),
      mindset: String(s.mindset ?? ''),
      look: safeParse<string[]>(s.look_json, []),
      mistakes: safeParse<string[]>(s.mistakes_json, []),
      vulns: safeParse<string[]>(s.vulns_json, []),
      exercise: String(s.exercise ?? ''),
    })),
    hunts: huntRows.map((h) => ({
      id: String(h.id),
      title: String(h.title ?? ''),
      url: String(h.url ?? ''),
      v: String(h.vulnerability_id ?? ''),
      plat: String(h.platform_id ?? ''),
      stage: String(h.stage ?? ''),
      skills: safeParse<string[]>(h.skills_json, []),
      technology: h.technology ? String(h.technology) : undefined,
      objective: String(h.objective ?? ''),
      difficulty: h.difficulty ? String(h.difficulty) : undefined,
      est: h.estimated_minutes ? Number(h.estimated_minutes) : undefined,
      cmd: h.run_command ? String(h.run_command) : undefined,
      verifiedSource: h.verified_source ? String(h.verified_source) : undefined,
    })),
    assessments: assessmentRows.map((a) => ({
      id: String(a.id),
      title: String(a.title ?? ''),
      objective: String(a.objective ?? ''),
      difficulty: a.difficulty ? String(a.difficulty) : undefined,
      est: a.estimated_minutes ? Number(a.estimated_minutes) : undefined,
      phases: safeParse<Assessment['phases']>(a.phases_json, []),
    })),
    bugHunterTargets: bugRows.map((b) => ({
      id: String(b.id),
      title: String(b.title ?? ''),
      url: String(b.url ?? ''),
      objective: String(b.objective ?? ''),
      difficulty: b.difficulty ? String(b.difficulty) : undefined,
      est: b.estimated_minutes ? Number(b.estimated_minutes) : undefined,
    })),
    workbenchResources: wbRows.map((w) => ({
      id: String(w.id),
      title: String(w.title ?? ''),
      url: String(w.url ?? ''),
      category: String(w.category ?? 'REFERENCE') as WorkbenchResource['category'],
      iframeAllowed:
        w.iframe_allowed === 'true' ? true : w.iframe_allowed === 'false' ? false : ('unknown' as const),
      neutral: Number(w.is_neutral ?? 0) === 1,
      vulns: safeParse<string[]>(w.vulns_json, []),
    })),
    vulnCategory,
    vulnTech: techniquesByVuln,
    topicUrls: Object.fromEntries(
      vulnRows.filter((v) => v.topic_url).map((v) => [String(v.id), String(v.topic_url)]),
    ),
    briefs: Object.fromEntries(
      vulnRows
        .filter((v) => v.brief_json)
        .map((v) => [String(v.id), safeParse<VulnerabilityBrief>(v.brief_json, {})]),
    ),
    hints: Object.fromEntries(
      vulnRows
        .filter((v) => String(v.hints_json ?? '[]') !== '[]')
        .map((v) => [String(v.id), safeParse<string[]>(v.hints_json, [])]),
    ),
    methods: Object.fromEntries(
      vulnRows.filter((v) => v.method_text).map((v) => [String(v.id), String(v.method_text)]),
    ),
    masteryWeights: { concept: 15, guided: 15, practical: 30, blind: 25, explanation: 10, retention: 5 },
    reviewSteps: [3, 7, 14, 30],
    reviewTypes: safeParse<ReviewType[]>(meta['review_types'] ?? '', []),
  };
}

/** Parse a JSON column safely. */
export function safeParse<T>(value: unknown, fallback: T): T {
  if (typeof value !== 'string' || !value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}
