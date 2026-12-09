import { buildAdminServer, listenOnSocket } from "./admin/admin-server.ts";
import { buildServer } from "./api/server.ts";
import { AppStore } from "./apps/app-store.ts";
import { BuildQueue } from "./builds/build-queue.ts";
import { loadConfig } from "./config.ts";
import { openDatabase } from "./db/database.ts";
import { trackedDeploy } from "./deploy/tracked-deploy.ts";
import { DeployStore } from "./deploys/deploy-store.ts";
import { EnvStore } from "./env/env-store.ts";
import { loadMasterKey } from "./env/secret-box.ts";
import { applySite } from "./nginx/apply-site.ts";
import { ensureInclude } from "./nginx/ensure-include.ts";
import { controlSocketPath } from "./paths.ts";
import { activeRelease } from "./releases/activate.ts";
import { NativeSupervisor } from "./supervisor/native-supervisor.ts";

function log(message: string): void {
  console.log(`${new Date().toISOString()} ${message}`);
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

const config = loadConfig();
const db = openDatabase();
const apps = new AppStore(db);
const deploys = new DeployStore(db);
const env = new EnvStore(db, loadMasterKey());
const abandoned = deploys.failUnfinished("control plane restarted before this deploy finished");
if (abandoned > 0) log(`${abandoned} unfinished deploy(s) marked failed`);

const supervisor = new NativeSupervisor({ resolveEnv: (slug) => env.resolve(slug) });
supervisor.recover();

const queue = new BuildQueue((label, error) => log(`deploy ${label} failed: ${describe(error)}`));
const server = buildServer({
  secret: config.webhookSecret,
  registry: apps,
  queue,
  onPush: (app, sha) => {
    const label = `${app.slug}@${sha.slice(0, 7)}`;
    const id = deploys.queue(app.slug, sha);
    log(`deploy ${label} queued`);
    queue.enqueue(label, async () => {
      await trackedDeploy({ config, supervisor, env }, deploys, id, app, sha);
      log(`deploy ${label} live`);
    });
  },
});
const admin = buildAdminServer({ apps, env, deploys, supervisor, queue });

await ensureInclude(config.nginxInclude, config.nginxBin)
  .then((result) => result === "reloaded" && log(`nginx include written to ${config.nginxInclude}`))
  .catch((error: unknown) => log(`nginx include not in place: ${describe(error)}`));

const hosted = apps.byDomain(config.domain);
const appPort = hosted && activeRelease(hosted.slug) !== null ? hosted.port : null;
await applySite({ domain: config.domain, controlPort: config.port, appPort }, config.nginxBin).catch((error: unknown) =>
  log(`nginx site not applied: ${describe(error)}`),
);

await server.listen({ port: config.port, host: "127.0.0.1" });
await listenOnSocket(admin, controlSocketPath());
log(`control plane on 127.0.0.1:${config.port}, ${apps.all().length} app(s) registered`);

async function shutdown(): Promise<void> {
  await Promise.all([server.close(), admin.close()]);
  supervisor.close();
  db.close();
  process.exit(0);
}

process.once("SIGTERM", () => void shutdown());
process.once("SIGINT", () => void shutdown());
