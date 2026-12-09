import { useState } from "react";
import type { Deploy } from "../../lib/api/types.ts";
import { duration, shortSha, timeAgo } from "../../lib/format.ts";
import { Button } from "../ui/Button.tsx";
import { StatusBadge } from "../ui/StatusBadge.tsx";
import { BuildLog } from "./BuildLog.tsx";

export function DeployItem({ deploy, current }: { deploy: Deploy; current: boolean }) {
  const inProgress = deploy.finishedAt === null;
  const [open, setOpen] = useState(false);

  return (
    <li>
      <div className="list-item">
        <span className="title">
          <span className="mono">{shortSha(deploy.sha)}</span>
          {current ? <span className="muted"> · current</span> : null}
        </span>
        <span className="row">
          <StatusBadge status={deploy.status} />
          <Button variant="quiet" aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? "Hide log" : "Build log"}
          </Button>
        </span>
        <span className="meta">
          {timeAgo(deploy.queuedAt)} · {inProgress ? "in progress" : `took ${duration(deploy.queuedAt, deploy.finishedAt)}`}
          {deploy.error ? ` · ${deploy.error}` : ""}
        </span>
      </div>
      {open ? (
        <div style={{ padding: "0 16px 12px" }}>
          <BuildLog slug={deploy.appSlug} sha={deploy.sha} live={inProgress} />
        </div>
      ) : null}
    </li>
  );
}
