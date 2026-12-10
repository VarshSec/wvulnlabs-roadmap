import { useCallback, useMemo, useState } from 'react';
import { Outlet, Route, Routes, useNavigate } from 'react-router-dom';
import type { Catalog, Lab, Progress } from '@shared/types/index.js';
import {
  type EngineContext,
  catalogCounts,
  computeMastery,
  dashboardStats,
  detectWeaknesses,
  getNextPractice,
} from '@shared/engine/index.js';
import { CommandBar } from '../components/CommandBar';
import { CommandPalette } from '../components/CommandPalette';
import { ContextPanel } from '../components/ContextPanel';
import { FacetSidebar } from '../components/FacetSidebar';
import { IconRail } from '../components/IconRail';
import { StatusStrip } from '../components/StatusStrip';
import { WorkbenchView } from '../features/workbench/WorkbenchView';
import { CatalogProvider, ProgressProvider, SessionProvider, useCatalog, useProgress, useSession } from './providers';
import { useLiveSession } from '../features/practice/SessionProvider';
import { DEFAULT_FILTERS, type Filters, facetCounts, filterLabs } from '../lib/filters';
import { SignInView } from '../features/auth/SignInView';
import { QueueView } from '../features/queue/QueueView';
import { SearchView } from '../features/search/SearchView';
import { VulnerabilitiesView } from '../features/vulnerabilities/VulnerabilitiesView';
import { MasteryView } from '../features/mastery/MasteryView';
import { WeaknessesView } from '../features/weaknesses/WeaknessesView';
import { ReviewsView } from '../features/reviews/ReviewsView';
import { HistoryView } from '../features/history/HistoryView';
import { KnowledgeBaseView } from '../features/kb/KnowledgeBaseView';
import { ChainsView } from '../features/chains/ChainsView';
import { PlatformsView } from '../features/platforms/PlatformsView';
import { BlindPracticeView } from '../features/blind/BlindPracticeView';
import { AssessmentView } from '../features/assessment/AssessmentView';
import { BugHunterView } from '../features/assessment/BugHunterView';
import { MethodologyView } from '../features/hunting/MethodologyView';
import { HunterView } from '../features/hunting/HunterView';
import { WebWorkbenchView } from '../features/workbench/WebWorkbenchView';
import { DataView } from '../features/data/DataView';

