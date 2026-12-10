import { Link } from 'react-router-dom';
import type { MasterySnapshot, Weakness } from '@shared/types/index.js';
import { fmtClockFull } from '@shared/engine/index.js';
import { MASTERY_BAR_ROWS } from '../lib/format';
import { useLiveSession } from '../features/practice/SessionProvider';

interface ContextPanelProps {
  mastery: MasterySnapshot | null;
  masteryTitle: string;
  weaknesses: Weakness[];
  streakDays: number;
  platformsThisWeek: number;
  heat: Record<string, number>;
  onPause: () => void;
  onGiveUp: () => void;
  onStartPractice: () => void;
  canStart: boolean;
}

/** The right-hand contextual column (File A `.ctx`). */
export function ContextPanel({
  mastery,
  masteryTitle,
  weaknesses,
  streakDays,
  platformsThisWeek,
  heat,
  onPause,
  onGiveUp,
  onStartPractice,
  canStart,
}: ContextPanelProps) {
  const { session, elapsed, running } = useLiveSession();

  return (
    <aside className="ctx" aria-label="Context">
      {/* ---------------- mastery ---------------- */}
      <div className="panel">
        <div className="pt">Mastery — {masteryTitle}</div>
        {mastery ? (
          <>
            <div className="big">
              {mastery.score}
              <small>% weighted</small>
            </div>
            <div style={{ height: 9 }} />
            {MASTERY_BAR_ROWS.map((r) => {
              const v = mastery.bars[r.key as keyof typeof mastery.bars] ?? 0;
              const color = r.key === 'blind' ? 'var(--blu)' : 'var(--sig)';
              return (
                <div className="mb" key={r.key}>
                  <s>{r.label}</s>
                  <div className="b">
                    <i style={{ width: `${v}%`, background: color }} />
                  </div>
                  <u>{v}</u>
                </div>
              );
            })}
            <div style={{ fontSize: 10, color: 'var(--tx2)', marginTop: 9, lineHeight: 1.5 }}>
              {mastery.mastered
                ? 'MASTERED — every requirement is met.'
                : `BLOCKED: ${mastery.missing.join(' · ') || 'score below 80%'}`}
            </div>
          </>
        ) : (
          <div style={{ fontSize: 11, color: 'var(--tx2)', lineHeight: 1.6 }}>
            No mastery data yet. Start a lab to build evidence — reading a briefing alone does not move the
            score.
          </div>
        )}
      </div>

      {/* ---------------- active session ---------------- */}
      <div className="panel">
        <div className="pt">Active session</div>
        {session ? (
          <>
            <div className="timer">{fmtClockFull(elapsed)}</div>
            <div style={{ display: 'flex', gap: 7, marginTop: 11 }}>
              <button type="button" className="btn sm" style={{ flex: 1 }} onClick={onPause}>
                {running ? '❚❚ PAUSE' : '▶ RESUME'}
              </button>
              <button type="button" className="btn sm danger" style={{ flex: 1 }} onClick={onGiveUp}>
                GIVE UP
              </button>
            </div>
            <div style={{ fontSize: 10, color: 'var(--tx2)', marginTop: 7 }}>
              {session.practiceMode.toUpperCase()} · {session.hintsUsed} hint
              {session.hintsUsed === 1 ? '' : 's'} used
            </div>
          </>
        ) : (
          <>
            <div className="timer" style={{ color: 'var(--tx2)' }}>
              00:00:00
            </div>
            <div style={{ display: 'flex', gap: 7, marginTop: 11 }}>
              <button type="button" className="btn sm p" style={{ flex: 1 }} onClick={onStartPractice} disabled={!canStart}>
                ▶ START
              </button>
            </div>
            <div style={{ fontSize: 10, color: 'var(--tx2)', marginTop: 7 }}>No session running.</div>
          </>
        )}

        <Heatmap heat={heat} />

        <div style={{ fontSize: 10, color: 'var(--tx2)', marginTop: 7 }}>
          {streakDays}-day streak &nbsp;·&nbsp; {platformsThisWeek} platform
          {platformsThisWeek === 1 ? '' : 's'} this week
        </div>
      </div>

      {/* ---------------- weaknesses ---------------- */}
      <div
        className="pt"
        style={{ fontSize: 9.5, letterSpacing: '.16em', color: 'var(--tx2)', textTransform: 'uppercase', margin: '14px 0 9px' }}
      >
        Weakness detected
      </div>
      {weaknesses.length === 0 ? (
        <div
          className="weak"
          style={{ borderColor: 'var(--line2)', background: 'var(--bg2)' }}
        >
          <div className="wt" style={{ color: 'var(--tx1)' }}>
            No weakness detected yet
          </div>
          <div className="wd">
            Weaknesses are evidence-backed. Attempt and solve labs and the engine will describe exactly how you
            are weak.
          </div>
        </div>
      ) : (
        weaknesses.slice(0, 4).map((w) => (
          <div className="weak" key={w.id + w.vk}>
            <div className="wt">
              {w.vuln} — {w.catLabel.toLowerCase().replace(' weakness', '')}
            </div>
            <div className="wd">{w.why}</div>
            <div className="wa">
              {w.actions.map((a, ai) => (
                <div key={`${a}-${ai}`}>→ {a}</div>
              ))}
              <div style={{ marginTop: 6 }}>
                <Link to={`/vulnerabilities?key=${encodeURIComponent(w.vk)}`} style={{ fontSize: 10.5 }}>
                  open the brief →
                </Link>
              </div>
            </div>
          </div>
        ))
      )}
    </aside>
  );
}

/** A 12-day practice heatmap. */
function Heatmap({ heat }: { heat: Record<string, number> }) {
  const days: { key: string; minutes: number }[] = [];
  const base = new Date();
  for (let i = 11; i >= 0; i--) {
    const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    days.push({ key, minutes: heat[key] ?? 0 });
  }
  const max = Math.max(1, ...days.map((d) => d.minutes));

  return (
    <div className="hm" title="Practice minutes over the last 12 days">
      {days.map((d) => {
        const intensity = d.minutes === 0 ? 0 : 0.22 + 0.5 * (d.minutes / max);
        return (
          <i
            key={d.key}
            style={{ background: d.minutes === 0 ? 'var(--bg4)' : `rgba(78,224,138,${intensity.toFixed(2)})` }}
            title={`${d.key} — ${Math.round(d.minutes)} min`}
          />
        );
      })}
    </div>
  );
}
