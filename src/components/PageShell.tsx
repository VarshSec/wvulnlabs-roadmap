import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

interface PageShellProps {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
}

/** A consistent page frame for the non-workbench views. */
export function PageShell({ eyebrow, title, subtitle, actions, children }: PageShellProps) {
  return (
    <main className="main">
      {eyebrow ? (
        <div className="ey" style={{ fontSize: 9.5, letterSpacing: '.18em', color: 'var(--sig)', marginBottom: 8 }}>
          {eyebrow}
        </div>
      ) : null}
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, marginBottom: 14, flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: 240 }}>
          <h1 style={{ fontSize: 19, fontWeight: 800, letterSpacing: '-.01em', marginBottom: 4 }}>{title}</h1>
          {subtitle ? (
            <div style={{ fontSize: 12, color: 'var(--tx1)', lineHeight: 1.55, maxWidth: 720 }}>{subtitle}</div>
          ) : null}
        </div>
        {actions ? <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{actions}</div> : null}
      </div>
      {children}
    </main>
  );
}

/** A bordered panel used across the views. */
export function Panel({
  title,
  children,
  style,
}: {
  title?: string;
  children: ReactNode;
  style?: React.CSSProperties;
}) {
  return (
    <section
      style={{
        border: '1px solid var(--line2)',
        borderRadius: 5,
        background: 'var(--bg1)',
        padding: 13,
        marginBottom: 11,
        ...style,
      }}
    >
      {title ? (
        <div
          className="pt"
          style={{ fontSize: 9.5, letterSpacing: '.16em', color: 'var(--tx2)', textTransform: 'uppercase', marginBottom: 9 }}
        >
          {title}
        </div>
      ) : null}
      {children}
    </section>
  );
}

/** The explicit empty state used when a user has no data yet. */
export function EmptyState({ title, detail, action }: { title: string; detail: string; action?: ReactNode }) {
  return (
    <div
      style={{
        border: '1px dashed var(--line)',
        borderRadius: 5,
        padding: '24px 18px',
        color: 'var(--tx2)',
        fontSize: 12,
        lineHeight: 1.7,
        background: 'var(--bg1)',
      }}
    >
      <div style={{ color: 'var(--tx1)', marginBottom: 6, fontSize: 12.5 }}>{title}</div>
      <div>{detail}</div>
      {action ? <div style={{ marginTop: 12 }}>{action}</div> : null}
    </div>
  );
}

/** A simple key/value table. */
export function KeyValues({ rows }: { rows: { k: string; v: ReactNode }[] }) {
  return (
    <div style={{ display: 'grid', gap: 5 }}>
      {rows.map((r) => (
        <div key={r.k} style={{ display: 'flex', gap: 10, fontSize: 11.5, alignItems: 'baseline' }}>
          <span style={{ color: 'var(--tx2)', width: 118, flexShrink: 0, fontSize: 10, letterSpacing: '.08em' }}>
            {r.k}
          </span>
          <span style={{ color: 'var(--tx1)', minWidth: 0 }}>{r.v}</span>
        </div>
      ))}
    </div>
  );
}

/** A link styled as the secondary accent. */
export function QuietLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} style={{ fontSize: 11, color: 'var(--sig)' }}>
      {children}
    </Link>
  );
}