/** The application shell — File A's four-column layout. */
function Shell() {
  const { catalog, loading: catalogLoading, error: catalogError } = useCatalog();
  const { progress, loading: progressLoading, error: progressError } = useProgress();
  const { user, checked } = useSession();
  const { session, start, pause, stop } = useLiveSession();
  const navigate = useNavigate();

  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // The palette closes itself when it navigates (see CommandPalette.run), so no
  // route-change effect is needed here.
  const closePalette = useCallback(() => {
    setPaletteOpen(false);
    setPaletteQuery('');
  }, []);

  const goTo = useCallback(
    (path: string) => {
      closePalette();
      navigate(path);
    },
    [closePalette, navigate],
  );

  const ctx: EngineContext = useMemo(
    () => ({ catalog: catalog ?? ({ labs: [], vulnerabilities: [] } as unknown as Catalog), progress }),
    [catalog, progress],
  );

  const stats = useMemo(() => (catalog ? dashboardStats(ctx) : null), [catalog, ctx]);
  const counts = useMemo(() => (catalog ? catalogCounts(ctx) : null), [catalog, ctx]);
  const facets = useMemo(() => (catalog ? facetCounts(catalog, progress) : null), [catalog, progress]);

  const recommendation = useMemo(() => (catalog ? getNextPractice(ctx) : null), [catalog, ctx]);
  const weaknesses = useMemo(() => (catalog ? detectWeaknesses(ctx) : []), [catalog, ctx]);

  const queue = useMemo<Lab[]>(() => {
    if (!catalog) return [];
    const filtered = filterLabs(catalog, progress, filters);
    const unsolved = filtered.filter((l) => progress.labs[l.id]?.status !== 'solved');
    const solved = filtered.filter((l) => progress.labs[l.id]?.status === 'solved');
    return [...unsolved.slice(0, 12), ...solved.slice(0, 3)];
  }, [catalog, progress, filters]);

  const heroLab = recommendation?.lab ?? null;
  const mastery = heroLab ? computeMastery(ctx, heroLab.v) : null;
  const masteryTitle = heroLab
    ? (catalog?.vulnerabilities.find((v) => v.key === heroLab.v)?.name ?? heroLab.v)
    : 'no lab selected';

  const handleStart = useCallback(
    async (labId: string) => {
      const lab = catalog?.labs.find((l) => l.id === labId);
      const mode = lab?.type === 'blind' ? 'blind' : lab?.type === 'guided' ? 'guided' : 'intermediate';
      await start(labId, mode);
      goTo(`/lab/${labId}`);
    },
    [catalog, start, goTo],
  );

  const handleGiveUp = useCallback(async () => {
    await stop();
    goTo('/');
  }, [stop, goTo]);

  const onFilterChange = useCallback((next: Partial<Filters>) => {
    setFilters((f) => ({ ...f, ...next }));
  }, []);

  const badges = {
    queue: queue.length || undefined,
    reviews: stats?.dueReviews || undefined,
    weak: weaknesses.length || undefined,
  };

  const persistence: 'synced' | 'local' | 'offline' | 'error' = !checked
    ? 'local'
    : user
      ? progressError
        ? 'error'
        : progressLoading
          ? 'local'
          : 'synced'
      : 'offline';

  const persistenceLabel = !checked
    ? 'checking session…'
    : user
      ? progressError
        ? 'sync error'
        : progressLoading
          ? 'loading progress…'
          : 'progress saved to database'
      : 'signed out — read only';

  return (
    <div className="app">
      <CommandBar
        stats={stats}
        searchValue={paletteQuery}
        onSearch={(v) => {
          setPaletteQuery(v);
          setPaletteOpen(true);
        }}
        onOpenPalette={() => setPaletteOpen(true)}
        searchableCount={catalog?.labs.length ?? 0}
      />

      <div className="body">
        <IconRail badges={badges} />

        {facets && catalog ? (
          <FacetSidebar
            counts={facets}
            filters={filters}
            onChange={onFilterChange}
            platformNames={catalog.platformMeta}
          />
        ) : (
          <aside className="facets" aria-label="Filters">
            <div className="fh">Practice type</div>
            <div style={{ fontSize: 10.5, color: 'var(--tx2)' }}>{catalogLoading ? 'Loading…' : 'No data.'}</div>
          </aside>
        )}

        {catalogError ? (
          <main className="main">
            <div
              style={{
                border: '1px solid #6b2c2c',
                background: 'rgba(224,89,78,.06)',
                borderRadius: 5,
                padding: 18,
                color: 'var(--tx1)',
                fontSize: 12.5,
                lineHeight: 1.7,
              }}
            >
              <b style={{ color: 'var(--red)' }}>Catalogue unavailable.</b>
              <div style={{ marginTop: 6 }}>{catalogError}</div>
              <button type="button" className="btn sm" style={{ marginTop: 12 }} onClick={() => window.location.reload()}>
                RETRY
              </button>
            </div>
          </main>
        ) : !catalog ? (
          <main className="main">
            <div style={{ color: 'var(--tx2)', fontSize: 12 }}>Loading catalogue…</div>
          </main>
        ) : (
          <Outlet context={{ catalog, progress, filters, setFilters, recommendation, queue, selectedId, setSelectedId, handleStart }} />
        )}

        <ContextPanel
          mastery={mastery}
          masteryTitle={masteryTitle}
          weaknesses={weaknesses}
          streakDays={stats?.streakDays ?? 0}
          platformsThisWeek={stats?.platformsThisWeek ?? 0}
          heat={progress.heat}
          onPause={() => void pause()}
          onGiveUp={() => void handleGiveUp()}
          onStartPractice={() => heroLab && void handleStart(heroLab.id)}
          canStart={!!heroLab}
        />
      </div>

      <StatusStrip
        counts={counts}
        persistence={persistence}
        persistenceLabel={persistenceLabel}
        lastSyncLabel={session ? 'session running' : undefined}
      />

      <CommandPalette
        open={paletteOpen}
        query={paletteQuery}
        catalog={catalog}
        onQueryChange={setPaletteQuery}
        onClose={closePalette}
        onOpenLab={(id) => {
          setSelectedId(id);
          goTo(`/lab/${id}`);
        }}
      />
    </div>
  );
}

