import type { CatalogCounts } from '@shared/engine/index.js';

interface StatusStripProps {
  counts: CatalogCounts | null;
  /** 'synced' | 'local' | 'offline' | 'error' */
  persistence: 'synced' | 'local' | 'offline' | 'error';
  persistenceLabel: string;
  lastSyncLabel?: string;
}

/**
 * The bottom status strip (File A `.strip`).
 *
 * Every count is computed from the real catalogue. The persistence readout
 * reflects the actual storage state — it never claims a save that did not
 * happen.
 */
export function StatusStrip({ counts, persistence, persistenceLabel, lastSyncLabel }: StatusStripProps) {
  const dot = persistence === 'synced' ? 'ok' : persistence === 'error' ? 'err' : persistence === 'offline' ? 'warn' : 'ok';

  return (
    <footer className="strip" role="status">
      <span>
        <b>{counts?.total ?? '—'}</b> practice targets
      </span>
      <span>
        <b>{counts?.labs ?? '—'}</b> individual labs
      </span>
      <span>
        <b>{counts?.withSource ?? '—'}</b> carry an explicit source
      </span>
      <span>
        <b>{counts?.platforms ?? '—'}</b> platforms
      </span>
      <span className={dot}>
        ● {persistenceLabel}
      </span>
      {lastSyncLabel ? <span>{lastSyncLabel}</span> : null}
      <span className="right">no XP &nbsp;·&nbsp; no badges &nbsp;·&nbsp; evidence only</span>
    </footer>
  );
}
