import { useOutletContext } from 'react-router-dom';
import type { WorkbenchContext } from '../../app/App';
import { EmptyState, PageShell, Panel } from '../../components/PageShell';

/** Blind assessments. */
export function AssessmentView() {
  const { catalog, handleStart } = useOutletContext<WorkbenchContext>();

  return (
    <PageShell
      eyebrow="ASSESSMENT"
      title="Blind Assessment"
      subtitle="A complete engagement with no label attached. Findings are recorded, not awarded — the score comes from your own evidence."
    >
      {catalog.assessments.length === 0 ? (
        <EmptyState title="No assessments configured." detail="This deployment's catalogue has no assessments yet." />
      ) : (
        catalog.assessments.map((a) => (
          <Panel key={a.id} title={a.title}>
            <div style={{ fontSize: 11.5, color: 'var(--tx1)', lineHeight: 1.65, marginBottom: 10 }}>{a.objective}</div>
            {a.phases?.length ? (
              <ol style={{ margin: '0 0 10px', paddingLeft: 18, color: 'var(--tx1)', fontSize: 11, lineHeight: 1.8 }}>
                {a.phases.map((p) => (
                  <li key={p.id}>
                    <b style={{ color: 'var(--tx0)' }}>{p.name}</b> — {p.desc}
                  </li>
                ))}
              </ol>
            ) : null}
            <button type="button" className="btn p" onClick={() => void handleStart(a.id)}>
              ▶ BEGIN ASSESSMENT
            </button>
          </Panel>
        ))
      )}
    </PageShell>
  );
}
