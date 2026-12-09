import type { FastifyInstance } from "fastify";
import { buildLogPath } from "../paths.ts";
import { readLogs } from "../supervisor/log-reader.ts";
import { isSha } from "../validation.ts";
import { type AdminDeps, requireApp } from "./admin-deps.ts";
import { HttpError } from "./http-error.ts";

interface BuildLogParams {
  Params: { slug: string; sha: string };
}

const BUILD_LOG_LINES = 500;
const RUNTIME_BACKLOG_LINES = 200;
const HEARTBEAT_MS = 25_000;
const STREAM_HEADERS = {
  "content-type": "text/event-stream",
  "cache-control": "no-store",
  "x-accel-buffering": "no",
  connection: "keep-alive",
};

export function registerLogRoutes(server: FastifyInstance, deps: AdminDeps): void {
  server.get<BuildLogParams>("/apps/:slug/builds/:sha/log", async (request) => {
    const app = requireApp(deps, request.params.slug);
    if (!isSha(request.params.sha)) throw new HttpError(400, "bad sha");
    const lines: string[] = [];
    for await (const line of readLogs(buildLogPath(app.slug, request.params.sha), { lines: BUILD_LOG_LINES })) lines.push(line);
    return { lines };
  });

  server.get<{ Params: { slug: string } }>("/apps/:slug/logs", async (request, reply) => {
    const app = requireApp(deps, request.params.slug);
    const abort = new AbortController();
    const lines = deps.supervisor.logs(app.slug, { lines: RUNTIME_BACKLOG_LINES, follow: true, signal: abort.signal });

    reply.hijack();
    reply.raw.writeHead(200, STREAM_HEADERS);
    const heartbeat = setInterval(() => reply.raw.write(": still here\n\n"), HEARTBEAT_MS);
    request.raw.on("close", () => abort.abort());
    try {
      for await (const line of lines) reply.raw.write(`data: ${line}\n\n`);
    } finally {
      clearInterval(heartbeat);
      reply.raw.end();
    }
  });
}
