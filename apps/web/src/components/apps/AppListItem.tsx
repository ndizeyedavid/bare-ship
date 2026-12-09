import { hrefFor } from "../../hooks/useHashRoute.ts";
import type { AppSummary } from "../../lib/api/types.ts";
import { shortSha, withoutScheme } from "../../lib/format.ts";
import { StatusBadge } from "../ui/StatusBadge.tsx";

export function AppListItem({ app }: { app: AppSummary }) {
  return (
    <li>
      <a className="list-item" href={hrefFor({ name: "app", slug: app.slug, tab: "deploys" })}>
        <span className="title">{app.slug}</span>
        <StatusBadge status={app.state} />
        <span className="meta">
          {app.repo} @ {app.branch} · {withoutScheme(app.url)} · release <span className="mono">{shortSha(app.release)}</span>
          {app.rssMb === null ? "" : ` · ${app.rssMb} MiB`}
        </span>
      </a>
    </li>
  );
}
