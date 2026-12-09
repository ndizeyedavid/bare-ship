import { useAsync } from "../../hooks/useAsync.ts";
import { usePolling } from "../../hooks/usePolling.ts";
import { listDeploys } from "../../lib/api/apps.ts";
import { ErrorNote, Note } from "../ui/Note.tsx";
import { DeployItem } from "./DeployItem.tsx";

const REFRESH_EVERY_MS = 4000;

export function DeployList({ slug, release }: { slug: string; release: string | null }) {
  const deploys = useAsync(() => listDeploys(slug), slug);
  usePolling(deploys.reload, REFRESH_EVERY_MS);

  if (deploys.error) return <ErrorNote message={deploys.error} />;
  if (!deploys.data) return <Note>Loading deploys...</Note>;
  if (deploys.data.length === 0) return <Note>Nothing deployed yet. Push to the branch, or press Deploy latest.</Note>;

  const newestLive = deploys.data.find((deploy) => deploy.status === "live" && deploy.sha === release);
  return (
    <ul className="list">
      {deploys.data.map((deploy) => (
        <DeployItem key={deploy.id} deploy={deploy} current={deploy.id === newestLive?.id} />
      ))}
    </ul>
  );
}
