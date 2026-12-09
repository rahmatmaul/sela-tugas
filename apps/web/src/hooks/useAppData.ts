import { useCallback, useEffect, useState } from 'react';
import type { AuthSession, Task, UserSettings } from '@sela/contracts';
import { useAppServices } from '../providers/AppServicesContext';

export function useTasks(): { tasks: Task[]; loading: boolean; refresh: () => Promise<void> } {
  const { sync } = useAppServices();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setTasks(await sync.listTasks());
    setLoading(false);
  }, [sync]);

  useEffect(() => {
    let alive = true;
    void sync.listTasks().then((list) => {
      if (!alive) return;
      setTasks(list);
      setLoading(false);
    });
    const unsubscribe = sync.subscribe((next) => {
      if (alive) setTasks(next);
    });
    return () => {
      alive = false;
      unsubscribe();
    };
  }, [sync]);

  return { tasks, loading, refresh };
}

export function useSettings(): {
  settings: UserSettings | null;
  update: (patch: Partial<UserSettings>) => Promise<UserSettings>;
} {
  const { sync } = useAppServices();
  const [settings, setSettings] = useState<UserSettings | null>(null);

  useEffect(() => {
    let alive = true;
    void sync.getSettings().then((s) => {
      if (alive) setSettings(s);
    });
    return () => {
      alive = false;
    };
  }, [sync]);

  const update = useCallback(
    async (patch: Partial<UserSettings>) => {
      const next = await sync.updateSettings(patch);
      setSettings(next);
      return next;
    },
    [sync]
  );

  return { settings, update };
}

export function useSession(): AuthSession {
  const { auth } = useAppServices();
  const [session, setSession] = useState<AuthSession>({ mode: 'guest', userId: null, email: null });

  useEffect(() => {
    let alive = true;
    void auth.getSession().then((s) => {
      if (alive) setSession(s);
    });
    const off = auth.onAuthChange((s) => {
      if (alive) setSession(s);
    });
    return () => {
      alive = false;
      off();
    };
  }, [auth]);

  return session;
}

export function useMediaQuery(query: string, fallback = false): boolean {
  const get = () =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(query).matches
      : fallback;
  const [matches, setMatches] = useState(get);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const mql = window.matchMedia(query);
    const onChange = () => setMatches(mql.matches);
    onChange();
    mql.addEventListener?.('change', onChange);
    return () => mql.removeEventListener?.('change', onChange);
  }, [query]);

  return matches;
}
