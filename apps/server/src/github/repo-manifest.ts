import type { GitHubApp } from "./github-app-store.ts";
import { GitHubApiError, type GitHubClient } from "./github-client.ts";
import { tokenForRepo } from "./installation-token.ts";

export async function hasPackageJson(client: GitHubClient, app: GitHubApp, repo: string, branch: string): Promise<boolean | null> {
  try {
    const token = await tokenForRepo(client, app, repo);
    await client.request("GET", `/repos/${repo}/contents/package.json?ref=${encodeURIComponent(branch)}`, token);
    return true;
  } catch (error) {
    return error instanceof GitHubApiError && error.status === 404 ? false : null;
  }
}
