import { buildServer } from "./api/server.ts";
import { AppStore } from "./apps/app-store.ts";
import { BuildQueue } from "./builds/build-queue.ts";
import { loadConfig } from "./config.ts";
import { openDatabase } from "./db/database.ts";
import { trackedDeploy } from "./deploy/tracked-deploy.ts";
import { DeployStore } from "./deploys/deploy-store.ts";
import { applySite } from "./nginx/apply-site.ts";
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
const registry = new AppStore(db);
const deploys = new DeployStore(db);
const abandoned = deploys.failUnfinished("control plane restarted before this deploy finished");
if (abandoned > 0) log(`${abandoned} unfinished deploy(s) marked failed`);
const supervisor = new NativeSupervisor();
supervisor.recover();

const queue = new BuildQueue((label, error) => log(`deploy ${label} failed: ${describe(error)}`));
const server = buildServer({
  secret: config.webhookSecret,
  registry,
  queue,
  onPush: (app, sha) => {
    const label = `${app.slug}@${sha.slice(0, 7)}`;
    const id = deploys.queue(app.slug, sha);
    log(`deploy ${label} queued`);
    queue.enqueue(label, async () => {
      await trackedDeploy({ config, supervisor }, deploys, id, app, sha);
      log(`deploy ${label} live`);
    });
  },
});

const hosted = registry.byDomain(config.domain);
const appPort = hosted && activeRelease(hosted.slug) !== null ? hosted.port : null;
await applySite({ domain: config.domain, controlPort: config.port, appPort }, config.nginxBin).catch((error: unknown) =>
  log(`nginx site not applied: ${describe(error)}`),
);

await server.listen({ port: config.port, host: "127.0.0.1" });
log(`control plane on 127.0.0.1:${config.port}, ${registry.all().length} app(s) registered`);

async function shutdown(): Promise<void> {
  await server.close();
  supervisor.close();
  db.close();
  process.exit(0);
}

process.once("SIGTERM", () => void shutdown());
process.once("SIGINT", () => void shutdown());
