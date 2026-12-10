import { useMemo } from 'react';
import { useOutletContext } from 'react-router-dom';
import type { Review } from '@shared/types/index.js';
import type { WorkbenchContext } from '../../app/App';
import { PageShell, Panel } from '../../components/PageShell';
import { dueReviews, reviewTypeMeta, upcomingReviews, type EngineContext } from '@shared/engine/index.js';
import { daysUntil } from '@shared/engine/index.js';

/** The spaced-repetition review schedule. */
export function ReviewsView() {
  const { catalog, progress } = useOutletContext<WorkbenchContext>();
  const ctx: EngineContext = useMemo(() => ({ catalog, progress }), [catalog, progress]);

  const due = useMemo(() => dueReviews(ctx), [ctx]);
  const upcoming = useMemo(() => upcomingReviews(ctx, 30), [ctx]);
  const completed = useMemo(
    () => progress.reviews.filter((r) => r.status === 'completed').sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0)),
    [progress.reviews],
  );

  const name = (vk: string) => catalog.vulnerabilities.find((v) => v.key === vk)?.name ?? vk;

  return (
    <PageShell
      eyebrow="KNOWLEDGE"
      title="Reviews"
      subtitle="Reviews are scheduled +3 / +7 / +14 / +30 days after a vulnerability is mastered. They are the retention half of mastery — and the first thing the engine recommends."
    >
      <Panel title={`Due now (${due.length})`}>
        {due.length === 0 ? (
          <div style={{ fontSize: 11.5, color: 'var(--tx2)' }}>
            Nothing is due. Reviews appear here once you master a vulnerability class.
          </div>
        ) : (
          due.map((r) => (
            <ReviewRow key={r.id} r={r} name={name(r.vk)} overdue />
          ))
        )}
      </Panel>

      <Panel title={`Next 30 days (${upcoming.length})`}>
        {upcoming.length === 0 ? (
          <div style={{ fontSize: 11.5, color: 'var(--tx2)' }}>No reviews scheduled.</div>
        ) : (
          upcoming.map((r) => <ReviewRow key={r.id} r={r} name={name(r.vk)} />)
        )}
      </Panel>

      <Panel title={`Completed (${completed.length})`}>
        {completed.length === 0 ? (
          <div style={{ fontSize: 11.5, color: 'var(--tx2)' }}>No completed reviews yet.</div>
        ) : (
          completed.slice(0, 40).map((r) => <ReviewRow key={r.id} r={r} name={name(r.vk)} />)
        )}
      </Panel>
    </PageShell>
  );
}

function ReviewRow({ r, name, overdue }: { r: Review; name: string; overdue?: boolean }) {
  const meta = reviewTypeMeta(r.type);
  const d = daysUntil(r.due);
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: '1fr auto auto',
        gap: 12,
        alignItems: 'center',
        padding: '8px 0',
        borderBottom: '1px solid var(--line2)',
      }}
    >
      <div>
        <div style={{ fontSize: 12 }}>{name}</div>
        <div style={{ fontSize: 10, color: 'var(--tx2)', marginTop: 3 }}>
          {meta.label} · due {r.due}
          {r.status === 'completed' ? ' · completed' : r.status === 'skipped' ? ' · skipped' : ''}
        </div>
      </div>
      <span className="chip" style={{ color: overdue ? 'var(--amb)' : 'var(--tx2)' }}>
        {overdue ? (d === 0 ? 'DUE TODAY' : `${-d}D OVERDUE`) : `IN ${d}D`}
      </span>
      <span className="chip">{r.status.toUpperCase()}</span>
    </div>
  );
}
