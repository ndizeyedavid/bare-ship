import { useEffect } from "react";

export function usePolling(tick: () => void, intervalMs: number): void {
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!document.hidden) tick();
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [tick, intervalMs]);
}
