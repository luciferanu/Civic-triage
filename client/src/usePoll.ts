import { useCallback, useEffect, useState } from "react";

/** Fetches immediately and then every few seconds; stale responses are ignored. */
export function usePoll<T>(load: (() => Promise<T>) | null, intervalMs = 4000) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => { setData(null); setError(null); }, [load]);

  useEffect(() => {
    if (!load) return;
    let active = true;
    let timer: number;
    const tick = async () => {
      try {
        const result = await load();
        if (active) { setData(result); setError(null); }
      } catch (err) {
        if (active) setError((err as Error).message);
      }
      if (active) timer = window.setTimeout(tick, intervalMs);
    };
    void tick();
    return () => { active = false; window.clearTimeout(timer); };
  }, [load, intervalMs, version]);

  const refresh = useCallback(() => setVersion((v) => v + 1), []);
  return { data, error, refresh };
}
