import { useEffect, useRef } from 'react';
import type { DashboardStats } from '@shared/types/index.js';

interface CommandBarProps {
  stats: DashboardStats | null;
  searchValue: string;
  onSearch: (value: string) => void;
  onOpenPalette: () => void;
  /** Number of records the palette will search. */
  searchableCount: number;
}

/**
 * The compact top command bar (File A `.cmd`).
 *
 * The KPI tiles are computed from the user's real records. When there is no
 * data yet they show `0` / `—` rather than a fabricated number.
 */
export function CommandBar({ stats, searchValue, onSearch, onOpenPalette, searchableCount }: CommandBarProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const solved = stats?.solved ?? 0;
  const blind = stats?.blindSolved ?? 0;
  const noHint = stats?.noHintSolved ?? 0;
  const avg = stats && stats.solved > 0 ? `${stats.avgScore}%` : '—';
  const mastered = stats ? `${stats.mastered}/${stats.totalMasterable}` : '0/0';

  return (
    <header className="cmd">
      <div className="logo">
        <div className="dot" aria-hidden="true" />
        WORKBENCH <span>SOLO WEB VULN OS</span>
      </div>

      <div className="pal">
        <span className="k" aria-hidden="true">
          ▶
        </span>
        <input
          ref={inputRef}
          value={searchValue}
          onChange={(e) => onSearch(e.target.value)}
          onFocus={onOpenPalette}
          placeholder={`jump to a lab  ·  search ${searchableCount} targets  ·  run a command`}
          aria-label="Search labs, vulnerabilities and commands"
          spellCheck={false}
          autoComplete="off"
        />
        <button type="button" className="kbd" onClick={onOpenPalette} aria-label="Open command palette">
          CTRL K
        </button>
      </div>

      <div className="kstats">
        <div className="kst" title="Labs you have solved">
          <b>{solved}</b>
          <i>SOLVED</i>
        </div>
        <div className="kst blue" title="Blind labs you have solved">
          <b>{blind}</b>
          <i>BLIND</i>
        </div>
        <div className="kst" title="Labs solved without using a hint">
          <b>{noHint}</b>
          <i>NO-HINT</i>
        </div>
        <div className="kst amber" title="Average score across solved labs">
          <b>{avg}</b>
          <i>AVG</i>
        </div>
        <div className="kst" title="Vulnerabilities mastered">
          <b>{mastered}</b>
          <i>MASTERED</i>
        </div>
      </div>
    </header>
  );
}
