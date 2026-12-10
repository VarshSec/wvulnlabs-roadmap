import { useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import type { WorkbenchContext } from '../../app/App';
import { PageShell, Panel } from '../../components/PageShell';

/** The hunting methodology stages. */
export function MethodologyView() {
  const { catalog } = useOutletContext<WorkbenchContext>();
  const [open, setOpen] = useState<string | null>(catalog.huntStages[0]?.id ?? null);

  return (
    <PageShell
      eyebrow="HUNTING"
      title="Methodology"
      subtitle="How a hunter discovers, validates, exploits, chains and reports. Stages build on each other — the point is the method, not a payload list."
    >
      {catalog.huntStages.map((s) => {
        const expanded = open === s.id;
        return (
          <Panel key={s.id}>
            <div style={{ display: 'flex', gap: 12, alignItems: 'baseline', marginBottom: 8 }}>
              <span className="chip">{s.num}</span>
              <span style={{ fontSize: 13, fontWeight: 700, flex: 1 }}>{s.name}</span>
              <button type="button" className="btn sm" onClick={() => setOpen(expanded ? null : s.id)} aria-expanded={expanded}>
                {expanded ? 'CLOSE' : 'OPEN'}
              </button>
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--tx1)', lineHeight: 1.6, marginBottom: 8 }}>{s.goal}</div>
            {expanded ? (
              <div style={{ display: 'grid', gap: 11, marginTop: 10 }}>
                <div>
                  <div className="pt" style={{ marginBottom: 5 }}>MINDSET</div>
                  <div style={{ fontSize: 11.5, color: 'var(--tx1)', lineHeight: 1.65, fontStyle: 'italic' }}>{s.mindset}</div>
                </div>
                <div>
                  <div className="pt" style={{ marginBottom: 5 }}>LOOK FOR</div>
                  <ul style={{ margin: 0, paddingLeft: 16, fontSize: 11.5, color: 'var(--tx1)', lineHeight: 1.75 }}>
                    {s.look.map((x, i) => (
                      <li key={i}>{x}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <div className="pt" style={{ marginBottom: 5 }}>COMMON MISTAKES</div>
                  <ul style={{ margin: 0, paddingLeft: 16, fontSize: 11.5, color: 'var(--amb)', lineHeight: 1.75 }}>
                    {s.mistakes.map((x, i) => (
                      <li key={i}>{x}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <div className="pt" style={{ marginBottom: 5 }}>EXERCISE</div>
                  <div style={{ fontSize: 11.5, color: 'var(--tx1)', lineHeight: 1.65 }}>{s.exercise}</div>
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {s.vulns.map((vk) => (
                    <span key={vk} className="chip">
                      {catalog.vulnerabilities.find((v) => v.key === vk)?.name ?? vk}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}
          </Panel>
        );
      })}
    </PageShell>
  );
}
