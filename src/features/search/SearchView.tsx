import { useMemo, useState } from 'react';
import { useOutletContext, useSearchParams } from 'react-router-dom';
import type { WorkbenchContext } from '../../app/App';
import { PageShell, EmptyState } from '../../components/PageShell';
import { environmentLabel, minutesLabel, platformName, statusClass, statusLabel, typeChipClass, typeLabel } from '../../lib/format';
import { filterLabs, searchHaystack } from '../../lib/filters';

const PAGE = 60;

/** Search and filter the real catalogue. */
export function SearchView() {
  const { catalog, progress, handleStart } = useOutletContext<WorkbenchContext>();
  const [params] = useSearchParams();
  const [q, setQ] = useState(params.get('q') ?? '');
  const [type, setType] = useState('all');
  const [status, setStatus] = useState('all');
  const [env, setEnv] = useState('all');
  const [plat, setPlat] = useState('all');
  const [limit, setLimit] = useState(PAGE);

  const results = useMemo(() => {
    const filtered = filterLabs(catalog, progress, { q, type, status, env, platform: plat, vuln: 'all' });
    return filtered;
  }, [catalog, progress, q, type, status, env, plat]);

  const platforms = useMemo(() => {
    const set = new Map<string, number>();
    for (const l of catalog.labs) set.set(l.plat, (set.get(l.plat) ?? 0) + 1);
    return [...set.entries()].sort((a, b) => b[1] - a[1]);
  }, [catalog]);

  const selectStyle: React.CSSProperties = {
    background: 'var(--bg2)',
    border: '1px solid var(--line)',
    borderRadius: 3,
    color: 'var(--tx0)',
    fontFamily: 'var(--f)',
    fontSize: 11.5,
    padding: '5px 8px',
  };

  return (
    <PageShell
      eyebrow="PRACTICE"
      title="Search Labs"
      subtitle={`Searching ${catalog.labs.length} catalogue records. Filters operate on the real catalogue, not on a sample.`}
    >
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
        <input
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setLimit(PAGE);
          }}
          placeholder="search title, platform, technology, vulnerability…"
          aria-label="Search the catalogue"
          style={{ ...selectStyle, flex: 1, minWidth: 220, padding: '8px 10px' }}
        />
        <select value={type} onChange={(e) => setType(e.target.value)} style={selectStyle} aria-label="Practice type">
          <option value="all">All types</option>
          <option value="guided">Guided</option>
          <option value="intermediate">Intermediate</option>
          <option value="blind">Blind</option>
          <option value="second">Second source</option>
          <option value="pool">Pool / broad</option>
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value)} style={selectStyle} aria-label="Status">
          <option value="all">Any status</option>
          <option value="unsolved">Unsolved</option>
          <option value="solved">Solved</option>
          <option value="inprogress">In progress</option>
          <option value="failed">Failed</option>
        </select>
        <select value={env} onChange={(e) => setEnv(e.target.value)} style={selectStyle} aria-label="Environment">
          <option value="all">Any environment</option>
          <option value="local">Local</option>
          <option value="remote">Remote</option>
        </select>
        <select value={plat} onChange={(e) => setPlat(e.target.value)} style={selectStyle} aria-label="Platform">
          <option value="all">Any platform</option>
          {platforms.map(([id, n]) => (
            <option key={id} value={id}>
              {platformName(catalog.platformMeta, id)} ({n})
            </option>
          ))}
        </select>
      </div>

      <div className="sec">
        <h2>{results.length} result{results.length === 1 ? '' : 's'}</h2>
        <div className="r" />
      </div>

      {results.length === 0 ? (
        <EmptyState title="No records match these filters." detail="Loosen a filter or clear the search box." />
      ) : (
        <>
          {results.slice(0, limit).map((l) => {
            const p = progress.labs[l.id];
            const st = p?.status ?? 'available';
            return (
              <div key={l.id} className="row" style={{ cursor: 'default' }}>
                <div className="ix">{l.resourceType === 'LAB' ? '◆' : '◇'}</div>
                <div>
                  <div className="ti">{l.title}</div>
                  <div className="sb">
                    <span className={typeChipClass(l.type)}>{typeLabel(l.type)}</span>
                    <span className="chip">{platformName(catalog.platformMeta, l.plat)}</span>
                    <span>{minutesLabel(l.est ?? l.estimatedMinutes)}</span>
                    <span>{environmentLabel(l)}</span>
                    <span className="chip">{l.resourceType}</span>
                  </div>
                </div>
                <div className="mini" aria-hidden="true">
                  <i style={{ width: `${p?.score ?? 0}%` }} />
                </div>
                <div className={statusClass(st)}>{statusLabel(st)}</div>
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button type="button" className="btn sm" onClick={() => void handleStart(l.id)}>
                    ▶
                  </button>
                </div>
              </div>
            );
          })}
          {results.length > limit ? (
            <button type="button" className="btn" style={{ marginTop: 10 }} onClick={() => setLimit((v) => v + PAGE)}>
              LOAD {Math.min(PAGE, results.length - limit)} MORE
            </button>
          ) : null}
        </>
      )}
    </PageShell>
  );
}

export { searchHaystack };
