import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Loads data and optionally re-polls it, so tickets Claude creates over MCP
 * appear in the dashboard without a manual refresh.
 */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[], pollMs?: number) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const requestId = useRef(0);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(fn, deps);

  const load = useCallback(
    async (background = false) => {
      const id = ++requestId.current;
      if (!background) setLoading(true);
      try {
        const result = await run();
        if (id === requestId.current) {
          setData(result);
          setError(null);
        }
      } catch (err) {
        if (id === requestId.current) setError(err instanceof Error ? err.message : "Failed to load");
      } finally {
        if (id === requestId.current) setLoading(false);
      }
    },
    [run],
  );

  useEffect(() => {
    void load();
    if (!pollMs) return;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void load(true);
    }, pollMs);
    return () => clearInterval(timer);
  }, [load, pollMs]);

  return { data, error, loading, reload: () => load(true), setData };
}
