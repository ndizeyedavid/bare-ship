import type { ReactNode } from "react";
import { useAsync } from "../../hooks/useAsync.ts";
import { usePolling } from "../../hooks/usePolling.ts";
import { getOverview } from "../../lib/api/apps.ts";
import { GitHubBadge } from "../github/GitHubBadge.tsx";
import { Button } from "../ui/Button.tsx";
import { MemoryMeter } from "../ui/MemoryMeter.tsx";

const OVERVIEW_EVERY_MS = 10_000;

export function Shell({ onLogOut, children }: { onLogOut: () => void; children: ReactNode }) {
  const overview = useAsync(getOverview, "overview");
  usePolling(overview.reload, OVERVIEW_EVERY_MS);
  const memory = overview.data?.memory;
  const queued = overview.data?.queued ?? 0;

  return (
    <div className="shell">
      <header className="topbar">
        <a className="brand" href="#/">
          bare-ship
        </a>
        {queued > 0 ? <span className="badge warn">{queued} in build queue</span> : null}
        {memory ? <MemoryMeter usedMb={memory.usedMb} limitMb={memory.limitMb} /> : null}
        <GitHubBadge />
        <Button variant="quiet" onClick={onLogOut}>
          Log out
        </Button>
      </header>
      <main>{children}</main>
    </div>
  );
}
