import type { FastifyInstance } from "fastify";
import { type GitHubAppStore, toGitHubApp } from "./github-app-store.ts";
import type { GitHubClient } from "./github-client.ts";
import { CALLBACK_PATH, INSTALLED_PATH, connectPage, messagePage } from "./setup-pages.ts";
import type { SetupSessions } from "./setup-sessions.ts";

export interface SetupDeps {
  publicUrl: string;
  sessions: SetupSessions;
  store: GitHubAppStore;
  client: GitHubClient;
}

interface SetupQuery {
  Querystring: { token?: string; code?: string; state?: string };
}

const CODE_PATTERN = /^[A-Za-z0-9_-]{1,200}$/;
const HTML = "text/html; charset=utf-8";

export function registerSetupRoutes(server: FastifyInstance, deps: SetupDeps): void {
  server.get<SetupQuery>("/_bare_ship/github/setup", async (request, reply) => {
    const state = deps.sessions.stateFor(request.query.token ?? "");
    if (state === null) {
      return reply.code(403).type(HTML).send(messagePage("Link expired", "Ask for a new setup link and try again."));
    }
    return reply.type(HTML).header("cache-control", "no-store").send(connectPage(deps.publicUrl, state));
  });

  server.get<SetupQuery>(CALLBACK_PATH, async (request, reply) => {
    const { code = "", state = "" } = request.query;
    if (!CODE_PATTERN.test(code) || !deps.sessions.consume(state)) {
      return reply.code(403).type(HTML).send(messagePage("Link expired", "Ask for a new setup link and try again."));
    }
    const app = toGitHubApp(await deps.client.request("POST", `/app-manifests/${code}/conversions`, null));
    if (!app) return reply.code(502).type(HTML).send(messagePage("Setup failed", "GitHub did not return the app details."));
    deps.store.save(app);
    return reply.redirect(`${app.htmlUrl}/installations/new`);
  });

  server.get(INSTALLED_PATH, async (_request, reply) =>
    reply.type(HTML).send(messagePage("GitHub connected", "bare-ship can now deploy the repositories you selected. You can close this tab.")),
  );
}
