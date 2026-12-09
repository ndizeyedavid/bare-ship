import { NewAppForm } from "../components/apps/NewAppForm.tsx";
import { ErrorNote, Note } from "../components/ui/Note.tsx";
import { useAsync } from "../hooks/useAsync.ts";
import { getOverview } from "../lib/api/apps.ts";
import { listRepos } from "../lib/api/github.ts";

export function NewAppPage() {
  const repos = useAsync(listRepos, "repos");
  const overview = useAsync(getOverview, "overview");

  return (
    <div className="stack">
      <div className="page-head">
        <h1>New app</h1>
      </div>
      <ErrorNote message={repos.error ?? overview.error} />
      {repos.loading || overview.loading ? <Note>Loading repositories...</Note> : null}
      {repos.data && overview.data ? <NewAppForm repos={repos.data} serverDomain={overview.data.domain} /> : null}
    </div>
  );
}
