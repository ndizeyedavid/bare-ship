import { readFileSync } from "node:fs";
import { type SocketResponse, socketRequest } from "./socket-request.ts";

const USAGE = `usage: bare-ship <command>
  apps                                          list apps and their state
  login-link                                    print a one-time link that logs you in to the dashboard
  github                                        show whether a GitHub App is connected
  github-setup                                  print a one-time link that connects GitHub
  repos                                         repositories the GitHub App can read
  deploy <slug>                                 deploy the current head of the app's branch
  add <slug> <owner/repo> <branch> [port] [domain]
  deploys <slug>                                recent deploys
  restart <slug>
  stop <slug>
  remove <slug>                                 stop the app and delete its releases, logs and settings
  rollback <slug>                               switch to the previous live release
  env <slug>                                    list env var names
  env-set <slug> [KEY=VALUE ...]                with no pairs, reads KEY=VALUE lines from stdin
  env-unset <slug> <KEY ...>`;

function parsePairs(pairs: string[]): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const pair of pairs) {
    const split = pair.indexOf("=");
    if (split < 1) throw new Error(`not KEY=VALUE: ${pair}`);
    vars[pair.slice(0, split)] = pair.slice(split + 1);
  }
  return vars;
}

function stdinPairs(): string[] {
  return readFileSync(0, "utf8")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "" && !line.startsWith("#"));
}

function send(command: string | undefined, slug: string | undefined, rest: string[]): Promise<SocketResponse> | null {
  if (command === "apps") return socketRequest("GET", "/apps");
  if (command === "login-link") return socketRequest("POST", "/login-link");
  if (command === "github") return socketRequest("GET", "/github");
  if (command === "github-setup") return socketRequest("POST", "/github/setup");
  if (command === "repos") return socketRequest("GET", "/github/repos");
  if (!slug) return null;
  const app = `/apps/${encodeURIComponent(slug)}`;
  const [repo, branch, port, domain] = rest;

  if (command === "add" && repo && branch) {
    return socketRequest("POST", "/apps", { slug, repo, branch, ...(port ? { port: Number(port) } : {}), ...(domain ? { domain } : {}) });
  }
  if (command === "deploy") return socketRequest("POST", `${app}/deploy`);
  if (command === "deploys") return socketRequest("GET", `${app}/deploys`);
  if (command === "stop") return socketRequest("POST", `${app}/stop`);
  if (command === "remove") return socketRequest("DELETE", app);
  if (command === "restart") return socketRequest("POST", `${app}/restart`);
  if (command === "rollback") return socketRequest("POST", `${app}/rollback`);
  if (command === "env") return socketRequest("GET", `${app}/env`);
  if (command === "env-set") {
    return socketRequest("PUT", `${app}/env`, { vars: parsePairs(rest.length > 0 ? rest : stdinPairs()) });
  }
  if (command === "env-unset" && rest.length > 0) return socketRequest("DELETE", `${app}/env`, { keys: rest });
  return null;
}

const [command, slug, ...rest] = process.argv.slice(2);
try {
  const pending = send(command, slug, rest);
  if (pending === null) {
    console.error(USAGE);
    process.exitCode = 2;
  } else {
    const response = await pending;
    console.log(JSON.stringify(response.body, null, 2));
    if (response.status >= 400) process.exitCode = 1;
  }
} catch (error) {
  const code = (error as NodeJS.ErrnoException).code;
  const down = code === "ENOENT" || code === "ECONNREFUSED";
  console.error(down ? "the control plane is not running" : error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
