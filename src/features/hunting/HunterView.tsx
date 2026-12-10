import { useMemo } from 'react';
import { useOutletContext } from 'react-router-dom';
import type { WorkbenchContext } from '../../app/App';
import { EmptyState, PageShell, Panel } from '../../components/PageShell';

/** The hunter skills profile, derived from real evidence. */
export function HunterView() {
  const { catalog, progress } = useOutletContext<WorkbenchContext>();

  const profile = useMemo(() => {
    const solved = catalog.labs.filter((l) => (l.resourceType || 'LAB') === 'LAB' && progress.labs[l.id]?.status === 'solved');
    const blindSolved = solved.filter((l) => l.type === 'blind').length;
    const noHint = solved.filter((l) => !progress.labs[l.id]?.hints).length;
    const withImpact = progress.attempts.filter((a) => a.reflect?.impact).length;
    const withRootCause = progress.attempts.filter((a) => a.reflect?.rootcause).length;
    const checks = Object.values(progress.vulnerabilities).flatMap((v) => v.checks);
    const chains = catalog.chains.filter((c) => progress.labs[`chain:${c.id}`]?.status === 'solved');
    const hunts = catalog.hunts.filter((h) => progress.labs[h.id]?.status === 'solved');

    const stageCoverage = catalog.huntStages.map((s) => ({
      id: s.id,
      name: s.name,
      hunted: catalog.hunts.filter((h) => h.stage === s.id && progress.labs[h.id]?.status === 'solved').length,
      total: catalog.hunts.filter((h) => h.stage === s.id).length,
    }));

    return { solved, blindSolved, noHint, withImpact, withRootCause, checks, chains, hunts, stageCoverage };
  }, [catalog, progress]);

  return (
    <PageShell
      eyebrow="HUNTING"
      title="Hunter Skills"
      subtitle="A profile derived from your own evidence — the same records the mastery engine reads. Nothing here is self-awarded."
    >
      {profile.solved.length === 0 ? (
        <EmptyState
          title="No hunting evidence yet."
          detail="Solve labs, hunt an unlabelled target, or complete a chain. This profile then reflects what you have actually done."
        />
      ) : (
        <>
          <Panel title="Evidence">
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 12 }}>
              <Stat label="Labs solved" value={profile.solved.length} />
              <Stat label="Blind solves" value={profile.blindSolved} accent="var(--blu)" />
              <Stat label="No-hint solves" value={profile.noHint} />
              <Stat label="Impact written up" value={profile.withImpact} accent="var(--amb)" />
              <Stat label="Root cause recorded" value={profile.withRootCause} accent="var(--amb)" />
              <Stat label="Checks passed" value={profile.checks.filter((c) => c.passed).length} />
              <Stat label="Chains solved" value={profile.chains.length} />
              <Stat label="Hunts completed" value={profile.hunts.length} />
            </div>
          </Panel>

          <Panel title="Stage coverage">
            {profile.stageCoverage.map((s) => (
              <div key={s.id} style={{ marginBottom: 9 }}>
                <div style={{ display: 'flex', gap: 10, fontSize: 11.5, marginBottom: 4 }}>
                  <span style={{ flex: 1 }}>{s.name}</span>
                  <span style={{ color: 'var(--tx2)' }}>
                    {s.hunted}/{s.total}
                  </span>
                </div>
                <div className="mini">
                  <i style={{ width: `${s.total ? (s.hunted / s.total) * 100 : 0}%` }} />
                </div>
              </div>
            ))}
          </Panel>
        </>
      )}
    </PageShell>
  );
}

function Stat({ label, value, accent }: { label: string; value: number; accent?: string }) {
  return (
    <div>
      <div style={{ fontSize: 22, fontWeight: 800, color: accent ?? 'var(--sig)', lineHeight: 1 }}>{value}</div>
      <div style={{ fontSize: 9, letterSpacing: '.1em', color: 'var(--tx2)', marginTop: 4 }}>{label.toUpperCase()}</div>
    </div>
  );
}
