import { useMemo, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import type { WorkbenchContext } from '../../app/App';
import { EmptyState, PageShell, Panel } from '../../components/PageShell';
import { computeMastery, type EngineContext } from '@shared/engine/index.js';

/** The attack-chain view. */
export function ChainsView() {
  const { catalog, progress } = useOutletContext<WorkbenchContext>();
  const [open, setOpen] = useState<string | null>(null);
  const ctx: EngineContext = useMemo(() => ({ catalog, progress }), [catalog, progress]);

  return (
    <PageShell
      eyebrow="PRACTICE"
      title="Attack Chains"
      subtitle="A chain links two vulnerability classes into one path: the first bug gets you in, the second one gets you further. Solving individual labs does not prove chaining."
    >
      {catalog.chains.length === 0 ? (
        <EmptyState title="No attack chains recorded." detail="This deployment's catalogue has no chains yet." />
      ) : (
        catalog.chains.map((c) => {
          const expanded = open === c.id;
          const target = catalog.labs.find((l) => l.id === c.targetId);
          return (
            <Panel key={c.id}>
              <div style={{ display: 'flex', gap: 10, alignItems: 'baseline', marginBottom: 8 }}>
                <span style={{ fontSize: 13, fontWeight: 700, flex: 1 }}>{c.title}</span>
                <span className="chip">{c.difficulty}</span>
                <span className="chip">~{c.est}m</span>
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--tx1)', lineHeight: 1.6, marginBottom: 9 }}>{c.objective}</div>

              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
                {c.links.map((lk) => {
                  const m = computeMastery(ctx, lk);
                  const v = catalog.vulnerabilities.find((x) => x.key === lk);
                  return (
                    <span key={lk} className="chip" title={`mastery ${m?.score ?? 0}%`}>
                      {v?.name ?? lk} · {m?.score ?? 0}%
                    </span>
                  );
                })}
              </div>

              <button type="button" className="btn sm" onClick={() => setOpen(expanded ? null : c.id)} aria-expanded={expanded}>
                {expanded ? 'HIDE STEPS' : 'SHOW STEPS'}
              </button>
              {target ? (
                <span style={{ fontSize: 10.5, color: 'var(--tx2)', marginLeft: 10 }}>
                  target: {target.title}
                </span>
              ) : null}

              {expanded ? (
                <div style={{ marginTop: 12 }}>
                  {c.steps.map((s, i) => (
                    <div key={i} style={{ display: 'grid', gridTemplateColumns: '92px 1fr', gap: 12, padding: '7px 0' }}>
                      <span className="chip" style={{ justifySelf: 'start' }}>
                        {s.n}
                      </span>
                      <div>
                        <div style={{ fontSize: 11.5, color: 'var(--tx0)', fontWeight: 700 }}>{s.t}</div>
                        <div style={{ fontSize: 11, color: 'var(--tx1)', lineHeight: 1.6 }}>{s.d}</div>
                      </div>
                    </div>
                  ))}
                  <div
                    style={{
                      marginTop: 10,
                      padding: '10px 12px',
                      border: '1px solid var(--line2)',
                      borderRadius: 4,
                      background: 'var(--bg2)',
                      fontSize: 11.5,
                      color: 'var(--tx1)',
                      lineHeight: 1.65,
                    }}
                  >
                    <b style={{ color: 'var(--amb)' }}>WHY THIS WORKS</b>
                    <div style={{ marginTop: 5 }}>{c.why}</div>
                  </div>
                </div>
              ) : null}
            </Panel>
          );
        })
      )}
    </PageShell>
  );
}
