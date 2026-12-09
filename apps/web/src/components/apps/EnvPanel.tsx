import { useState } from "react";
import { useAction } from "../../hooks/useAction.ts";
import { useAsync } from "../../hooks/useAsync.ts";
import { listEnvKeys, setEnvVars, unsetEnvVar } from "../../lib/api/env.ts";
import { parseEnvBlock } from "../../lib/format.ts";
import { Button } from "../ui/Button.tsx";
import { ConfirmButton } from "../ui/ConfirmButton.tsx";
import { Field } from "../ui/Field.tsx";
import { ErrorNote, Note } from "../ui/Note.tsx";

export function EnvPanel({ slug }: { slug: string }) {
  const env = useAsync(() => listEnvKeys(slug), slug);
  const action = useAction(env.reload);
  const [draft, setDraft] = useState("");
  const [rebuild, setRebuild] = useState<string | null>(null);
  const remember = (result: { rebuild?: string }) => setRebuild(result.rebuild ?? null);
  const vars = parseEnvBlock(draft);
  const count = Object.keys(vars).length;

  const save = async () => {
    if (await action.run(() => setEnvVars(slug, vars).then(remember))) setDraft("");
  };

  return (
    <div className="stack">
      <Note>Values are encrypted on the server and never shown again. Saving restarts the app.</Note>
      {env.data && env.data.keys.length > 0 ? (
        <ul className="list">
          {env.data.keys.map((key) => (
            <li key={key} className="list-item">
              <span className="mono">{key}</span>
              <ConfirmButton label="Remove" confirmLabel="Really remove?" disabled={action.busy} onConfirm={() => void action.run(() => unsetEnvVar(slug, key).then(remember))} />
            </li>
          ))}
        </ul>
      ) : null}
      <Field label="Add or replace variables" hint="One KEY=value per line. You can paste a whole .env file.">
        <textarea className="input" value={draft} spellCheck={false} placeholder="DATABASE_URL=..." onChange={(event) => setDraft(event.target.value)} />
      </Field>
      <div className="row">
        <Button variant="primary" disabled={action.busy || count === 0} onClick={() => void save()}>
          {count > 1 ? `Save ${count} variables` : "Save variable"}
        </Button>
      </div>
      {rebuild ? <Note>{rebuild.charAt(0).toUpperCase() + rebuild.slice(1)}.</Note> : null}
      <ErrorNote message={action.error ?? env.error} />
    </div>
  );
}
