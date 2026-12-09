import { AppListItem } from "../components/apps/AppListItem.tsx";
import { ErrorNote, Note } from "../components/ui/Note.tsx";
import { useAsync } from "../hooks/useAsync.ts";
import { usePolling } from "../hooks/usePolling.ts";
import { listApps } from "../lib/api/apps.ts";

const REFRESH_EVERY_MS = 5000;

export function AppsPage() {
  const apps = useAsync(listApps, "apps");
  usePolling(apps.reload, REFRESH_EVERY_MS);

  return (
    <div className="stack">
      <div className="page-head">
        <h1>Apps</h1>
        <a className="button primary" href="#/new">
          New app
        </a>
      </div>
      <ErrorNote message={apps.error} />
      {apps.data?.length === 0 ? <Note>No apps yet. Add one and push to its branch.</Note> : null}
      {apps.data && apps.data.length > 0 ? (
        <ul className="list">
          {apps.data.map((app) => (
            <AppListItem key={app.slug} app={app} />
          ))}
        </ul>
      ) : null}
    </div>
  );
}
