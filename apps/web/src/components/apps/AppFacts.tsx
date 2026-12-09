import type { AppSummary } from "../../lib/api/types.ts";
import { shortSha, withoutScheme } from "../../lib/format.ts";

export function AppFacts({ app }: { app: AppSummary }) {
  return (
    <dl className="facts">
      <div>
        <dt>Address</dt>
        <dd>
          <a href={app.url} target="_blank" rel="noreferrer">
            {withoutScheme(app.url)}
          </a>
        </dd>
      </div>
      <div>
        <dt>Source</dt>
        <dd>
          {app.repo} @ {app.branch}
        </dd>
      </div>
      <div>
        <dt>Release</dt>
        <dd className="mono">{shortSha(app.release)}</dd>
      </div>
      <div>
        <dt>Memory</dt>
        <dd>{app.state === "static" ? "none, static files" : app.rssMb === null ? "not running" : `${app.rssMb} MiB`}</dd>
      </div>
      <div>
        <dt>Builds on</dt>
        <dd>{app.buildOn === "github" ? "GitHub Actions" : "this server"}</dd>
      </div>
      <div>
        <dt>Port</dt>
        <dd className="mono">{app.port}</dd>
      </div>
      <div>
        <dt>Restarts</dt>
        <dd>{app.restarts}</dd>
      </div>
    </dl>
  );
}