/** The workbench view (today). */
function TodayRoute() {
  const { catalog, progress, recommendation, queue, selectedId, setSelectedId, handleStart } =
    useOutletContext<WorkbenchContext>();
  const navigate = useNavigate();

  return (
    <WorkbenchView
      catalog={catalog}
      progress={progress}
      recommendation={recommendation}
      queue={queue}
      selectedId={selectedId}
      onSelect={setSelectedId}
      onStart={(id) => void handleStart(id)}
      onOpenQueue={() => navigate('/queue')}
      onOpenBriefing={(id) => {
        const lab = catalog.labs.find((l) => l.id === id);
        navigate(lab ? `/vulnerabilities?key=${encodeURIComponent(lab.v)}` : '/vulnerabilities');
      }}
    />
  );
}

export interface WorkbenchContext {
  catalog: Catalog;
  progress: Progress;
  filters: Filters;
  setFilters: (f: Filters | ((prev: Filters) => Filters)) => void;
  recommendation: ReturnType<typeof getNextPractice> | null;
  queue: Lab[];
  selectedId: string | null;
  setSelectedId: (id: string | null) => void;
  handleStart: (labId: string) => Promise<void>;
}

import { useOutletContext } from 'react-router-dom';

/** The application root. */
export function App() {
  return (
    <CatalogProvider>
      <SessionProvider>
        <ProgressProvider>
          <Routes>
            <Route path="/login" element={<SignInView />} />
            <Route element={<Shell />}>
              <Route index element={<TodayRoute />} />
              <Route path="/queue" element={<QueueView />} />
              <Route path="/search" element={<SearchView />} />
              <Route path="/chains" element={<ChainsView />} />
              <Route path="/vulnerabilities" element={<VulnerabilitiesView />} />
              <Route path="/reviews" element={<ReviewsView />} />
              <Route path="/kb" element={<KnowledgeBaseView />} />
              <Route path="/mastery" element={<MasteryView />} />
              <Route path="/weaknesses" element={<WeaknessesView />} />
              <Route path="/history" element={<HistoryView />} />
              <Route path="/blind" element={<BlindPracticeView />} />
              <Route path="/assessment" element={<AssessmentView />} />
              <Route path="/bughunter" element={<BugHunterView />} />
              <Route path="/methodology" element={<MethodologyView />} />
              <Route path="/hunter" element={<HunterView />} />
              <Route path="/platforms" element={<PlatformsView />} />
              <Route path="/workbench" element={<WebWorkbenchView />} />
              <Route path="/data" element={<DataView />} />
              <Route path="/lab/:labId" element={<LabSessionView />} />
            </Route>
          </Routes>
        </ProgressProvider>
      </SessionProvider>
    </CatalogProvider>
  );
}

