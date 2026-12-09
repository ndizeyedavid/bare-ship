import type { AppConfig } from "../apps/app-store.ts";
import type { DeployStore } from "../deploys/deploy-store.ts";
import type { GitHubAppStore } from "../github/github-app-store.ts";
import type { GitHubClient } from "../github/github-client.ts";
import { tokenForRepo } from "../github/installation-token.ts";
import { headSha } from "../github/repositories.ts";
import { WorkflowDispatchError, dispatchWorkflow } from "../github/workflow-dispatch.ts";

export type RequestBuild = (app: AppConfig) => Promise<string>;

export interface RequestBuildDeps {
  store: GitHubAppStore;
  client: GitHubClient;
  deploys: DeployStore;
  log(message: string): void;
}

export function createRequestBuild(deps: RequestBuildDeps): RequestBuild {
  return async (app) => {
    const github = deps.store.load();
    if (!github) throw new WorkflowDispatchError("no GitHub App connected yet");
    const sha = await headSha(deps.client, app.repo, app.branch, await tokenForRepo(deps.client, github, app.repo));
    await dispatchWorkflow(deps.client, github, app.repo, app.branch);
    deps.deploys.waitFor(app.slug, sha);
    deps.log(`build ${app.slug}@${sha.slice(0, 7)} requested on GitHub Actions`);
    return sha;
  };
}
