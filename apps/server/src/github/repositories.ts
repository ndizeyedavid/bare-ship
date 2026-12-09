import { isBranch, isRepo, isSha } from "../validation.ts";
import { createAppJwt } from "./app-jwt.ts";
import type { GitHubApp } from "./github-app-store.ts";
import { type GitHubClient, field } from "./github-client.ts";
import { tokenForInstallation } from "./installation-token.ts";

export interface RepoSummary {
  repo: string;
  private: boolean;
  defaultBranch: string;
}

function toSummary(raw: unknown): RepoSummary | null {
  const repo = field(raw, "full_name");
  const defaultBranch = field(raw, "default_branch");
  if (!isRepo(repo) || !isBranch(defaultBranch)) return null;
  return { repo, private: field(raw, "private") === true, defaultBranch };
}

export async function listRepos(client: GitHubClient, app: GitHubApp): Promise<RepoSummary[]> {
  const installations = await client.request("GET", "/app/installations?per_page=100", createAppJwt(app.id, app.pem));
  const repos: RepoSummary[] = [];
  for (const installation of Array.isArray(installations) ? installations : []) {
    const id = field(installation, "id");
    if (typeof id !== "number") continue;
    const token = await tokenForInstallation(client, app, id);
    const page = field(await client.request("GET", "/installation/repositories?per_page=100", token), "repositories");
    for (const raw of Array.isArray(page) ? page : []) {
      const summary = toSummary(raw);
      if (summary) repos.push(summary);
    }
  }
  return repos;
}

export async function headSha(client: GitHubClient, repo: string, branch: string, token: string | null): Promise<string> {
  const commit = await client.request("GET", `/repos/${repo}/commits/${encodeURIComponent(branch)}`, token);
  const sha = field(commit, "sha");
  if (!isSha(sha)) throw new Error(`GitHub did not return a commit for ${repo}#${branch}`);
  return sha;
}
