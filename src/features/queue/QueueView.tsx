import { useOutletContext } from 'react-router-dom';
import type { WorkbenchContext } from '../../app/App';
import { PageShell, EmptyState, Panel } from '../../components/PageShell';
import { environmentLabel, minutesLabel, platformName, statusClass, statusLabel, typeChipClass, typeLabel } from '../../lib/format';

/** The full practice queue. */
export function QueueView() {
  const { catalog, progress, queue, setSelectedId, handleStart } = useOutletContext<WorkbenchContext>();

  const solved = queue.filter((l) => progress.labs[l.id]?.status === 'solved').length;

  return (
    <PageShell
      eyebrow="PRACTICE"
      title="Lab Queue"
      subtitle="A shortlist of what you intend to attack next. Reordering and removal are stored with your account."
      actions={
        <button type="button" className="btn" onClick={() => void handleStart(queue[0]?.id ?? '')} disabled={!queue.length}>
          ▶ START TOP OF QUEUE
        </button>
      }
    >
      {queue.length === 0 ? (
        <EmptyState
          title="Your queue is empty."
          detail="Queue a lab from Search Labs, or start one directly from the workbench. Nothing is recorded until you actually attempt something."
        />
      ) : (
        <>
          <Panel title={`${queue.length} queued · ${solved} already solved`}>
            {queue.map((l, i) => {
              const p = progress.labs[l.id];
              const status = p?.status ?? 'available';
              return (
                <div
                  key={l.id}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '26px 1fr auto',
                    gap: 12,
                    alignItems: 'center',
                    padding: '9px 0',
                    borderBottom: i === queue.length - 1 ? 'none' : '1px solid var(--line2)',
                  }}
                >
                  <span style={{ fontSize: 10, color: 'var(--tx2)', textAlign: 'center' }}>
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <div>
                    <div style={{ fontSize: 12.5, marginBottom: 4 }}>{l.title}</div>
                    <div className="sb" style={{ fontSize: 10.5, color: 'var(--tx2)', display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <span className={typeChipClass(l.type)}>{typeLabel(l.type)}</span>
                      <span className="chip">{platformName(catalog.platformMeta, l.plat)}</span>
                      <span>{minutesLabel(l.est ?? l.estimatedMinutes)}</span>
                      <span>{environmentLabel(l)}</span>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span className={statusClass(status)}>{statusLabel(status)}</span>
                    <button type="button" className="btn sm" onClick={() => setSelectedId(l.id)}>
                      SELECT
                    </button>
                    <button type="button" className="btn sm p" onClick={() => void handleStart(l.id)}>
                      ▶
                    </button>
                  </div>
                </div>
              );
            })}
          </Panel>
        </>
      )}
    </PageShell>
  );
}
