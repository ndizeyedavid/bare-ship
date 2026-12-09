import { createAppJwt } from "./app-jwt.ts";
import type { GitHubApp } from "./github-app-store.ts";
import { GitHubApiError, type GitHubClient, field } from "./github-client.ts";

async function issue(client: GitHubClient, jwt: string, installationId: number, body: object): Promise<string> {
  const granted = await client.request("POST", `/app/installations/${installationId}/access_tokens`, jwt, body);
  const token = field(granted, "token");
  if (typeof token !== "string") throw new Error("GitHub did not return an installation token");
  return token;
}

type Permissions = Record<string, "read" | "write">;

export async function tokenForRepo(
  client: GitHubClient,
  app: GitHubApp,
  repo: string,
  permissions: Permissions = { contents: "read" },
): Promise<string | null> {
  const jwt = createAppJwt(app.id, app.pem);
  let installation: unknown;
  try {
    installation = await client.request("GET", `/repos/${repo}/installation`, jwt);
  } catch (error) {
    if (error instanceof GitHubApiError && error.status === 404) return null;
    throw error;
  }
  const id = field(installation, "id");
  if (typeof id !== "number") return null;
  const name = repo.slice(repo.indexOf("/") + 1);
  return issue(client, jwt, id, { repositories: [name], permissions });
}

export async function tokenForInstallation(client: GitHubClient, app: GitHubApp, installationId: number): Promise<string> {
  return issue(client, createAppJwt(app.id, app.pem), installationId, { permissions: { contents: "read" } });
}
