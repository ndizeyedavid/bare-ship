import { useState } from "react";
import type { NewApp, Repo } from "../lib/api/types.ts";
import { slugFromRepo } from "../lib/format.ts";

type Values = Record<keyof NewApp, string>;

export interface NewAppForm {
  values: Values;
  set: (field: keyof NewApp, value: string) => void;
  pickRepo: (repo: Repo) => void;
  toApp: () => NewApp;
  complete: boolean;
}

export function useNewAppForm(): NewAppForm {
  const [values, setValues] = useState<Values>({ slug: "", repo: "", branch: "", domain: "", port: "" });

  const set = (field: keyof NewApp, value: string) => setValues((current) => ({ ...current, [field]: value }));
  const pickRepo = (repo: Repo) =>
    setValues((current) => ({ ...current, repo: repo.repo, branch: repo.defaultBranch, slug: current.slug || slugFromRepo(repo.repo) }));

  const toApp = (): NewApp => {
    const port = values.port.trim();
    const domain = values.domain.trim();
    return {
      slug: values.slug.trim(),
      repo: values.repo,
      branch: values.branch.trim(),
      ...(port === "" ? {} : { port: Number(port) }),
      ...(domain === "" ? {} : { domain }),
    };
  };

  return { values, set, pickRepo, toApp, complete: [values.slug, values.repo, values.branch].every((value) => value.trim() !== "") };
}
