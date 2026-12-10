import { useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import type { WorkbenchContext } from '../../app/App';
import { EmptyState, PageShell, Panel } from '../../components/PageShell';

interface Finding {
  id: string;
  title: string;
  severity: string;
  confirmed: boolean;
  falsePositive: boolean;
  evidence: string;
}

/** The bug-hunting mode. */
export function BugHunterView() {
  const { catalog, handleStart } = useOutletContext<WorkbenchContext>();
  const [findings, setFindings] = useState<Finding[]>([]);
  const [title, setTitle] = useState('');
  const [severity, setSeverity] = useState('medium');
  const [evidence, setEvidence] = useState('');

  const add = () => {
    if (!title.trim()) return;
    setFindings((f) => [
      ...f,
      { id: `f-${Date.now()}`, title: title.trim(), severity, confirmed: false, falsePositive: false, evidence },
    ]);
    setTitle('');
    setEvidence('');
  };

  return (
    <PageShell
      eyebrow="ASSESSMENT"
      title="Bug Hunter Mode"
      subtitle="Work a target like an engagement. Record what you find, keep the evidence, and mark what you could not reproduce — false positives are honest output, not failure."
    >
      <Panel title="Record a finding">
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 120px auto', gap: 8, marginBottom: 8 }}>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="finding title"
            aria-label="Finding title"
            style={inputStyle}
          />
          <select value={severity} onChange={(e) => setSeverity(e.target.value)} style={inputStyle} aria-label="Severity">
            <option value="low">low</option>
            <option value="medium">medium</option>
            <option value="high">high</option>
            <option value="critical">critical</option>
          </select>
          <button type="button" className="btn p" onClick={add}>
            ADD
          </button>
        </div>
        <textarea
          value={evidence}
          onChange={(e) => setEvidence(e.target.value)}
          rows={3}
          placeholder="evidence — request, response, reproduction steps"
          aria-label="Finding evidence"
          style={{ ...inputStyle, resize: 'vertical', lineHeight: 1.55 }}
        />
      </Panel>

      <Panel title={`Findings (${findings.length})`}>
        {findings.length === 0 ? (
          <EmptyState title="No findings recorded yet." detail="Record what you actually observed. Nothing here is pre-filled or awarded for you." />
        ) : (
          findings.map((f) => (
            <div key={f.id} style={{ padding: '9px 0', borderBottom: '1px solid var(--line2)' }}>
              <div style={{ display: 'flex', gap: 10, alignItems: 'baseline' }}>
                <span style={{ fontSize: 12, flex: 1 }}>{f.title}</span>
                <span className="chip">{f.severity}</span>
                <span className={`chip${f.confirmed ? ' solved' : f.falsePositive ? ' failed' : ''}`}>
                  {f.falsePositive ? 'FALSE POSITIVE' : f.confirmed ? 'CONFIRMED' : 'UNCONFIRMED'}
                </span>
              </div>
              {f.evidence ? (
                <div style={{ fontSize: 11, color: 'var(--tx1)', marginTop: 6, lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>
                  {f.evidence}
                </div>
              ) : null}
              <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                <button
                  type="button"
                  className="btn sm"
                  onClick={() => setFindings((all) => all.map((x) => (x.id === f.id ? { ...x, confirmed: !x.confirmed } : x)))}
                >
                  {f.confirmed ? 'UNCONFIRM' : 'CONFIRM'}
                </button>
                <button
                  type="button"
                  className="btn sm"
                  onClick={() =>
                    setFindings((all) => all.map((x) => (x.id === f.id ? { ...x, falsePositive: !x.falsePositive, confirmed: false } : x)))
                  }
                >
                  {f.falsePositive ? 'UNMARK FP' : 'MARK FALSE POSITIVE'}
                </button>
                <button
                  type="button"
                  className="btn sm danger"
                  onClick={() => setFindings((all) => all.filter((x) => x.id !== f.id))}
                >
                  DELETE
                </button>
              </div>
            </div>
          ))
        )}
      </Panel>

      <Panel title="Targets">
        {catalog.bugHunterTargets.length === 0 ? (
          <div style={{ fontSize: 11.5, color: 'var(--tx2)' }}>No bug-hunting targets configured.</div>
        ) : (
          catalog.bugHunterTargets.map((t) => (
            <div key={t.id} style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 12, padding: '8px 0', borderBottom: '1px solid var(--line2)' }}>
              <div>
                <div style={{ fontSize: 12 }}>{t.title}</div>
                <div style={{ fontSize: 10.5, color: 'var(--tx2)', marginTop: 3, lineHeight: 1.6 }}>{t.objective}</div>
              </div>
              <button type="button" className="btn sm" onClick={() => void handleStart(t.id)}>
                ▶ START
              </button>
            </div>
          ))
        )}
      </Panel>
    </PageShell>
  );
}

const inputStyle: React.CSSProperties = {
  width: '100%',
  background: 'var(--bg2)',
  border: '1px solid var(--line)',
  borderRadius: 3,
  color: 'var(--tx0)',
  fontFamily: 'var(--f)',
  fontSize: 12,
  padding: '8px 9px',
};