/** The practice session view. */
function LabSessionView() {
  const { catalog, progress } = useOutletContext<WorkbenchContext>();
  const { session, elapsed, running, pause, resume, recordHint, setNote } = useLiveSession();
  const { labId } = useParams();
  const navigate = useNavigate();

  const lab = catalog.labs.find((l) => l.id === labId);
  const hints = useMemo(() => {
    if (!lab) return [];
    const own = (lab as Lab & { hints?: string[] }).hints;
    if (own?.length) return own;
    const list = catalog.hints[lab.v];
    return list?.length ? list : [];
  }, [catalog, lab]);

  if (!lab) {
    return (
      <main className="main">
        <div style={{ color: 'var(--tx2)', fontSize: 12 }}>Unknown lab.</div>
      </main>
    );
  }

  const revealed = !lab.blind || progress.labs[lab.id]?.blindRevealed || session?.labId !== lab.id;

  return (
    <main className="main">
      <div className="sec">
        <h2>{lab.title}</h2>
        <div className="r" />
        <button type="button" className="act" style={{ background: 'none' }} onClick={() => navigate('/')}>
          ← BACK
        </button>
      </div>

      <div className="panel" style={{ background: 'var(--bg2)', border: '1px solid var(--line2)', borderRadius: 5, padding: 14, marginBottom: 14 }}>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
          <span className="timer" style={{ fontSize: 30 }}>
            {String(Math.floor(elapsed / 3600)).padStart(2, '0')}:
            {String(Math.floor((elapsed % 3600) / 60)).padStart(2, '0')}:
            {String(Math.floor(elapsed % 60)).padStart(2, '0')}
          </span>
          <button type="button" className="btn sm" onClick={() => void (running ? pause() : resume())}>
            {running ? '❚❚ PAUSE' : '▶ RESUME'}
          </button>
          <a className="btn sm" href={lab.url} target="_blank" rel="noopener noreferrer">
            ↗ OPEN TARGET
          </a>
          {lab.cmd ? (
            <code style={{ fontSize: 10.5, color: 'var(--tx2)', background: 'var(--bg3)', padding: '4px 7px', borderRadius: 3 }}>
              {lab.cmd}
            </code>
          ) : null}
        </div>
      </div>

      <div className="panel" style={{ background: 'var(--bg2)', border: '1px solid var(--line2)', borderRadius: 5, padding: 14, marginBottom: 14 }}>
        <div className="pt">Objective</div>
        <div style={{ fontSize: 12, color: 'var(--tx1)', lineHeight: 1.6 }}>{lab.objective ?? lab.obj ?? ''}</div>
        {!revealed ? (
          <div style={{ marginTop: 10, fontSize: 11.5, color: 'var(--blu)' }}>
            BLIND · NO LABEL — the vulnerability class is hidden until you identify it.
          </div>
        ) : null}
      </div>

      <div className="panel" style={{ background: 'var(--bg2)', border: '1px solid var(--line2)', borderRadius: 5, padding: 14, marginBottom: 14 }}>
        <div className="pt">Hints</div>
        {hints.length === 0 ? (
          <div style={{ fontSize: 11.5, color: 'var(--tx2)' }}>No hints recorded for this lab.</div>
        ) : (
          hints.map((h, i) => (
            <HintRow key={i} index={i} text={h} onUse={() => void recordHint()} />
          ))
        )}
      </div>

      <div className="panel" style={{ background: 'var(--bg2)', border: '1px solid var(--line2)', borderRadius: 5, padding: 14 }}>
        <div className="pt">Attack notes</div>
        {(['hypothesis', 'observations', 'requests', 'payloads', 'endpoints', 'evidence'] as const).map((field) => (
          <label key={field} style={{ display: 'block', marginBottom: 10 }}>
            <span style={{ fontSize: 9.5, letterSpacing: '.14em', color: 'var(--tx2)', textTransform: 'uppercase' }}>
              {field}
            </span>
            <textarea
              value={session?.notes?.[field] ?? ''}
              onChange={(e) => setNote(field, e.target.value)}
              rows={2}
              style={{
                width: '100%',
                marginTop: 4,
                background: 'var(--bg1)',
                border: '1px solid var(--line2)',
                borderRadius: 3,
                color: 'var(--tx0)',
                fontFamily: 'var(--f)',
                fontSize: 11.5,
                padding: '6px 8px',
                resize: 'vertical',
              }}
            />
          </label>
        ))}
      </div>
    </main>
  );
}

import { useParams } from 'react-router-dom';

/** A single hint with a "reveal" control. */
function HintRow({ index, text, onUse }: { index: number; text: string; onUse: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div style={{ marginBottom: 8 }}>
      <button
        type="button"
        className="btn sm"
        onClick={() => {
          if (!open) onUse();
          setOpen((v) => !v);
        }}
        aria-expanded={open}
      >
        {open ? 'HIDE' : `HINT ${index + 1}`}
      </button>
      {open ? <div style={{ fontSize: 11.5, color: 'var(--tx1)', marginTop: 6, lineHeight: 1.6 }}>{text}</div> : null}
    </div>
  );
}


