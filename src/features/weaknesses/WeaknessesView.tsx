import { useMemo } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import type { WorkbenchContext } from '../../app/App';
import { EmptyState, PageShell, Panel } from '../../components/PageShell';
import { detectWeaknesses, type EngineContext } from '@shared/engine/index.js';

/** The detected-weaknesses view. */
export function WeaknessesView() {
  const { catalog, progress } = useOutletContext<WorkbenchContext>();
  const ctx: EngineContext = useMemo(() => ({ catalog, progress }), [catalog, progress]);
  const weaknesses = useMemo(() => detectWeaknesses(ctx), [ctx]);

  return (
    <PageShell
      eyebrow="PROGRESS"
      title="Weaknesses"
      subtitle="Every weakness here is evidence-backed: it comes from your own attempts, scores, hint usage and reflection — not from a heuristic on nothing."
    >
      {weaknesses.length === 0 ? (
        <EmptyState
          title="No weakness detected yet."
          detail="Attempt and solve labs. The engine then describes exactly how you are weak, with the evidence that supports it."
        />
      ) : (
        weaknesses.map((w) => (
          <Panel key={`${w.vk}:${w.id}`}>
            <div style={{ display: 'flex', gap: 10, alignItems: 'baseline', marginBottom: 7 }}>
              <span
                style={{
                  fontSize: 12.5,
                  fontWeight: 700,
                  color: w.severity === 'high' ? 'var(--red)' : 'var(--amb)',
                }}
              >
                {w.vuln} — {w.catLabel.toLowerCase()}
              </span>
              <span className="chip" style={{ marginLeft: 'auto' }}>
                {w.severity.toUpperCase()}
              </span>
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--tx1)', lineHeight: 1.65, marginBottom: 10 }}>{w.why}</div>
            <div style={{ fontSize: 10.5, color: 'var(--tx1)', paddingLeft: 13, lineHeight: 1.8 }}>
              {w.actions.map((a, ai) => (
                <div key={`${a}-${ai}`}>→ {a}</div>
              ))}
            </div>
            <div
              style={{
                marginTop: 11,
                paddingTop: 9,
                borderTop: '1px solid var(--line2)',
                fontSize: 10,
                color: 'var(--tx2)',
                display: 'flex',
                gap: 14,
                flexWrap: 'wrap',
              }}
            >
              <span>solved {w.stats.solved}</span>
              <span>attempted {w.stats.attempted}</span>
              <span>failed {w.stats.failed}</span>
              <span>avg score {w.stats.avgScore}</span>
              <span>hint use {w.stats.hintDep}%</span>
              <span>blind {w.stats.blindSolved}/{w.stats.blindTotal}</span>
              <Link to={`/vulnerabilities?key=${encodeURIComponent(w.vk)}`} style={{ marginLeft: 'auto' }}>
                open the brief →
              </Link>
            </div>
          </Panel>
        ))
      )}
    </PageShell>
  );
}
