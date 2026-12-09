import { useAction } from "../../hooks/useAction.ts";
import { useAsync } from "../../hooks/useAsync.ts";
import { getBuild, setBuildTarget } from "../../lib/api/build.ts";
import type { BuildTarget } from "../../lib/api/types.ts";
import { Button } from "../ui/Button.tsx";
import { ErrorNote } from "../ui/Note.tsx";
import { Panel } from "../ui/Panel.tsx";
import { WorkflowSteps } from "./WorkflowSteps.tsx";

const ABOUT: Record<BuildTarget, string> = {
  server: "Each push is built on this server. If a build ever needs more memory than the server allows, the app is moved to GitHub Actions automatically.",
  github: "Each push is built on GitHub's machines and only the finished files are sent to this server.",
};

export function BuildPanel({ slug, buildOn, onChange }: { slug: string; buildOn: BuildTarget; onChange: () => void }) {
  const build = useAsync(() => getBuild(slug), `${slug}/${buildOn}`);
  const action = useAction(onChange);
  const other: BuildTarget = buildOn === "github" ? "server" : "github";

  return (
    <Panel title={buildOn === "github" ? "Builds on GitHub Actions" : "Builds on this server"}>
      <div className="stack">
        <p>{ABOUT[buildOn]}</p>
        {build.data?.workflow ? <WorkflowSteps workflow={build.data.workflow} /> : null}
        <div className="row">
          <Button disabled={action.busy} onClick={() => void action.run(() => setBuildTarget(slug, other))}>
            {other === "github" ? "Build on GitHub Actions instead" : "Build on this server instead"}
          </Button>
        </div>
        <ErrorNote message={action.error ?? build.error} />
      </div>
    </Panel>
  );
}
