import { useMemo, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import type { WorkbenchContext } from '../../app/App';
import { EmptyState, PageShell, Panel } from '../../components/PageShell';
import { blindCandidates, blindStats, type EngineContext } from '@shared/engine/index.js';

/**
 * Blind practice.
 *
 * The vulnerability label is hidden. The catalogue's `blind` brief is shown
 * instead, so the user has something to work with without being told the class.
 */
export function BlindPracticeView() {
  const { catalog, progress, handleStart } = useOutletContext<WorkbenchContext>();
  const ctx: EngineContext = useMemo(() => ({ catalog, progress }), [catalog, progress]);
  const [revealed, setRevealed] = useState<string | null>(null);

  const stats = useMemo(() => blindStats(ctx), [ctx]);
  const candidates = useMemo(() => blindCandidates(ctx).slice(0, 24), [ctx]);

  return (
    <PageShell
      eyebrow="ASSESSMENT"
      title="Blind Practice"
      subtitle="An unlabelled target. You are not told which vulnerability class it is — you have to work it out from behaviour, then prove it."
      actions={
        <div className="kst" style={{ minWidth: 150 }}>
          <b>{stats.eligible}</b>
          <i>ELIGIBLE TARGETS</i>
        </div>
      }
    >
      <Panel title="Your blind record">
        <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap', fontSize: 11.5, color: 'var(--tx1)' }}>
          <span>
            <b style={{ color: 'var(--sig)' }}>{stats.attempts}</b> attempts
          </span>
          <span>
            <b style={{ color: 'var(--sig)' }}>{stats.solved}</b> solved
          </span>
          <span>
            <b style={{ color: 'var(--blu)' }}>{stats.idRate}%</b> identified the class
          </span>
          <span>
            <b style={{ color: 'var(--tx1)' }}>{stats.families}</b> families represented
          </span>
        </div>
      </Panel>

      {candidates.length === 0 ? (
        <EmptyState title="No blind-eligible targets." detail="Blind mode requires a verified individual challenge with a confirmed URL and title." />
      ) : (
        <Panel title="Candidate targets">
          {candidates.map((c) => {
            const l = c.lab;
            const isRevealed = revealed === l.id;
            const blindBrief = l.blind ?? 'You are given this target with no description of the flaw. Determine what is wrong, exploit it, and prove the impact.';
            return (
              <div key={l.id} style={{ padding: '10px 0', borderBottom: '1px solid var(--line2)' }}>
                <div style={{ display: 'flex', gap: 10, alignItems: 'baseline', marginBottom: 6 }}>
                  <span style={{ fontSize: 12, flex: 1, minWidth: 0 }}>
                    {isRevealed ? l.title : `Target ${l.id}`}
                  </span>
                  {c.why.map((w, wi) => (
                    <span key={`${w}-${wi}`} className="chip">
                      {w}
                    </span>
                  ))}
                  <button type="button" className="btn sm" onClick={() => setRevealed(isRevealed ? null : l.id)}>
                    {isRevealed ? 'HIDE' : 'REVEAL'}
                  </button>
                  <button type="button" className="btn sm p" onClick={() => void handleStart(l.id)}>
                    ▶
                  </button>
                </div>
                <div style={{ fontSize: 11, color: 'var(--tx1)', lineHeight: 1.6 }}>{blindBrief}</div>
                {isRevealed ? (
                  <div style={{ fontSize: 10.5, color: 'var(--amb)', marginTop: 5 }}>
                    {catalog.vulnerabilities.find((v) => v.key === l.v)?.name ?? l.v} · {l.subtype ?? l.type}
                  </div>
                ) : null}
              </div>
            );
          })}
        </Panel>
      )}
    </PageShell>
  );
}
