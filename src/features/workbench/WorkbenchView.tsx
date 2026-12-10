import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import type { Catalog, Lab, Progress, Recommendation } from '@shared/types/index.js';
import { type EngineContext, computeMastery } from '@shared/engine/index.js';
import { environmentLabel, minutesLabel, platformName, statusClass, statusLabel, typeChipClass, typeLabel } from '../../lib/format';

interface WorkbenchViewProps {
  catalog: Catalog;
  progress: Progress;
  recommendation: Recommendation | null;
  queue: Lab[];
  selectedId: string | null;
  onSelect: (labId: string) => void;
  onStart: (labId: string) => void;
  onOpenBriefing: (labId: string) => void;
  onOpenQueue: () => void;
}

/** The central workbench panel: the recommended lab plus the practice queue. */
export function WorkbenchView({
  catalog,
  progress,
  recommendation,
  queue,
  selectedId,
  onSelect,
  onStart,
  onOpenBriefing,
  onOpenQueue,
}: WorkbenchViewProps) {
  const ctx: EngineContext = { catalog, progress };
  const heroLab = recommendation?.lab ?? null;

  const heroMastery = useMemo(
    () => (heroLab ? computeMastery(ctx, heroLab.v) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [heroLab?.id, progress],
  );

  const vulnName = heroLab ? catalog.vulnerabilities.find((v) => v.key === heroLab.v)?.name ?? heroLab.v : '';

  return (
    <main className="main" id="main">
      {heroLab ? (
        <section className="hero" aria-labelledby="hero-title">
          <div className="ey">NEXT UP &nbsp;·&nbsp; RECOMMENDED BY THE ENGINE</div>
          <h1 id="hero-title">{heroLab.title}</h1>
          <div className="obj">{heroLab.objective ?? heroLab.obj ?? 'Practise this vulnerability class.'}</div>
          <div className="meta">
            <span className={typeChipClass(heroLab.type)}>{typeLabel(heroLab.type)} LAB</span>
            {heroLab.difficulty ? <span className="chip">{String(heroLab.difficulty).toUpperCase()}</span> : null}
            <span className="chip">~{minutesLabel(heroLab.est ?? heroLab.estimatedMinutes).toUpperCase()}</span>
            <span className="chip">{platformName(catalog.platformMeta, heroLab.plat).toUpperCase()}</span>
            <span className="chip">{environmentLabel(heroLab)}</span>
            {heroLab.resourceType !== 'LAB' ? <span className="chip pool">{heroLab.resourceType}</span> : null}
          </div>
          <div className="why">
            <div>
              <b>WHY</b> &nbsp;{recommendation?.reason ?? 'Next unsolved lab for this vulnerability.'}
              {heroMastery ? ` Mastery on ${vulnName} is ${heroMastery.score}%.` : ''}
            </div>
          </div>
          <div className="cta" style={{ marginTop: 13 }}>
            <button type="button" className="btn p" onClick={() => onStart(heroLab.id)}>
              ▶ START PRACTICE
            </button>
            <button type="button" className="btn" onClick={onOpenQueue}>
              QUEUE
            </button>
            <button type="button" className="btn" onClick={() => onOpenBriefing(heroLab.id)}>
              BRIEFING
            </button>
          </div>
        </section>
      ) : (
        <section className="hero" style={{ borderColor: 'var(--line)' }}>
          <div className="ey" style={{ color: 'var(--tx2)' }}>
            {recommendation ? 'NEXT UP' : 'NOTHING QUEUED'}
          </div>
          <h1>{recommendation?.reason ?? 'Your workbench is ready.'}</h1>
          <div className="obj">
            {recommendation
              ? 'The engine has no lab to recommend. Run a blind assessment or an attack chain from the rail.'
              : 'Search the catalogue, pick a vulnerability, and start a session. Nothing is recorded until you actually attempt something.'}
          </div>
          <div className="cta" style={{ marginTop: 13 }}>
            <Link className="btn p" to="/search">
              ▶ FIND A LAB
            </Link>
            <Link className="btn" to="/blind">
              BLIND PRACTICE
            </Link>
          </div>
        </section>
      )}

      <div className="sec">
        <h2>Queue</h2>
        <div className="r" />
        <button type="button" className="act" onClick={onOpenQueue} style={{ background: 'none' }}>
          OPEN FULL QUEUE →
        </button>
      </div>

      {queue.length === 0 ? (
        <div
          style={{
            border: '1px dashed var(--line)',
            borderRadius: 5,
            padding: '22px 16px',
            color: 'var(--tx2)',
            fontSize: 12,
            lineHeight: 1.6,
            background: 'var(--bg1)',
          }}
        >
          <div style={{ color: 'var(--tx1)', marginBottom: 6, fontSize: 12.5 }}>Your queue is empty.</div>
          Queue a lab from <Link to="/search">Search Labs</Link> or start one directly — the queue is a shortlist of
          what you intend to attack next.
        </div>
      ) : (
        queue.map((l, i) => {
          const p = progress.labs[l.id];
          const status = p?.status ?? 'available';
          const score = p?.score ?? null;
          const pct = score ?? 0;
          return (
            <button
              type="button"
              key={l.id}
              className={`row${selectedId === l.id ? ' sel' : ''}`}
              onClick={() => onSelect(l.id)}
              aria-pressed={selectedId === l.id}
            >
              <div className="ix">{String(i + 1).padStart(2, '0')}</div>
              <div>
                <div className="ti">{l.title}</div>
                <div className="sb">
                  <span className={typeChipClass(l.type)}>{typeLabel(l.type)}</span>
                  <span className="chip">{platformName(catalog.platformMeta, l.plat)}</span>
                  <span>{minutesLabel(l.est ?? l.estimatedMinutes)}</span>
                </div>
              </div>
              <div className="mini" aria-hidden="true">
                <i style={{ width: `${Math.min(100, pct)}%` }} />
              </div>
              <div className={statusClass(status)}>{statusLabel(status)}</div>
              <div className="mn">{score === null ? '—' : score}</div>
            </button>
          );
        })
      )}
    </main>
  );
}
