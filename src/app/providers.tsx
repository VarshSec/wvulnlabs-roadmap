import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { Catalog } from '@shared/types/index.js';
import { emptyProgress } from '@shared/engine/index.js';
import { api } from '../lib/api';

interface CatalogState {
  catalog: Catalog | null;
  loading: boolean;
  error: string | null;
}

const CatalogContext = createContext<CatalogState>({ catalog: null, loading: true, error: null });

/**
 * Loads the shared catalogue.
 *
 * In production the catalogue comes from the API (`/api/v1/catalog`). The static
 * `public/catalog.json` is a development fallback that is generated from the
 * Phase 0 audit of the original application, so the UI can be developed and
 * visually verified before the API exists.
 */
export function CatalogProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<CatalogState>({ catalog: null, loading: true, error: null });

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    const load = async () => {
      // 1. Try the API. Any failure (not deployed yet, network error, 5xx)
      //    falls through to the static catalogue so the UI always works.
      let fromApi: Catalog | null = null;
      try {
        fromApi = await api.get<Catalog>('/catalog', controller.signal);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
      }
      if (cancelled) return;
      if (fromApi) {
        setState({ catalog: fromApi, loading: false, error: null });
        return;
      }

      // 2. Development fallback: the catalogue generated from the Phase 0 audit.
      try {
        const res = await fetch('/catalog.json', { signal: controller.signal });
        if (!res.ok) throw new Error(`catalogue unavailable (${res.status})`);
        const json = (await res.json()) as Catalog;
        if (cancelled) return;
        setState({ catalog: json, loading: false, error: null });
      } catch (err) {
        if (cancelled) return;
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setState({
          catalog: null,
          loading: false,
          error: err instanceof Error ? err.message : 'Could not load the catalogue.',
        });
      }
    };

    void load();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, []);

  const value = useMemo(() => state, [state]);
  return <CatalogContext.Provider value={value}>{children}</CatalogContext.Provider>;
}

/** The shared catalogue and its loading state. */
export function useCatalog(): CatalogState {
  return useContext(CatalogContext);
}

/** The signed-in user, or null. */
export interface SessionUser {
  id: string;
  email: string;
  createdAt: string;
}

/** The authenticated session, or null when signed out. */
export interface SessionState {
  user: SessionUser | null;
  checked: boolean;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
}

const SessionContext = createContext<SessionState>({
  user: null,
  checked: false,
  refresh: async () => {},
  signOut: async () => {},
});

/** Tracks the authenticated session. */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [checked, setChecked] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const res = await api.get<{ user: SessionUser | null }>('/auth/session');
      setUser(res?.user ?? null);
    } catch {
      setUser(null);
    } finally {
      setChecked(true);
    }
  }, []);

  const signOut = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      /* the local session is cleared regardless */
    }
    setUser(null);
  }, []);

  useEffect(() => {
    // Fetching the session from the server is an external-system sync; the
    // state updates happen after the await, not synchronously in the effect.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
  }, [refresh]);

  const value = useMemo(() => ({ user, checked, refresh, signOut }), [user, checked, refresh, signOut]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

/** The current session state. */
export function useSession(): SessionState {
  return useContext(SessionContext);
}

/** The signed-in user's progress. */
export interface ProgressState {
  progress: ReturnType<typeof emptyProgress>;
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
}

const ProgressContext = createContext<ProgressState>({
  progress: emptyProgress(),
  loading: false,
  error: null,
  reload: async () => {},
});

/**
 * Loads the signed-in user's progress.
 *
 * Signed-out visitors get an empty progress object, which is what drives the
 * explicit first-run empty state — never a fabricated placeholder.
 */
export function ProgressProvider({ children }: { children: ReactNode }) {
  const { user, checked } = useSession();
  const [progress, setProgress] = useState(() => emptyProgress());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!user) {
      setProgress(emptyProgress());
      setError(null);
      return;
    }
    setLoading(true);
    try {
      const res = await api.get<{ progress: ReturnType<typeof emptyProgress> }>('/me/progress');
      setProgress(res.progress);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load your progress.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!checked) return;
    // Loading progress is an external-system sync; the state updates happen
    // after the await, not synchronously in the effect.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void reload();
  }, [checked, reload]);

  const value = useMemo(() => ({ progress, loading, error, reload }), [progress, loading, error, reload]);
  return <ProgressContext.Provider value={value}>{children}</ProgressContext.Provider>;
}

/** The signed-in user's progress. */
export function useProgress(): ProgressState {
  return useContext(ProgressContext);
}
