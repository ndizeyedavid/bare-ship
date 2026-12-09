import { type FormEvent, useState } from "react";
import { useAction } from "../../hooks/useAction.ts";
import { navigate } from "../../hooks/useHashRoute.ts";
import { useNewAppForm } from "../../hooks/useNewAppForm.ts";
import { addApp } from "../../lib/api/apps.ts";
import type { AddedApp, Repo } from "../../lib/api/types.ts";
import { Button } from "../ui/Button.tsx";
import { Field } from "../ui/Field.tsx";
import { ErrorNote } from "../ui/Note.tsx";
import { AddedAppNotice } from "./AddedAppNotice.tsx";
import { RepoSelect } from "./RepoSelect.tsx";

export function NewAppForm({ repos, serverDomain }: { repos: Repo[]; serverDomain: string }) {
  const form = useNewAppForm();
  const action = useAction();
  const [added, setAdded] = useState<AddedApp | null>(null);
  const text = (field: "slug" | "branch" | "domain" | "port") => ({
    className: "input",
    value: form.values[field],
    onChange: (event: { target: { value: string } }) => form.set(field, event.target.value),
  });

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    await action.run(async () => {
      const app = await addApp(form.toApp());
      if (app.notes.length > 0) setAdded(app);
      else navigate({ name: "app", slug: app.slug, tab: "deploys" });
    });
  };

  if (added) return <AddedAppNotice app={added} />;
  const address = `${serverDomain}/${form.values.slug.trim() || "name"}/`;

  return (
    <form className="panel stack" onSubmit={(event) => void submit(event)}>
      <Field label="Repository" hint="Missing one? Use the GitHub link in the top bar to give bare-ship access to it.">
        <RepoSelect repos={repos} value={form.values.repo} onPick={form.pickRepo} />
      </Field>
      <Field label="Branch" hint="Pushes to this branch deploy automatically.">
        <input {...text("branch")} />
      </Field>
      <Field label="Name" hint="Lowercase letters, digits and dashes.">
        <input {...text("slug")} />
      </Field>
      <Field label="Domain (optional)" hint={`Leave empty to serve the app at ${address}. Vite and Next apps are configured for that path automatically.`}>
        <input {...text("domain")} placeholder="app.example.com" />
      </Field>
      <Field label="Port (optional)" hint="Leave empty and a free one is picked. The app must listen on the PORT environment variable.">
        <input {...text("port")} inputMode="numeric" />
      </Field>
      <ErrorNote message={action.error} />
      <div className="row">
        <Button type="submit" variant="primary" disabled={action.busy || !form.complete}>
          Add app
        </Button>
        <a href="#/">Cancel</a>
      </div>
    </form>
  );
}
