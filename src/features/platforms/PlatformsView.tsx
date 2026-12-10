import { useMemo, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import type { WorkbenchContext } from '../../app/App';
import { EmptyState, PageShell, Panel } from '../../components/PageShell';

/** The practice-platform directory. */
export function PlatformsView() {
  const { catalog, progress } = useOutletContext<WorkbenchContext>();
  const [q, setQ] = useState('');

  const usage = useMemo(() => {
    const map = new Map<string, { total: number; solved: number; local: number }>();
    for (const l of catalog.labs) {
      const e = map.get(l.plat) ?? { total: 0, solved: 0, local: 0 };
      e.total++;
      if (progress.labs[l.id]?.status === 'solved') e.solved++;
      if (l.environment === 'local' || l.local) e.local++;
      map.set(l.plat, e);
    }
    return map;
  }, [catalog.labs, progress.labs]);

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return catalog.platforms.filter(
      (p) => !needle || `${p.n} ${p.u} ${p.note} ${p.t} ${p.a}`.toLowerCase().includes(needle),
    );
  }, [catalog.platforms, q]);

  return (
    <PageShell
      eyebrow="SOURCES"
      title="Lab Platforms"
      subtitle={`${catalog.platforms.length} legal, training-intended practice environments. Each entry links to the project's own documentation — the app never claims a target is running locally.`}
    >
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="filter platforms…"
        aria-label="Filter platforms"
        style={{
          width: '100%',
          background: 'var(--bg2)',
          border: '1px solid var(--line)',
          borderRadius: 3,
          color: 'var(--tx0)',
          fontFamily: 'var(--f)',
          fontSize: 12,
          padding: '8px 10px',
          marginBottom: 14,
        }}
      />

      {list.length === 0 ? (
        <EmptyState title="No platforms match that filter." detail="Clear the filter box to see the full directory." />
      ) : (
        <Panel title={`${list.length} platforms`}>
          {list.map((p) => {
            const u = usage.get(p.n);
            return (
              <div
                key={`${p.u}|${p.n}`}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr auto',
                  gap: 12,
                  padding: '9px 0',
                  borderBottom: '1px solid var(--line2)',
                  alignItems: 'baseline',
                }}
              >
                <div>
                  <div style={{ fontSize: 12, marginBottom: 3 }}>
                    <a href={p.u} target="_blank" rel="noopener noreferrer">
                      {p.n}
                    </a>
                  </div>
                  <div style={{ fontSize: 10.5, color: 'var(--tx2)', lineHeight: 1.6 }}>{p.note}</div>
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                  <span className="chip">{p.t.replace('_', ' ')}</span>
                  <span className="chip">{p.a}</span>
                  {u && u.total ? (
                    <span className="chip solved" title="solved / total catalogue records">
                      {u.solved}/{u.total}
                    </span>
                  ) : null}
                </div>
              </div>
            );
          })}
        </Panel>
      )}
    </PageShell>
  );
}
