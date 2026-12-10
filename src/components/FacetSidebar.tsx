import type { FacetCounts, Filters } from '../lib/filters';

interface FacetSidebarProps {
  counts: FacetCounts;
  filters: Filters;
  onChange: (next: Partial<Filters>) => void;
  platformNames: Record<string, { name: string; c: string }>;
}

interface FacetOption {
  id: string;
  label: string;
  count: number;
  color: string;
}

const TYPE_OPTIONS: { id: string; label: string; color: string }[] = [
  { id: 'all', label: 'ALL', color: 'var(--sig)' },
  { id: 'blind', label: 'BLIND', color: 'var(--blu)' },
  { id: 'guided', label: 'GUIDED', color: 'var(--sig)' },
  { id: 'intermediate', label: 'INTERMEDIATE', color: 'var(--amb)' },
  { id: 'second', label: 'SECOND SOURCE', color: '#c08ae0' },
  { id: 'pool', label: 'POOL / BROAD', color: 'var(--tx2)' },
];

const STATUS_OPTIONS: { id: string; label: string; color: string }[] = [
  { id: 'unsolved', label: 'UNSOLVED', color: 'var(--red)' },
  { id: 'solved', label: 'SOLVED', color: 'var(--sig)' },
  { id: 'inprogress', label: 'IN PROGRESS', color: 'var(--amb)' },
];

const ENV_OPTIONS: { id: string; label: string; color: string }[] = [
  { id: 'all', label: 'ALL', color: 'var(--tx2)' },
  { id: 'local', label: 'LOCAL', color: 'var(--blu)' },
  { id: 'remote', label: 'REMOTE', color: 'var(--sig)' },
];

/** The vulnerability-practice filter sidebar (File A `.facets`). */
export function FacetSidebar({ counts, filters, onChange, platformNames }: FacetSidebarProps) {
  const typeOpts: FacetOption[] = TYPE_OPTIONS.map((o) => ({ ...o, count: counts.type[o.id] ?? 0 }));
  const statusOpts: FacetOption[] = STATUS_OPTIONS.map((o) => ({ ...o, count: counts.status[o.id] ?? 0 }));
  const envOpts: FacetOption[] = ENV_OPTIONS.map((o) => ({ ...o, count: counts.env[o.id] ?? 0 }));

  const topPlatforms = counts.platform.slice(0, 8);
  const maxTotal = Math.max(1, ...topPlatforms.map((p) => p.total));

  return (
    <aside className="facets" aria-label="Filters">
      <div className="fh">Practice type</div>
      {typeOpts.map((o) => (
        <button
          key={o.id}
          type="button"
          className={`fx${filters.type === o.id ? ' on' : ''}`}
          onClick={() => onChange({ type: o.id })}
          aria-pressed={filters.type === o.id}
        >
          <span className="sw" style={{ background: o.color }} aria-hidden="true" />
          {o.label}
          <span className="n">{o.count}</span>
        </button>
      ))}

      <div className="fh">Status</div>
      {statusOpts.map((o) => (
        <button
          key={o.id}
          type="button"
          className={`fx${filters.status === o.id ? ' on' : ''}`}
          onClick={() => onChange({ status: o.id })}
          aria-pressed={filters.status === o.id}
        >
          <span className="sw" style={{ background: o.color }} aria-hidden="true" />
          {o.label}
          <span className="n">{o.count}</span>
        </button>
      ))}

      <div className="fh">Environment</div>
      {envOpts.map((o) => (
        <button
          key={o.id}
          type="button"
          className={`fx${filters.env === o.id ? ' on' : ''}`}
          onClick={() => onChange({ env: o.id })}
          aria-pressed={filters.env === o.id}
        >
          <span className="sw" style={{ background: o.color }} aria-hidden="true" />
          {o.label}
          <span className="n">{o.count}</span>
        </button>
      ))}

      <div className="fh">Coverage by platform</div>
      {topPlatforms.length === 0 ? (
        <div style={{ fontSize: 10.5, color: 'var(--tx2)' }}>No platforms loaded.</div>
      ) : (
        topPlatforms.map((p) => {
          const pct = Math.round((p.solved / maxTotal) * 100);
          return (
            <button
              key={p.id}
              type="button"
              className={`fx${filters.platform === p.id ? ' on' : ''}`}
              onClick={() => onChange({ platform: filters.platform === p.id ? 'all' : p.id })}
              aria-pressed={filters.platform === p.id}
              title={`${p.solved} of ${p.total} solved`}
            >
              <span className="sw" style={{ background: platformNames[p.id]?.c ?? 'var(--tx2)' }} aria-hidden="true" />
              <span className="cov">{platformNames[p.id]?.name ?? p.id}</span>
              <span className="n">{p.solved}/{p.total}</span>
              <span className="bar" style={{ width: '100%' }} aria-hidden="true">
                <i style={{ width: `${pct}%` }} />
              </span>
            </button>
          );
        })
      )}
    </aside>
  );
}
