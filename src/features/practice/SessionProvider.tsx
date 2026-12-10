import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { LabNotes, PracticeMode, Reflection } from '@shared/types/index.js';
import { api } from '../../lib/api';
import { useSession } from '../../app/providers';

/** A live practice session held by the client. */
export interface LiveSession {
  id: string;
  labId: string;
  practiceMode: PracticeMode;
  status: 'active' | 'paused' | 'completed';
  startedAt: number;
  accumulatedSeconds: number;
  runningSince: number | null;
  hintsUsed: number;
  notes: Partial<LabNotes>;
}

interface SessionState {
  session: LiveSession | null;
  /** Seconds elapsed in the live session (only meaningful while running). */
  elapsed: number;
  running: boolean;
  start: (labId: string, practiceMode: PracticeMode) => Promise<LiveSession | null>;
  pause: () => Promise<void>;
  resume: () => Promise<void>;
  stop: () => Promise<void>;
  complete: (reflection?: Reflection) => Promise<{ score: number } | null>;
  recordHint: () => Promise<void>;
  setNote: (field: keyof LabNotes, value: string) => void;
  error: string | null;
}

const SessionContext = createContext<SessionState>({
  session: null,
  elapsed: 0,
  running: false,
  start: async () => null,
  pause: async () => {},
  resume: async () => {},
  stop: async () => {},
  complete: async () => null,
  recordHint: async () => {},
  setNote: () => {},
  error: null,
});

const LOCAL_KEY = 'wvlabos_live_session_v1';

function readLocal(): LiveSession | null {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LiveSession;
    // A session that was running when the tab closed is resumed as PAUSED:
    // time spent with the browser closed is never invented.
    if (parsed.runningSince !== null) parsed.status = 'paused';
    return parsed;
  } catch {
    return null;
  }
}

function writeLocal(s: LiveSession | null): void {
  try {
    if (s) localStorage.setItem(LOCAL_KEY, JSON.stringify(s));
    else localStorage.removeItem(LOCAL_KEY);
  } catch {
    /* storage may be unavailable; the server remains the source of truth */
  }
}

/**
 * The live practice session.
 *
 * The timer is client-authoritative for display but the server stores the
 * absolute accumulated seconds, so a duplicated pause/resume cannot inflate
 * the recorded time.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const { user } = useSession();
  const [session, setSession] = useState<LiveSession | null>(() => readLocal());
  const [now, setNow] = useState(() => Date.now());
  const [error, setError] = useState<string | null>(null);
  const sessionRef = useRef(session);
  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  const running = session?.status === 'active' && session.runningSince !== null;

  // Tick once a second while the session is running.
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [running]);

  // Persist to local storage whenever the session changes.
  useEffect(() => {
    writeLocal(session);
  }, [session]);

  const elapsed = useMemo(() => {
    if (!session) return 0;
    const base = session.accumulatedSeconds;
    if (session.runningSince === null) return base;
    return base + (now - session.runningSince) / 1000;
  }, [session, now]);

  const start = useCallback(
    async (labId: string, practiceMode: PracticeMode): Promise<LiveSession | null> => {
      setError(null);
      const startedAt = Date.now();
      const next: LiveSession = {
        id: `local-${startedAt}`,
        labId,
        practiceMode,
        status: 'active',
        startedAt,
        accumulatedSeconds: 0,
        runningSince: startedAt,
        hintsUsed: 0,
        notes: {},
      };

      if (user) {
        try {
          const res = await api.post<{ session: LiveSession }>('/sessions', {
            labId,
            practiceMode,
            startTimer: true,
          });
          setSession(res.session);
          return res.session;
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Could not start the session on the server.');
          setSession(next);
          return next;
        }
      }

      setSession(next);
      return next;
    },
    [user],
  );

  const pause = useCallback(async () => {
    const s = sessionRef.current;
    if (!s || s.runningSince === null) return;
    const accumulated = s.accumulatedSeconds + (Date.now() - s.runningSince) / 1000;
    const next: LiveSession = { ...s, status: 'paused', accumulatedSeconds: Math.round(accumulated), runningSince: null };
    setSession(next);
    if (user) {
      try {
        await api.patch(`/sessions/${encodeURIComponent(s.id)}`, {
          status: 'paused',
          accumulatedSeconds: next.accumulatedSeconds,
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not pause the session on the server.');
      }
    }
  }, [user]);

  const resume = useCallback(async () => {
    const s = sessionRef.current;
    if (!s || s.status === 'completed') return;
    const next: LiveSession = { ...s, status: 'active', runningSince: Date.now() };
    setSession(next);
    if (user) {
      try {
        await api.patch(`/sessions/${encodeURIComponent(s.id)}`, { status: 'active' });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not resume the session on the server.');
      }
    }
  }, [user]);

  const stop = useCallback(async () => {
    const s = sessionRef.current;
    if (!s) return;
    const total = s.accumulatedSeconds + (s.runningSince === null ? 0 : (Date.now() - s.runningSince) / 1000);
    setSession(null);
    if (user) {
      try {
        await api.patch(`/sessions/${encodeURIComponent(s.id)}`, {
          status: 'abandoned',
          accumulatedSeconds: Math.round(total),
        });
      } catch {
        /* the local session is cleared regardless */
      }
    }
  }, [user]);

  const recordHint = useCallback(async () => {
    const s = sessionRef.current;
    if (!s) return;
    const next: LiveSession = { ...s, hintsUsed: s.hintsUsed + 1 };
    setSession(next);
    if (user) {
      try {
        await api.post('/hints', { sessionId: s.id, labId: s.labId, index: next.hintsUsed - 1 });
      } catch {
        /* hint accounting is best-effort offline */
      }
    }
  }, [user]);

  /**
   * Complete the session.
   *
   * The score is computed **server-side** from the evidence; the client never
   * sends one. The session is cleared locally only after the server confirms.
   */
  const complete = useCallback(
    async (reflection?: Reflection): Promise<{ score: number } | null> => {
      const s = sessionRef.current;
      if (!s) return null;

      if (user) {
        try {
          const res = await api.post<{ score: { total: number } }>(
            `/sessions/${encodeURIComponent(s.id)}/complete`,
            {
              reflection: reflection ?? null,
              notes: s.notes,
              clientAttemptId: `session:${s.id}`,
            },
          );
          setSession(null);
          return { score: res.score.total };
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Could not complete the session.');
          return null;
        }
      }

      // Signed out: the session is discarded locally. Nothing is recorded.
      setSession(null);
      return null;
    },
    [user],
  );

  const setNote = useCallback((field: keyof LabNotes, value: string) => {
    const s = sessionRef.current;
    if (!s) return;
    setSession({ ...s, notes: { ...s.notes, [field]: value } });
  }, []);

  const value = useMemo(
    () => ({ session, elapsed, running, start, pause, resume, stop, complete, recordHint, setNote, error }),
    [session, elapsed, running, start, pause, resume, stop, complete, recordHint, setNote, error],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

/** The live practice session. */
export function useLiveSession(): SessionState {
  return useContext(SessionContext);
}

