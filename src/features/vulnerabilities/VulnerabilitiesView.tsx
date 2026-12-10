import { useMemo, useState } from 'react';
import { useOutletContext, useSearchParams } from 'react-router-dom';
import type { WorkbenchContext } from '../../app/App';
import { EmptyState, KeyValues, PageShell, Panel } from '../../components/PageShell';
import { computeMastery, progressionStage, type EngineContext } from '@shared/engine/index.js';

/** The vulnerability briefings, masteries and per-vulnerability labs. */
export function VulnerabilitiesView() {
  const { catalog, progress, handleStart } = useOutletContext<WorkbenchContext>();
  const [params, setParams] = useSearchParams();
  const [open, setOpen] = useState<string | null>(params.get('key'));

  const ctx: EngineContext = useMemo(() => ({ catalog, progress }), [catalog, progress]);

  const key = open ?? catalog.vulnerabilities[0]?.key ?? null;
  const vuln = catalog.vulnerabilities.find((v) => v.key === key) ?? null;
  const brief = key ? catalog.briefs[key] : undefined;
  const mastery = key ? computeMastery(ctx, key) : null;
  const stage = key ? progressionStage(ctx, key) : null;
  const labs = catalog.labs.filter((l) => l.v === key);

  const select = (k: string) => {
    setOpen(k);
    setParams({ key: k });
  };

  return (
    <PageShell
      eyebrow="KNOWLEDGE"
      title="Vulnerabilities"
      subtitle={`${catalog.vulnerabilities.length} vulnerability classes in the curriculum. A briefing explains the bug; the labs are where you prove it.`}
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(180px, 250px) 1fr', gap: 14, alignItems: 'start' }}>
        <nav aria-label="Vulnerability list" style={{ display: 'grid', gap: 3 }}>
          {catalog.vulnerabilities.map((v) => {
            const m = computeMastery(ctx, v.key);
            const active = v.key === key;
            return (
              <button
                key={v.key}
                type="button"
                onClick={() => select(v.key)}
                className={`fx${active ? ' on' : ''}`}
                aria-current={active ? 'true' : undefined}
              >
                <span className="sw" style={{ background: m?.mastered ? 'var(--sig)' : active ? 'var(--sig)' : 'var(--tx2)' }} />
                <span className="cov" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {v.name}
                </span>
                <span className="n">{m?.score ?? 0}</span>
              </button>
            );
          })}
        </nav>

        <div>
          {!vuln ? (
            <EmptyState title="No vulnerability selected." detail="Pick a class from the list." />
          ) : (
            <>
              <Panel>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
                  <span className="chip">{vuln.tag}</span>
                  {vuln.day ? <span className="chip">DAY {vuln.day}</span> : null}
                  {stage ? <span className="chip guided">{stage.label}</span> : null}
                  {mastery?.mastered ? <span className="chip solved">MASTERED</span> : null}
                </div>
                <div style={{ fontSize: 12, color: 'var(--tx1)', lineHeight: 1.65, marginBottom: 12 }}>{vuln.summary}</div>

                {brief ? (
                  <KeyValues
                    rows={[
                      { k: 'WHAT', v: brief.what ?? '—' },
                      { k: 'MINDSET', v: brief.mindset ?? '—' },
                      { k: 'EXPLOIT', v: brief.exploit ?? '—' },
                      { k: 'IMPACT', v: brief.impact ?? '—' },
                    ]}
                  />
                ) : (
                  <div style={{ fontSize: 11, color: 'var(--tx2)' }}>
                    No briefing recorded for this class yet — use the method notes on the labs.
                  </div>
                )}
              </Panel>

              {vuln.points.length ? (
                <Panel title="What you need to know">
                  <ul style={{ margin: 0, paddingLeft: 16, color: 'var(--tx1)', fontSize: 11.5, lineHeight: 1.75 }}>
                    {vuln.points.map((p, i) => (
                      <li key={i}>{p}</li>
                    ))}
                  </ul>
                </Panel>
              ) : null}

              <Panel title={`Labs for ${vuln.name} (${labs.length})`}>
                {labs.length === 0 ? (
                  <div style={{ fontSize: 11.5, color: 'var(--tx2)' }}>No catalogue labs reference this class.</div>
                ) : (
                  labs.map((l) => (
                    <div
                      key={l.id}
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '1fr auto',
                        gap: 12,
                        alignItems: 'center',
                        padding: '7px 0',
                        borderBottom: '1px solid var(--line2)',
                      }}
                    >
                      <div>
                        <div style={{ fontSize: 12 }}>{l.title}</div>
                        <div style={{ fontSize: 10, color: 'var(--tx2)', marginTop: 3 }}>
                          {l.type} · {l.resourceType} · {l.difficulty ?? l.diff ?? 'unknown'}
                        </div>
                      </div>
                      <button type="button" className="btn sm" onClick={() => void handleStart(l.id)}>
                        ▶ START
                      </button>
                    </div>
                  ))
                )}
              </Panel>
            </>
          )}
        </div>
      </div>
    </PageShell>
  );
}
