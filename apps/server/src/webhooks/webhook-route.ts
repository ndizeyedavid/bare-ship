import type { FastifyInstance, FastifyRequest } from "fastify";
import type { AppConfig, AppStore } from "../apps/app-store.ts";
import { parsePush } from "./push-event.ts";
import { isValidSignature } from "./signature.ts";

export interface WebhookDeps {
  secret(): string | null;
  registry: AppStore;
  onPush(app: AppConfig, sha: string): void;
}

const BODY_LIMIT_BYTES = 2 * 1024 * 1024;

function header(request: FastifyRequest, name: string): string | undefined {
  const value = request.headers[name];
  return Array.isArray(value) ? value[0] : value;
}

function parseJson(body: Buffer): unknown {
  try {
    return JSON.parse(body.toString("utf8"));
  } catch {
    return null;
  }
}

export function registerWebhookRoute(server: FastifyInstance, deps: WebhookDeps): void {
  server.register(async (scope) => {
    scope.addContentTypeParser("application/json", { parseAs: "buffer" }, (_request, body, done) => {
      done(null, body);
    });

    scope.post("/_bare_ship/webhooks/github", { bodyLimit: BODY_LIMIT_BYTES }, async (request, reply) => {
      const body = request.body;
      const secret = deps.secret();
      if (secret === null) return reply.code(503).send({ error: "no webhook secret configured" });
      if (!Buffer.isBuffer(body) || !isValidSignature(secret, body, header(request, "x-hub-signature-256"))) {
        return reply.code(401).send({ error: "bad signature" });
      }

      const event = header(request, "x-github-event");
      if (event === "ping") return { ok: true };
      if (event !== "push") return reply.code(202).send({ ignored: "event" });

      const push = parsePush(parseJson(body));
      if (!push) return reply.code(202).send({ ignored: "payload" });
      const app = deps.registry.find(push.repo, push.branch);
      if (!app) return reply.code(202).send({ ignored: "no app for this repo and branch" });

      deps.onPush(app, push.sha);
      return reply.code(202).send({ queued: push.sha, app: app.slug });
    });
  });
}
