import { setTimeout as sleep } from "node:timers/promises";
import type { AppConfig } from "../apps/app-store.ts";
import { basePathEnv, basePathFor } from "../frameworks/base-path.ts";
import { currentLink } from "../paths.ts";
import { readManifest } from "../releases/package-manifest.ts";
import { startCommand } from "../releases/start-command.ts";
import { staticFolder } from "../releases/static-site.ts";
import { waitForPort } from "../releases/wait-for-port.ts";
import type { Supervisor } from "../supervisor/supervisor.ts";

const PORT_WAIT_MS = 20_000;
const SETTLE_MS = 500;

function portError(port: number, detail = ""): Error {
  return new Error(`app did not open port ${port}${detail}; it must listen on the PORT environment variable`);
}

export async function startApp(supervisor: Supervisor, app: AppConfig, timeoutMs = PORT_WAIT_MS): Promise<void> {
  if (staticFolder(currentLink(app.slug)) !== null) {
    await supervisor.stop(app.slug).catch(() => undefined);
    return;
  }
  const start = startCommand(readManifest(currentLink(app.slug)));
  const started = await supervisor.start({
    slug: app.slug,
    cwd: currentLink(app.slug),
    command: start.command,
    args: start.args,
    env: { ...basePathEnv(basePathFor(app)), PORT: String(app.port), HOST: "127.0.0.1" },
  });
  if (!(await waitForPort(app.port, timeoutMs))) throw portError(app.port);

  await sleep(SETTLE_MS);
  const settled = await supervisor.status(app.slug);
  const sameProcess = settled.state === "running" && settled.pid === started.pid;
  if (!sameProcess || !(await waitForPort(app.port, SETTLE_MS))) {
    throw portError(app.port, " and stay up");
  }
}
