import { buildAdminServer, listenOnSocket } from "./admin/admin-server.ts";
import { buildServer } from "./api/server.ts";
import { AppStore } from "./apps/app-store.ts";
import { OneTimeTokens } from "./auth/one-time-tokens.ts";
import { SessionStore } from "./auth/session-store.ts";
import { BuildQueue } from "./builds/build-queue.ts";
import { loadConfig } from "./config.ts";
import { openDatabase } from "./db/database.ts";
import { createLauncher } from "./deploy/deploy-launcher.ts";
import { DeployStore } from "./deploys/deploy-store.ts";
import { EnvStore } from "./env/env-store.ts";
import { loadMasterKey } from "./env/secret-box.ts";
import { GitHubAppStore } from "./github/github-app-store.ts";
import { GitHubClient } from "./github/github-client.ts";
import { ensureHookUrl } from "./github/hook-url.ts";
import { tokenForRepo } from "./github/installation-token.ts";
import { webhookUrl } from "./github/setup-pages.ts";
import { SetupSessions } from "./github/setup-sessions.ts";
import { serverSite } from "./deploy/publish-site.ts";
import { applySite } from "./nginx/apply-site.ts";
import { ensureInclude } from "./nginx/ensure-include.ts";
import { controlSocketPath } from "./paths.ts";
import { SecretSettings } from "./settings/secret-settings.ts";
import { NativeSupervisor } from "./supervisor/native-supervisor.ts";

const LOGIN_LINK_LIFETIME_MS = 15 * 60 * 1000;

function log(message: string): void {
  console.log(`${new Date().toISOString()} ${message}`);
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

const config = loadConfig();
const db = openDatabase();
const masterKey = loadMasterKey();
const apps = new AppStore(db);
const deploys = new DeployStore(db);
const env = new EnvStore(db, masterKey);
const store = new GitHubAppStore(new SecretSettings(db, masterKey));
const client = new GitHubClient(config.githubApi);
const sessions = new SetupSessions();
const auth = { sessions: new SessionStore(db), loginLinks: new OneTimeTokens(LOGIN_LINK_LIFETIME_MS) };
const abandoned = deploys.failUnfinished("control plane restarted before this deploy finished");
if (abandoned > 0) log(`${abandoned} unfinished deploy(s) marked failed`);

const supervisor = new NativeSupervisor({ resolveEnv: (slug) => env.resolve(slug) });
supervisor.recover();

async function sourceToken(repo: string): Promise<string | null> {
  const app = store.load();
  return app ? tokenForRepo(client, app, repo) : null;
}

const queue = new BuildQueue((label, error) => log(`deploy ${label} failed: ${describe(error)}`));
const launch = createLauncher({ deploy: { config, apps, supervisor, env, sourceToken }, deploys, queue, log });
const { publicUrl } = config;
const adminDeps = { apps, env, deploys, supervisor, queue, config };
const githubDeps = { publicUrl, store, client, sessions, launch, sourceToken };
const server = buildServer({
  secret: () => store.load()?.webhookSecret ?? config.webhookSecret,
  registry: apps,
  queue,
  onPush: launch,
  setup: { publicUrl, sessions, store, client },
  dashboard: { auth, admin: adminDeps, github: githubDeps, webDir: config.webDir },
});
const admin = buildAdminServer(adminDeps, githubDeps, { publicUrl, loginLinks: auth.loginLinks });

await ensureInclude(config.nginxInclude, config.nginxBin)
  .then((result) => result === "reloaded" && log(`nginx include written to ${config.nginxInclude}`))
  .catch((error: unknown) => log(`nginx include not in place: ${describe(error)}`));

await applySite(serverSite(config, apps.all()), config.nginxBin).catch((error: unknown) =>
  log(`nginx site not applied: ${describe(error)}`),
);

await server.listen({ port: config.port, host: "127.0.0.1" });
await listenOnSocket(admin, controlSocketPath());
log(`control plane on 127.0.0.1:${config.port}, ${apps.all().length} app(s) registered`);

const connected = store.load();
if (connected) {
  ensureHookUrl(client, connected, webhookUrl(publicUrl))
    .then((result) => result === "updated" && log("GitHub App webhook URL updated to this host"))
    .catch((error: unknown) => log(`could not check the GitHub App webhook URL: ${describe(error)}`));
}

async function shutdown(): Promise<void> {
  await Promise.all([server.close(), admin.close()]);
  supervisor.close();
  db.close();
  process.exit(0);
}

process.once("SIGTERM", () => void shutdown());
process.once("SIGINT", () => void shutdown());
