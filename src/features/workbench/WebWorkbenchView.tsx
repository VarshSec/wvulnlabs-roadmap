import { useMemo, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import type { WorkbenchContext } from '../../app/App';
import { EmptyState, PageShell, Panel } from '../../components/PageShell';
import { api } from '../../lib/api';
import { useSession } from '../../app/providers';

/**
 * The web workbench.
 *
 * External resources are opened in a new tab. Nothing is framed unless the
 * resource is on the embed allow-list — the same rule the server enforces.
 */
export function WebWorkbenchView() {
  const { catalog, progress } = useOutletContext<WorkbenchContext>();
  const { user } = useSession();
  const [category, setCategory] = useState('ALL');
  const [bookmarks, setBookmarks] = useState(progress.bookmarks);
  const [message, setMessage] = useState<string | null>(null);

  const categories = useMemo(() => {
    const set = new Set(catalog.workbenchResources.map((r) => r.category));
    return ['ALL', ...[...set].sort()];
  }, [catalog.workbenchResources]);

  const resources = catalog.workbenchResources.filter((r) => category === 'ALL' || r.category === category);

  const addBookmark = async (url: string, title: string) => {
    if (!user) {
      setMessage('Sign in to save bookmarks.');
      return;
    }
    try {
      await api.post('/bookmarks', { url, title, category: 'LEARNING' });
      setBookmarks((b) => [...b.filter((x) => x.url !== url), { url, title, category: 'LEARNING', createdAt: Date.now() }]);
      setMessage('Bookmark saved.');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not save the bookmark.');
    }
  };

  return (
    <PageShell
      eyebrow="TOOLS"
      title="Web Workbench"
      subtitle="Curated, legal reference resources. External links open in a new tab and are never framed unless the source explicitly allows it."
    >
      {message ? <div style={{ marginBottom: 10, fontSize: 11.5, color: 'var(--tx1)' }}>{message}</div> : null}

      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 14 }}>
        {categories.map((c) => (
          <button
            key={c}
            type="button"
            className={`chip${category === c ? ' solved' : ''}`}
            style={{ cursor: 'pointer' }}
            onClick={() => setCategory(c)}
            aria-pressed={category === c}
          >
            {c}
          </button>
        ))}
      </div>

      <Panel title={`Resources (${resources.length})`}>
        {resources.length === 0 ? (
          <EmptyState title="No resources in this category." detail="Pick another category." />
        ) : (
          resources.map((r) => (
            <div
              key={r.id}
              style={{ display: 'grid', gridTemplateColumns: '1fr auto auto', gap: 12, padding: '8px 0', borderBottom: '1px solid var(--line2)', alignItems: 'center' }}
            >
              <div>
                <div style={{ fontSize: 12 }}>{r.title}</div>
                <div style={{ fontSize: 10, color: 'var(--tx2)', marginTop: 3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {r.url}
                </div>
              </div>
              <span className="chip">{r.category}</span>
              <div style={{ display: 'flex', gap: 6 }}>
                <a className="btn sm" href={r.url} target="_blank" rel="noopener noreferrer">
                  ↗ OPEN
                </a>
                <button type="button" className="btn sm" onClick={() => void addBookmark(r.url, r.title)}>
                  ★
                </button>
              </div>
            </div>
          ))
        )}
      </Panel>

      <Panel title={`Your bookmarks (${bookmarks.length})`}>
        {bookmarks.length === 0 ? (
          <EmptyState title="No bookmarks yet." detail="Star a resource above to keep it here." />
        ) : (
          bookmarks.map((b, bi) => (
            <div key={`${b.url}-${bi}`} style={{ display: 'grid', gridTemplateColumns: '1fr auto auto', gap: 12, padding: '7px 0', borderBottom: '1px solid var(--line2)', alignItems: 'center' }}>
              <div style={{ fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{b.title}</div>
              <span className="chip">{b.category}</span>
              <a className="btn sm" href={b.url} target="_blank" rel="noopener noreferrer">
                ↗
              </a>
            </div>
          ))
        )}
      </Panel>
    </PageShell>
  );
}
