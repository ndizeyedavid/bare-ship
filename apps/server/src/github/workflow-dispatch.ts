import { WORKFLOW_PATH } from "../artifacts/workflow-file.ts";
import type { GitHubApp } from "./github-app-store.ts";
import { GitHubApiError, type GitHubClient } from "./github-client.ts";
import { tokenForRepo } from "./installation-token.ts";

export class WorkflowDispatchError extends Error {
  readonly statusCode = 409;

  constructor(message: string) {
    super(message);
    this.name = "WorkflowDispatchError";
  }
}

const WORKFLOW_FILE = WORKFLOW_PATH.slice(WORKFLOW_PATH.lastIndexOf("/") + 1);

function needsPermission(app: GitHubApp): WorkflowDispatchError {
  const settings = `https://github.com/settings/apps/${app.slug}/permissions`;
  return new WorkflowDispatchError(
    `the GitHub App may not start builds yet: on ${settings} set Actions to "Read and write", save, then accept the new permission`,
  );
}

function statusOf(error: unknown): number | null {
  return error instanceof GitHubApiError ? error.status : null;
}

export async function dispatchWorkflow(client: GitHubClient, app: GitHubApp, repo: string, branch: string): Promise<void> {
  const token = await tokenForRepo(client, app, repo, { actions: "write" }).catch((error: unknown) => {
    if (statusOf(error) === 422 || statusOf(error) === 403) throw needsPermission(app);
    throw error;
  });
  if (token === null) throw new WorkflowDispatchError(`the GitHub App is not installed on ${repo}`);
  try {
    await client.request("POST", `/repos/${repo}/actions/workflows/${WORKFLOW_FILE}/dispatches`, token, { ref: branch });
  } catch (error) {
    if (statusOf(error) === 403) throw needsPermission(app);
    if (statusOf(error) === 404) {
      throw new WorkflowDispatchError(`${repo} has no ${WORKFLOW_PATH} on ${branch} yet: add it from the app's Build tab`);
    }
    throw error;
  }
}
