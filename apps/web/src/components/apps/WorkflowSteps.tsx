import type { BuildInfo } from "../../lib/api/types.ts";

export function WorkflowSteps({ workflow }: { workflow: NonNullable<BuildInfo["workflow"]> }) {
  return (
    <div className="stack">
      <p>
        One step left: the repository needs the workflow file <span className="mono">{workflow.path}</span>. GitHub then builds every push
        and sends the result here.
      </p>
      <div className="row">
        <a className="button primary" href={workflow.addUrl} target="_blank" rel="noreferrer">
          Add the file on GitHub
        </a>
        <span className="muted">Opens GitHub with the file filled in. Press "Commit changes" there.</span>
      </div>
      <details>
        <summary>Show the file</summary>
        <pre className="log">{workflow.content}</pre>
      </details>
      <p className="muted">
        Environment variables saved here are handed to the build on GitHub, and changing them starts a new build. If the file in the
        repository is older than this one, replace it.
      </p>
    </div>
  );
}
