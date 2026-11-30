"use client";

import { useEffect, useEffectEvent } from "react";

export function useIngestionPolling(
  runId: number | null,
  enabled: boolean,
  poll: (runId: number) => Promise<void>,
  onError: (error: unknown) => void,
  intervalMs = 2500,
) {
  const pollLatest = useEffectEvent(poll);
  const reportError = useEffectEvent(onError);

  useEffect(() => {
    if (runId === null || !enabled) return;
    const timer = window.setInterval(() => {
      void pollLatest(runId).catch(reportError);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [enabled, intervalMs, runId]);
}
