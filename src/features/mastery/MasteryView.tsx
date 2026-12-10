import { useMemo } from 'react';
import { useOutletContext } from 'react-router-dom';
import type { WorkbenchContext } from '../../app/App';
import { EmptyState, PageShell, Panel } from '../../components/PageShell';
import { computeAllMastery, type EngineContext } from '@shared/engine/index.js';
import { MASTERY_BAR_ROWS } from '../../lib/format';

/** The mastery dashboard. */
export function MasteryView() {
  const { catalog, progress } = useOutletContext<WorkbenchContext>();
  const ctx: EngineContext = useMemo(() => ({ catalog, progress }), [catalog, progress]);

  const all = useMemo(() => computeAllMastery(ctx), [ctx]);
  const mastered = all.filter((m) => m.mastered).length;

  return (
    <PageShell
      eyebrow="PROGRESS"
      title="Mastery"
      subtitle="Concept 15 · Guided 15 · Practical 30 · Blind 25 · Explanation 10 · Retention 5. A class cannot be mastered on practical evidence alone."
      actions={
        <div className="kst" style={{ minWidth: 120 }}>
          <b>
            {mastered}/{all.length}
          </b>
          <i>MASTERED</i>
        </div>
      }
    >
      {all.length === 0 ? (
        <EmptyState title="No mastery data yet." detail="Solve a lab and the bars will start to move." />
      ) : (
        <Panel title="Per-vulnerability mastery">
          <div style={{ display: 'grid', gap: 12 }}>
            {all.map((m) => {
              const v = catalog.vulnerabilities.find((x) => x.key === m.vk);
              return (
                <div key={m.vk} style={{ borderBottom: '1px solid var(--line2)', paddingBottom: 11 }}>
                  <div style={{ display: 'flex', gap: 10, alignItems: 'baseline', marginBottom: 6 }}>
                    <span style={{ fontSize: 12, flex: 1, minWidth: 0 }}>{v?.name ?? m.vk}</span>
                    <span style={{ fontSize: 12, color: m.mastered ? 'var(--sig)' : 'var(--tx1)', fontWeight: 700 }}>
                      {m.score}%
                    </span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 6 }}>
                    {MASTERY_BAR_ROWS.map((r) => {
                      const val = m.bars[r.key as keyof typeof m.bars] ?? 0;
                      return (
                        <div key={r.key}>
                          <div className="mini">
                            <i
                              style={{
                                width: `${val}%`,
                                background: r.key === 'blind' ? 'var(--blu)' : 'var(--sig)',
                              }}
                            />
                          </div>
                          <div style={{ fontSize: 8.5, color: 'var(--tx2)', marginTop: 3, letterSpacing: '.08em' }}>
                            {r.label} {val}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  {!m.mastered && m.missing.length ? (
                    <div style={{ fontSize: 10, color: 'var(--amb)', marginTop: 6 }}>
                      BLOCKED: {m.missing.join(' · ')}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </Panel>
      )}
    </PageShell>
  );
}
