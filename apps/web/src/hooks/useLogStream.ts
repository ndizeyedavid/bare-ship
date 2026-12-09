import { useEffect, useState } from "react";
import { apiUrl } from "../lib/api/client.ts";

const MAX_LINES = 1000;

export interface LogStream {
  lines: string[];
  connected: boolean;
}

export function useLogStream(slug: string): LogStream {
  const [lines, setLines] = useState<string[]>([]);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const source = new EventSource(apiUrl(`/apps/${encodeURIComponent(slug)}/logs`));
    source.onopen = () => {
      setLines([]);
      setConnected(true);
    };
    source.onmessage = (event: MessageEvent<string>) => {
      setLines((current) => [...current, event.data].slice(-MAX_LINES));
    };
    source.onerror = () => setConnected(false);
    return () => source.close();
  }, [slug]);

  return { lines, connected };
}
