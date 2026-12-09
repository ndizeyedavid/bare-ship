import { AppActions } from "../components/apps/AppActions.tsx";
import { BuildPanel } from "../components/apps/BuildPanel.tsx";
import { AppFacts } from "../components/apps/AppFacts.tsx";
import { DeployList } from "../components/apps/DeployList.tsx";
import { EnvPanel } from "../components/apps/EnvPanel.tsx";
import { LogPanel } from "../components/apps/LogPanel.tsx";
import { ErrorNote, Note } from "../components/ui/Note.tsx";
import { Panel } from "../components/ui/Panel.tsx";
import { StatusBadge } from "../components/ui/StatusBadge.tsx";
import { Tabs } from "../components/ui/Tabs.tsx";
import { type AppTab, hrefFor } from "../hooks/useHashRoute.ts";
import { useAsync } from "../hooks/useAsync.ts";
import { usePolling } from "../hooks/usePolling.ts";
import { listApps } from "../lib/api/apps.ts";

const REFRESH_EVERY_MS = 4000;
const TAB_LABELS: Record<AppTab, string> = { deploys: "Deploys", logs: "Logs", env: "Environment", build: "Build" };

export function AppPage({ slug, tab }: { slug: string; tab: AppTab }) {
  const apps = useAsync(listApps, "apps");
  usePolling(apps.reload, REFRESH_EVERY_MS);
  const app = apps.data?.find((candidate) => candidate.slug === slug);

  if (apps.error) return <ErrorNote message={apps.error} />;
  if (!apps.data) return <Note>Loading...</Note>;
  if (!app) return <Note>There is no app called {slug}. <a href="#/">Back to apps</a></Note>;

  const tabs = (Object.keys(TAB_LABELS) as AppTab[]).map((name) => ({
    label: TAB_LABELS[name],
    href: hrefFor({ name: "app", slug, tab: name }),
    active: name === tab,
  }));

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <a href="#/">Apps</a>
          <h1>{app.slug}</h1>
        </div>
        <StatusBadge status={app.state} />
      </div>
      <Panel>
        <div className="stack">
          <AppFacts app={app} />
          <AppActions app={app} onChange={apps.reload} />
        </div>
      </Panel>
      <Tabs tabs={tabs} />
      {tab === "deploys" ? <DeployList slug={slug} release={app.release} /> : null}
      {tab === "logs" ? <LogPanel slug={slug} /> : null}
      {tab === "env" ? <EnvPanel slug={slug} /> : null}
      {tab === "build" ? <BuildPanel slug={slug} buildOn={app.buildOn} onChange={apps.reload} /> : null}
    </div>
  );
}
