import { useRef, useState } from 'react';
import { useSession } from '../../app/providers';
import { EmptyState, KeyValues, PageShell, Panel } from '../../components/PageShell';
import { api, ApiError } from '../../lib/api';

/** The shape of the dry-run / import report returned by the API. */
interface ImportReport {
  mode: string;
  detectedShape: string;
  detectedVersion: number | null;
  counts: Record<string, number>;
  skipped: { kind: string; id: string; reason: string }[];
  warnings: { kind: string; id: string; reason: string }[];
  backupId?: string;
  reconciliation?: { labs: { expected: number; imported: number; matched: number; skipped: number; failed: number } };
  status?: string;
}

/** The result of the data-integrity validation. */
interface ValidationReport {
  ok: boolean;
  checkedAt: string;
  counts: Record<string, number>;
  errors: { kind: string; id: string; message: string }[];
  warnings: { kind: string; id: string; message: string }[];
}

/**
 * Data management: export, import and validate.
 *
 * The import always runs a dry run first and shows the report. Nothing is
 * written until the user confirms.
 */
export function DataView() {
  const { user } = useSession();
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<{ payload: unknown; report: ImportReport } | null>(null);
  const [result, setResult] = useState<ImportReport | null>(null);
  const [validation, setValidation] = useState<ValidationReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const doExport = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const data = await api.get<Record<string, unknown>>('/me/export');
      const stamp = new Date().toISOString().slice(0, 10);
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `solo-web-vuln-os-${stamp}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage('Backup downloaded. Your data in the database was not changed.');
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : 'Export failed.');
    } finally {
      setBusy(false);
    }
  };

  const pickFile = async (file: File) => {
    setBusy(true);
    setMessage(null);
    setResult(null);
    try {
      const text = await file.text();
      let payload: unknown;
      try {
        payload = JSON.parse(text);
      } catch {
        setMessage('That file is not valid JSON.');
        return;
      }
      const report = await api.post<ImportReport>('/me/import', { payload, mode: 'merge', confirm: false });
      setPending({ payload, report });
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : 'Could not read that file.');
    } finally {
      setBusy(false);
    }
  };

  const confirmImport = async (mode: 'merge' | 'replace') => {
    if (!pending) return;
    setBusy(true);
    setMessage(null);
    try {
      const report = await api.post<ImportReport>('/me/import', {
        payload: pending.payload,
        mode,
        confirm: true,
      });
      setResult(report);
      setPending(null);
      setMessage(
        mode === 'replace'
          ? 'Import complete. Your previous progress was replaced — a backup was taken first.'
          : 'Import complete. Your existing progress was merged.',
      );
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : 'The import failed.');
    } finally {
      setBusy(false);
    }
  };

  const doValidate = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const report = await api.post<ValidationReport>('/me/validate');
      setValidation(report);
      setMessage(report.ok ? 'No integrity problems found.' : `${report.errors.length} problem(s) found.`);
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : 'Validation failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <PageShell
      eyebrow="TOOLS"
      title="Data"
      subtitle="Your progress lives in the database. These tools export it, import an old backup, and check it for integrity."
    >
      {!user ? (
        <EmptyState
          title="Sign in to manage your data."
          detail="Export, import and validation all operate on your own records, so they need an account."
        />
      ) : null}

      {message ? (
        <div
          style={{
            border: '1px solid var(--line)',
            borderRadius: 4,
            padding: '9px 11px',
            fontSize: 11.5,
            color: 'var(--tx1)',
            marginBottom: 12,
            background: 'var(--bg1)',
          }}
        >
          {message}
        </div>
      ) : null}

      <Panel title="Export">
        <div style={{ fontSize: 11.5, color: 'var(--tx1)', lineHeight: 1.65, marginBottom: 12 }}>
          Downloads every record you own — lab progress, notes, attempts, reviews, writeups, bookmarks and
          the practice heatmap — as a JSON file. The export is in the same format the importer accepts, so
          it can be restored.
        </div>
        <button type="button" className="btn p" onClick={() => void doExport()} disabled={!user || busy}>
          ⤓ EXPORT BACKUP
        </button>
      </Panel>

      <Panel title="Import">
        <div style={{ fontSize: 11.5, color: 'var(--tx1)', lineHeight: 1.65, marginBottom: 12 }}>
          Imports a backup from the old application (<code>wvlabos_state_v1</code>) or the older
          <code> cmc_labos_v1</code> format. The file is analysed first and the report is shown before
          anything is written. A backup of your current data is taken before the import runs.
        </div>

        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          style={{ display: 'none' }}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void pickFile(file);
            e.target.value = '';
          }}
        />
        <button type="button" className="btn" onClick={() => fileRef.current?.click()} disabled={!user || busy}>
          ⤒ CHOOSE A BACKUP FILE
        </button>

        {pending ? (
          <div style={{ marginTop: 14, borderTop: '1px solid var(--line2)', paddingTop: 12 }}>
            <div className="pt" style={{ marginBottom: 8 }}>
              Dry run — nothing has been written yet
            </div>
            <KeyValues
              rows={[
                { k: 'FORMAT', v: pending.report.detectedShape },
                { k: 'VERSION', v: String(pending.report.detectedVersion ?? 'unknown') },
                ...Object.entries(pending.report.counts).map(([k, v]) => ({ k: k.toUpperCase(), v: String(v) })),
              ]}
            />

            {pending.report.skipped.length ? (
              <div style={{ marginTop: 10 }}>
                <div className="pt" style={{ marginBottom: 5 }}>
                  Skipped ({pending.report.skipped.length})
                </div>
                {pending.report.skipped.slice(0, 12).map((s, i) => (
                  <div key={i} style={{ fontSize: 10.5, color: 'var(--amb)', lineHeight: 1.7 }}>
                    {s.kind} — {s.id} ({s.reason})
                  </div>
                ))}
                {pending.report.skipped.length > 12 ? (
                  <div style={{ fontSize: 10.5, color: 'var(--tx2)' }}>
                    …and {pending.report.skipped.length - 12} more.
                  </div>
                ) : null}
              </div>
            ) : null}

            <div style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
              <button type="button" className="btn p" onClick={() => void confirmImport('merge')} disabled={busy}>
                ✓ MERGE INTO MY PROGRESS
              </button>
              <button type="button" className="btn danger" onClick={() => void confirmImport('replace')} disabled={busy}>
                REPLACE MY PROGRESS
              </button>
              <button type="button" className="btn" onClick={() => setPending(null)} disabled={busy}>
                CANCEL
              </button>
            </div>
            <div style={{ fontSize: 10.5, color: 'var(--tx2)', marginTop: 8, lineHeight: 1.6 }}>
              <b style={{ color: 'var(--amb)' }}>REPLACE</b> clears your current progress first. A backup is
              taken either way, and the replacement only runs when you confirm it here.
            </div>
          </div>
        ) : null}

        {result ? (
          <div style={{ marginTop: 14, borderTop: '1px solid var(--line2)', paddingTop: 12 }}>
            <div className="pt" style={{ marginBottom: 8 }}>
              Import result
            </div>
            <KeyValues
              rows={[
                { k: 'STATUS', v: result.status ?? result.mode },
                ...(result.backupId ? [{ k: 'BACKUP ID', v: result.backupId }] : []),
                ...(result.reconciliation
                  ? [
                      {
                        k: 'RECONCILED',
                        v: `${result.reconciliation.labs.matched} of ${result.reconciliation.labs.expected} lab records matched`,
                      },
                    ]
                  : []),
              ]}
            />
          </div>
        ) : null}
      </Panel>

      <Panel title="Validate">
        <div style={{ fontSize: 11.5, color: 'var(--tx1)', lineHeight: 1.65, marginBottom: 12 }}>
          Checks your records for orphaned references, impossible scores, unsafe bookmarks and reviews that
          point at a vulnerability that no longer exists.
        </div>
        <button type="button" className="btn" onClick={() => void doValidate()} disabled={!user || busy}>
          ✓ VALIDATE MY DATA
        </button>

        {validation ? (
          <div style={{ marginTop: 14, borderTop: '1px solid var(--line2)', paddingTop: 12 }}>
            <div className="pt" style={{ marginBottom: 8 }}>
              {validation.ok ? 'No problems found' : `${validation.errors.length} problem(s)`}
            </div>
            <KeyValues
              rows={Object.entries(validation.counts).map(([k, v]) => ({ k: k.toUpperCase(), v: String(v) }))}
            />
            {validation.errors.map((e, i) => (
              <div key={i} style={{ fontSize: 10.5, color: 'var(--red)', marginTop: 4 }}>
                {e.kind} — {e.id}: {e.message}
              </div>
            ))}
            {validation.warnings.map((w, i) => (
              <div key={i} style={{ fontSize: 10.5, color: 'var(--amb)', marginTop: 4 }}>
                {w.kind} — {w.id}: {w.message}
              </div>
            ))}
          </div>
        ) : null}
      </Panel>

      <Panel title="Legacy export">
        <div style={{ fontSize: 11.5, color: 'var(--tx1)', lineHeight: 1.65 }}>
          If you still have the old application in this browser, open{' '}
          <a href="/legacy-export.html" target="_blank" rel="noopener noreferrer">
            the legacy export page
          </a>{' '}
          and download your old progress directly. It reads the browser's own storage and never modifies
          it.
        </div>
      </Panel>
    </PageShell>
  );
}
