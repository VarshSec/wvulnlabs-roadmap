import { useMemo, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import type { WorkbenchContext } from '../../app/App';
import { EmptyState, PageShell, Panel } from '../../components/PageShell';
import { api } from '../../lib/api';
import { useSession } from '../../app/providers';

const WU_FIELDS = ['what', 'how', 'payload', 'impact', 'fix', 'notes'] as const;

/** The personal knowledge base (writeups). */
export function KnowledgeBaseView() {
  const { catalog, progress } = useOutletContext<WorkbenchContext>();
  const { user } = useSession();
  const [q, setQ] = useState('');
  const [draft, setDraft] = useState<{ title: string; vk: string; body: Record<string, string> } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const writeups = useMemo(() => {
    const list = progress.writeups;
    const needle = q.trim().toLowerCase();
    if (!needle) return list;
    return list.filter((w) => `${w.title} ${w.tags.join(' ')} ${JSON.stringify(w.body)}`.toLowerCase().includes(needle));
  }, [progress.writeups, q]);

  const save = async () => {
    if (!draft) return;
    setBusy(true);
    setMessage(null);
    try {
      await api.post('/writeups', {
        title: draft.title,
        vulnerabilityKey: draft.vk || null,
        body: draft.body,
      });
      setDraft(null);
      setMessage('Writeup saved.');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not save the writeup.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <PageShell
      eyebrow="KNOWLEDGE"
      title="Knowledge Base"
      subtitle="Your own writeups. They feed the explanation half of mastery — a writeup plus a passed knowledge check lifts the explanation bar."
      actions={
        <button
          type="button"
          className="btn p"
          disabled={!user}
          onClick={() => setDraft({ title: '', vk: '', body: Object.fromEntries(WU_FIELDS.map((f) => [f, ''])) })}
        >
          ✎ NEW WRITEUP
        </button>
      }
    >
      {!user ? (
        <div style={{ marginBottom: 12, fontSize: 11.5, color: 'var(--amb)' }}>
          Sign in to create writeups — they are stored in your account.
        </div>
      ) : null}
      {message ? <div style={{ marginBottom: 10, fontSize: 11.5, color: 'var(--tx1)' }}>{message}</div> : null}

      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="search your writeups…"
        aria-label="Search writeups"
        style={{
          width: '100%',
          background: 'var(--bg2)',
          border: '1px solid var(--line)',
          borderRadius: 3,
          color: 'var(--tx0)',
          fontFamily: 'var(--f)',
          fontSize: 12,
          padding: '8px 10px',
          marginBottom: 14,
        }}
      />

      {draft ? (
        <Panel title="New writeup">
          <input
            value={draft.title}
            onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            placeholder="title"
            aria-label="Writeup title"
            style={inputStyle}
          />
          <select
            value={draft.vk}
            onChange={(e) => setDraft({ ...draft, vk: e.target.value })}
            aria-label="Vulnerability"
            style={{ ...inputStyle, marginBottom: 10 }}
          >
            <option value="">No vulnerability linked</option>
            {catalog.vulnerabilities.map((v) => (
              <option key={v.key} value={v.key}>
                {v.name}
              </option>
            ))}
          </select>
          {WU_FIELDS.map((f) => (
            <label key={f} style={{ display: 'block', marginBottom: 9 }}>
              <span style={{ fontSize: 9.5, letterSpacing: '.14em', color: 'var(--tx2)', textTransform: 'uppercase' }}>
                {f}
              </span>
              <textarea
                value={draft.body[f] ?? ''}
                onChange={(e) => setDraft({ ...draft, body: { ...draft.body, [f]: e.target.value } })}
                rows={2}
                style={textareaStyle}
              />
            </label>
          ))}
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn p" onClick={() => void save()} disabled={busy || !draft.title.trim()}>
              {busy ? 'SAVING…' : 'SAVE'}
            </button>
            <button type="button" className="btn" onClick={() => setDraft(null)}>
              CANCEL
            </button>
          </div>
        </Panel>
      ) : null}

      {writeups.length === 0 ? (
        <EmptyState
          title="No writeups yet."
          detail="A writeup is your own record of how you broke a bug: what it was, how you found it, what payload worked, what the impact was and how you would fix it."
        />
      ) : (
        writeups.map((w) => (
          <Panel key={w.id} title={w.title}>
            {w.vk ? (
              <div style={{ fontSize: 10, color: 'var(--tx2)', marginBottom: 8 }}>
                {catalog.vulnerabilities.find((v) => v.key === w.vk)?.name ?? w.vk}
              </div>
            ) : null}
            <div style={{ display: 'grid', gap: 7 }}>
              {WU_FIELDS.filter((f) => (w.body?.[f] ?? '').trim()).map((f) => (
                <div key={f}>
                  <div style={{ fontSize: 9, letterSpacing: '.14em', color: 'var(--tx2)', textTransform: 'uppercase' }}>
                    {f}
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--tx1)', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>
                    {w.body[f]}
                  </div>
                </div>
              ))}
            </div>
          </Panel>
        ))
      )}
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
  marginBottom: 10,
};

const textareaStyle: React.CSSProperties = {
  ...inputStyle,
  marginTop: 4,
  resize: 'vertical',
  lineHeight: 1.55,
};
