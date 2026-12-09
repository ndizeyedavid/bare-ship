import { hrefFor } from "../../hooks/useHashRoute.ts";
import type { AddedApp } from "../../lib/api/types.ts";
import { Panel } from "../ui/Panel.tsx";

export function AddedAppNotice({ app }: { app: AddedApp }) {
  return (
    <Panel title={`${app.slug} was added`}>
      <div className="stack">
        {app.notes.map((note) => (
          <p key={note}>{note.charAt(0).toUpperCase() + note.slice(1)}.</p>
        ))}
        <a className="button primary" style={{ alignSelf: "flex-start" }} href={hrefFor({ name: "app", slug: app.slug, tab: "deploys" })}>
          Open {app.slug}
        </a>
      </div>
    </Panel>
  );
}
