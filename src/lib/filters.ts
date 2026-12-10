/**
 * Catalogue filtering.
 *
 * The original application had `searchState` + `filterLabs()` (source lines
 * 3960-4024). The same filter vocabulary is preserved so the facet rail
 * behaves identically to the app it replaces.
 */

import type { Catalog, Lab, LabStatus, Progress } from '@shared/types/index.js';

/** The active facet selection. */
export interface Filters {
  /** 'all' | 'blind' | 'guided' | 'intermediate' | 'second' | 'pool' */
  type: string;
  /** 'all' | 'unsolved' | 'solved' | 'inprogress' | 'failed' */
  status: string;
  /** 'all' | 'local' | 'remote' */
  env: string;
  /** Platform id or 'all'. */
  platform: string;
  /** Vulnerability key or 'all'. */
  vuln: string;
  /** Free-text query. */
  q: string;
}

export const DEFAULT_FILTERS: Filters = {
  type: 'all',
  status: 'all',
  env: 'all',
  platform: 'all',
  vuln: 'all',
  q: '',
};

/** The status of a lab for the signed-in user. */
export function statusOf(progress: Progress, labId: string): LabStatus {
  return progress.labs[labId]?.status ?? 'available';
}

/** The status facet groups a lab into. */
function matchesStatus(progress: Progress, lab: Lab, status: string): boolean {
  const s = statusOf(progress, lab.id);
  switch (status) {
    case 'unsolved':
      return s !== 'solved';
    case 'solved':
      return s === 'solved';
    case 'inprogress':
      return s === 'in_progress';
    case 'failed':
      return s === 'failed';
    default:
      return true;
  }
}

/** The practice-type facet groups a lab into. */
export function matchesType(lab: Lab, type: string): boolean {
  switch (type) {
    case 'blind':
      return lab.type === 'blind';
    case 'guided':
      return lab.type === 'guided';
    case 'intermediate':
      return lab.type === 'intermediate';
    case 'second':
      return lab.type === 'second';
    case 'pool':
      return lab.resourceType !== 'LAB';
    default:
      return true;
  }
}

/** The environment facet groups a lab into. */
export function matchesEnv(lab: Lab, env: string): boolean {
  if (env === 'all') return true;
  const isLocal = lab.environment === 'local' || lab.local === true;
  return env === 'local' ? isLocal : !isLocal;
}

/** The haystack a lab is searched against (mirrors the original `searchIndex`). */
export function searchHaystack(catalog: Catalog, lab: Lab): string {
  const v = catalog.vulnerabilities.find((x) => x.key === lab.v);
  return (
    [
      lab.title,
      lab.subtype,
      v?.name ?? lab.v,
      lab.vulnerability,
      catalog.platformMeta[lab.plat]?.name ?? lab.plat,
      lab.technology ?? lab.tech,
      lab.difficulty ?? lab.diff,
      lab.type,
      lab.resourceType,
      v?.tag,
      ...(lab.tags ?? []),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
  );
}

/** Apply the active filters to the catalogue. */
export function filterLabs(catalog: Catalog, progress: Progress, filters: Filters): Lab[] {
  const q = filters.q.trim().toLowerCase();
  return catalog.labs.filter((l) => {
    if (!matchesType(l, filters.type)) return false;
    if (!matchesStatus(progress, l, filters.status)) return false;
    if (!matchesEnv(l, filters.env)) return false;
    if (filters.platform !== 'all' && l.plat !== filters.platform) return false;
    if (filters.vuln !== 'all' && l.v !== filters.vuln) return false;
    if (q && !searchHaystack(catalog, l).includes(q)) return false;
    return true;
  });
}

/** Counts for every facet option, computed from the full catalogue. */
export interface FacetCounts {
  type: Record<string, number>;
  status: Record<string, number>;
  env: Record<string, number>;
  platform: { id: string; total: number; solved: number }[];
}

/** Compute every facet count. */
export function facetCounts(catalog: Catalog, progress: Progress): FacetCounts {
  const type: Record<string, number> = {
    all: catalog.labs.length,
    blind: 0,
    guided: 0,
    intermediate: 0,
    second: 0,
    pool: 0,
  };
  const status: Record<string, number> = {
    all: catalog.labs.length,
    unsolved: 0,
    solved: 0,
    inprogress: 0,
    failed: 0,
  };
  const env: Record<string, number> = { all: catalog.labs.length, local: 0, remote: 0 };
  const platform = new Map<string, { total: number; solved: number }>();

  for (const l of catalog.labs) {
    if (l.type === 'blind') type.blind!++;
    if (l.type === 'guided') type.guided!++;
    if (l.type === 'intermediate') type.intermediate!++;
    if (l.type === 'second') type.second!++;
    if (l.resourceType !== 'LAB') type.pool!++;

    const s = statusOf(progress, l.id);
    if (s === 'solved') status.solved!++;
    else status.unsolved!++;
    if (s === 'in_progress') status.inprogress!++;
    if (s === 'failed') status.failed!++;

    const isLocal = l.environment === 'local' || l.local === true;
    if (isLocal) env.local!++;
    else env.remote!++;

    const entry = platform.get(l.plat) ?? { total: 0, solved: 0 };
    entry.total++;
    if (s === 'solved') entry.solved++;
    platform.set(l.plat, entry);
  }

  const platformList = [...platform.entries()]
    .map(([id, v]) => ({ id, total: v.total, solved: v.solved }))
    .sort((a, b) => b.total - a.total);

  return { type, status, env, platform: platformList };
}
