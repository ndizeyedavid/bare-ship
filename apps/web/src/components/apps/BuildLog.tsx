import { useAsync } from "../../hooks/useAsync.ts";
import { usePolling } from "../../hooks/usePolling.ts";
import { getBuildLog } from "../../lib/api/apps.ts";
import { ErrorNote } from "../ui/Note.tsx";
import { LogView } from "../ui/LogView.tsx";

const REFRESH_EVERY_MS = 2000;
const NEVER = 2 ** 31 - 1;

export function BuildLog({ slug, sha, live }: { slug: string; sha: string; live: boolean }) {
  const log = useAsync(() => getBuildLog(slug, sha), `${slug}/${sha}`);
  usePolling(log.reload, live ? REFRESH_EVERY_MS : NEVER);

  if (log.error) return <ErrorNote message={log.error} />;
  return <LogView lines={log.data?.lines ?? []} empty={log.loading ? "Loading..." : "No build output kept for this release."} />;
}
