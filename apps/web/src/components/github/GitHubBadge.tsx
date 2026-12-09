import { useAction } from "../../hooks/useAction.ts";
import { useAsync } from "../../hooks/useAsync.ts";
import { getGitHubStatus, startGitHubSetup } from "../../lib/api/github.ts";
import { Button } from "../ui/Button.tsx";

export function GitHubBadge() {
  const status = useAsync(getGitHubStatus, "github");
  const setup = useAction();

  if (!status.data) return null;
  if (status.data.connected) {
    return (
      <a href={status.data.installUrl} target="_blank" rel="noreferrer" title="Choose which repositories bare-ship can read">
        GitHub: {status.data.app}
      </a>
    );
  }

  const connect = () =>
    setup.run(async () => {
      const { open } = await startGitHubSetup();
      window.location.assign(open);
    });

  return (
    <Button onClick={connect} disabled={setup.busy} title={setup.error ?? undefined}>
      {setup.error ? "Could not start, retry" : "Connect GitHub"}
    </Button>
  );
}
