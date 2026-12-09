import { useAction } from "../../hooks/useAction.ts";
import { navigate } from "../../hooks/useHashRoute.ts";
import { deployLatest, removeApp, restartApp, rollbackApp, stopApp } from "../../lib/api/apps.ts";
import type { AppSummary } from "../../lib/api/types.ts";
import { Button } from "../ui/Button.tsx";
import { ConfirmButton } from "../ui/ConfirmButton.tsx";
import { ErrorNote } from "../ui/Note.tsx";

export function AppActions({ app, onChange }: { app: AppSummary; onChange: () => void }) {
  const action = useAction(onChange);
  const hasRelease = app.release !== null;
  const remove = async () => {
    if (await action.run(() => removeApp(app.slug))) navigate({ name: "apps" });
  };

  return (
    <div className="stack">
      <div className="row">
        <Button variant="primary" disabled={action.busy} onClick={() => action.run(() => deployLatest(app.slug))}>
          Deploy latest
        </Button>
        <Button disabled={action.busy || !hasRelease} onClick={() => action.run(() => restartApp(app.slug))}>
          Restart
        </Button>
        <Button disabled={action.busy || !hasRelease} onClick={() => action.run(() => rollbackApp(app.slug))}>
          Roll back
        </Button>
        <Button disabled={action.busy || app.state === "stopped" || app.state === "static" || !hasRelease} onClick={() => action.run(() => stopApp(app.slug))}>
          Stop
        </Button>
        <ConfirmButton label="Remove" confirmLabel="Really remove?" disabled={action.busy} onConfirm={() => void remove()} />
      </div>
      <ErrorNote message={action.error} />
    </div>
  );
}
