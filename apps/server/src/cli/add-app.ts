import { AppStore } from "../apps/app-store.ts";
import { openDatabase } from "../db/database.ts";

const [slug, repo, branch, port, domain] = process.argv.slice(2);

if (!slug || !repo || !branch || !port || !domain) {
  console.error("usage: add-app <slug> <owner/repo> <branch> <port> <domain>");
  process.exit(2);
}

const db = openDatabase();
try {
  const app = new AppStore(db).save({ slug, repo, branch, port: Number(port), domain });
  console.log(`saved ${app.slug}: ${app.repo}#${app.branch} -> 127.0.0.1:${app.port} on ${app.domain}`);
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  db.close();
}
