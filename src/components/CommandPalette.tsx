import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Catalog } from '@shared/types/index.js';
import { ALL_NAV } from '../app/nav';
import { searchHaystack } from '../lib/filters';

export interface PaletteResult {
  id: string;
  kind: 'lab' | 'vulnerability' | 'action';
  title: string;
  subtitle: string;
  href: string;
}

interface CommandPaletteProps {
  open: boolean;
  query: string;
  catalog: Catalog | null;
  onQueryChange: (value: string) => void;
  onClose: () => void;
  onOpenLab: (labId: string) => void;
}

/**
 * The keyboard command palette (File A command-bar palette).
 *
 * `↑`/`↓` move the selection, `ENTER` executes, `ESC` closes, `TAB` accepts the
 * highlighted completion. It searches the real catalogue plus the navigation
 * actions — no placeholder commands.
 */
export function CommandPalette({ open, query, catalog, onQueryChange, onClose, onOpenLab }: CommandPaletteProps) {
  const [index, setIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  const results = useMemo<PaletteResult[]>(() => {
    const q = query.trim().toLowerCase();
    const out: PaletteResult[] = [];

    for (const nav of ALL_NAV) {
      if (q && !(`${nav.label} ${nav.keywords ?? ''}`.toLowerCase().includes(q))) continue;
      out.push({
        id: `nav:${nav.id}`,
        kind: 'action',
        title: nav.label,
        subtitle: 'Go to view',
        href: nav.path,
      });
    }

    if (catalog) {
      for (const v of catalog.vulnerabilities) {
        if (q && !`${v.name} ${v.tag} ${v.summary}`.toLowerCase().includes(q)) continue;
        out.push({
          id: `vuln:${v.key}`,
          kind: 'vulnerability',
          title: v.name,
          subtitle: `Vulnerability · ${v.tag}`,
          href: `/vulnerabilities?key=${encodeURIComponent(v.key)}`,
        });
      }

      if (q) {
        for (const l of catalog.labs) {
          if (!searchHaystack(catalog, l).includes(q)) continue;
          out.push({
            id: `lab:${l.id}`,
            kind: 'lab',
            title: l.title,
            subtitle: `${catalog.platformMeta[l.plat]?.name ?? l.plat} · ${l.type} · ${l.resourceType}`,
            href: `/search?lab=${encodeURIComponent(l.id)}`,
          });
          if (out.length > 200) break;
        }
      }
    }

    return out.slice(0, 200);
  }, [query, catalog]);

  useEffect(() => {
    if (!open) return;
    const id = window.setTimeout(() => inputRef.current?.focus(), 0);
    return () => window.clearTimeout(id);
  }, [open]);

  if (!open) return null;

  // Clamp during render instead of storing a corrected value in an effect.
  const activeIndex = Math.min(index, Math.max(0, results.length - 1));

  const run = (r: PaletteResult | undefined) => {
    if (!r) return;
    if (r.kind === 'lab') onOpenLab(r.id.slice('lab:'.length));
    else navigate(r.href);
    onClose();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setIndex((i) => (i + 1) % Math.max(1, results.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setIndex((i) => (i - 1 + results.length) % Math.max(1, results.length));
    } else if (e.key === 'Tab') {
      e.preventDefault();
      const r = results[activeIndex];
      if (r) onQueryChange(r.title);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      run(results[activeIndex]);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 100,
        background: 'rgba(4,7,6,.72)',
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'center',
        paddingTop: '12vh',
      }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        style={{
          width: 'min(760px, 92vw)',
          background: 'var(--bg1)',
          border: '1px solid var(--line)',
          borderRadius: '6px',
          overflow: 'hidden',
          boxShadow: '0 24px 70px rgba(0,0,0,.65)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '0 12px', height: 42, borderBottom: '1px solid var(--line2)' }}>
          <span style={{ color: 'var(--sig)' }} aria-hidden="true">
            ▶
          </span>
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="search commands, labs, vulnerabilities…"
            aria-label="Search commands, labs and vulnerabilities"
            spellCheck={false}
            autoComplete="off"
            style={{
              flex: 1,
              background: 'none',
              border: 'none',
              outline: 'none',
              color: 'var(--tx0)',
              fontFamily: 'var(--f)',
              fontSize: 13,
              height: '100%',
            }}
          />
          <span style={{ fontSize: 10, color: 'var(--tx2)' }}>{results.length} results</span>
        </div>

        <div role="listbox" style={{ maxHeight: '52vh', overflowY: 'auto' }}>
          {results.length === 0 ? (
            <div style={{ padding: '18px 14px', color: 'var(--tx2)', fontSize: 12 }}>
              Nothing matches “{query}”.
            </div>
          ) : (
            results.map((r, i) => (
              <button
                key={r.id}
                role="option"
                aria-selected={i === activeIndex}
                type="button"
                onMouseEnter={() => setIndex(i)}
                onClick={() => run(r)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  width: '100%',
                  textAlign: 'left',
                  padding: '8px 12px',
                  background: i === activeIndex ? 'var(--sigw)' : 'transparent',
                  color: i === activeIndex ? 'var(--sig)' : 'var(--tx1)',
                  fontSize: 12,
                  borderLeft: i === activeIndex ? '2px solid var(--sig)' : '2px solid transparent',
                }}
              >
                <span
                  style={{
                    fontSize: 9,
                    letterSpacing: '.12em',
                    textTransform: 'uppercase',
                    color: 'var(--tx2)',
                    width: 62,
                    flexShrink: 0,
                  }}
                >
                  {r.kind}
                </span>
                <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {r.title}
                </span>
                <span style={{ fontSize: 10, color: 'var(--tx2)', flexShrink: 0 }}>{r.subtitle}</span>
              </button>
            ))
          )}
        </div>

        <div
          style={{
            display: 'flex',
            gap: 16,
            padding: '7px 12px',
            borderTop: '1px solid var(--line2)',
            fontSize: 10,
            color: 'var(--tx2)',
          }}
        >
          <span>↑↓ navigate</span>
          <span>TAB autocomplete</span>
          <span>ENTER execute</span>
          <span>ESC close</span>
        </div>
      </div>
    </div>
  );
}

