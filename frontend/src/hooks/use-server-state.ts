"use client";

import { useCallback, useEffect, useState, type Dispatch, type SetStateAction } from "react";

export type ServerState<T> = Readonly<{
  data: T | null;
  error: unknown;
  loading: boolean;
  reload: () => void;
  setData: Dispatch<SetStateAction<T | null>>;
}>;

export function useServerState<T>(
  loader: () => Promise<T>,
  options: Readonly<{ enabled?: boolean; initialData?: T | null }> = {},
): ServerState<T> {
  const { enabled = true, initialData = null } = options;
  const [data, setData] = useState<T | null>(initialData);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(enabled);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    void Promise.resolve()
      .then(() => {
        if (active) {
          setLoading(true);
          setError(null);
        }
        return loader();
      })
      .then((result) => { if (active) setData(result); })
      .catch((loadError: unknown) => { if (active) setError(loadError); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [enabled, loader, revision]);

  const reload = useCallback(() => setRevision((value) => value + 1), []);
  return { data, error, loading, reload, setData };
}
