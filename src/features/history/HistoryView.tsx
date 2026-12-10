import { useMemo, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import type { WorkbenchContext } from '../../app/App';
import { EmptyState, PageShell, Panel } from '../../components/PageShell';

const TYPES = ['all', 'solved', 'failed', 'started', 'mastered', 'review_done', 'activity'];

/** The activity history. */
export function HistoryView() {
  const { catalog, progress } = useOutletContext<WorkbenchContext>();
  const [filter, setFilter] = useState('all');

  const events = useMemo(() => {
    const list = progress.history;
    if (filter === 'all') return list;
    if (filter === 'started') return list.filter((e) => e.type === 'started' || e.type === 'activity');
    if (filter === 'activity') return list.filter((e) => e.type === 'activity');
    return list.filter((e) => e.type === filter);
  }, [progress.history, filter]);

  const fmt = (t: number) => new Date(t).toLocaleString();

  return (
    <PageShell
      eyebrow="PROGRESS"
      title="History"
      subtitle="A log of meaningful events — sessions started, labs solved, vulnerabilities mastered, reviews completed."
    >
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
        {TYPES.map((t) => (
          <button
            key={t}
            type="button"
            className={`chip${filter === t ? ' solved' : ''}`}
            style={{ cursor: 'pointer' }}
            onClick={() => setFilter(t)}
            aria-pressed={filter === t}
          >
            {t.replace('_', ' ').toUpperCase()}
          </button>
        ))}
      </div>

      <Panel title={`${events.length} event${events.length === 1 ? '' : 's'}`}>
        {events.length === 0 ? (
          <EmptyState title="No activity recorded yet." detail="Start a session and every meaningful action lands here." />
        ) : (
          events.slice(0, 200).map((e, i) => {
            const lab = e.labId ? catalog.labs.find((l) => l.id === e.labId) : null;
            const vuln = e.vk ? catalog.vulnerabilities.find((v) => v.key === e.vk) : null;
            return (
              <div
                key={`${e.t}-${i}`}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '150px 110px 1fr',
                  gap: 12,
                  padding: '6px 0',
                  borderBottom: '1px solid var(--line2)',
                  fontSize: 11.5,
                }}
              >
                <span style={{ color: 'var(--tx2)', fontSize: 10.5 }}>{fmt(e.t)}</span>
                <span className="chip" style={{ justifySelf: 'start' }}>
                  {String(e.type).replace('_', ' ')}
                </span>
                <span style={{ color: 'var(--tx1)' }}>
                  {lab?.title ?? vuln?.name ?? (typeof e.label === 'string' ? e.label : '')}
                </span>
              </div>
            );
          })
        )}
      </Panel>
    </PageShell>
  );
}
