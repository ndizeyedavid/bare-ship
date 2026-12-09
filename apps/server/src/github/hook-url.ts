import { createAppJwt } from "./app-jwt.ts";
import type { GitHubApp } from "./github-app-store.ts";
import { type GitHubClient, field } from "./github-client.ts";

export async function ensureHookUrl(client: GitHubClient, app: GitHubApp, url: string): Promise<"unchanged" | "updated"> {
  const jwt = createAppJwt(app.id, app.pem);
  const current = await client.request("GET", "/app/hook/config", jwt);
  if (field(current, "url") === url) return "unchanged";
  await client.request("PATCH", "/app/hook/config", jwt, { url, content_type: "json" });
  return "updated";
}
