import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { NativeSupervisor } from "../../src/supervisor/native-supervisor.ts";
import { FAST, STAY_UP, nodeApp, useTempHome, waitFor } from "./harness.ts";

const open: NativeSupervisor[] = [];

function supervise(overrides = {}): NativeSupervisor {
  const supervisor = new NativeSupervisor({ ...FAST, ...overrides });
  open.push(supervisor);
  return supervisor;
}

before(() => {
  useTempHome();
});

after(() => {
  for (const supervisor of open) supervisor.close();
});

test("a crash is followed by a restart", async () => {
  const supervisor = supervise();
  const source = `
    const fs = require("node:fs");
    if (!fs.existsSync("crashed-once")) { fs.writeFileSync("crashed-once", ""); process.exit(1); }
    setInterval(() => {}, 1000);`;
  await supervisor.start(nodeApp("flaky", source));

  const status = await waitFor(async () => {
    const now = await supervisor.status("flaky");
    return now.state === "running" && now.restarts === 1 ? now : null;
  });
  assert.equal(status.lastExit?.code, 1);
  await supervisor.stop("flaky");
});

test("a crash loop ends in errored instead of spinning forever", async () => {
  const supervisor = supervise({ maxFailures: 3 });
  await supervisor.start(nodeApp("doomed", "process.exit(7);"));

  const status = await waitFor(async () => {
    const now = await supervisor.status("doomed");
    return now.state === "errored" ? now : null;
  });
  assert.equal(status.restarts, 3);
  assert.equal(status.pid, null);
});

test("a new supervisor adopts running apps and restarts them if they die", async () => {
  const first = supervise();
  const started = await first.start(nodeApp("orphan", STAY_UP));
  first.close();

  const second = supervise();
  second.recover();
  const adopted = await second.status("orphan");
  assert.equal(adopted.state, "running");
  assert.equal(adopted.pid, started.pid);

  assert.ok(started.pid);
  process.kill(started.pid, "SIGKILL");
  const revived = await waitFor(async () => {
    const now = await second.status("orphan");
    return now.state === "running" && now.pid !== started.pid ? now : null;
  });
  assert.equal(revived.restarts, 1);
  await second.stop("orphan");
  second.close();
});

test("recover starts apps that died while nobody was watching", async () => {
  const first = supervise();
  const started = await first.start(nodeApp("orphan", STAY_UP));
  first.close();
  assert.ok(started.pid);
  process.kill(started.pid, "SIGKILL");
  await waitFor(() => {
    try {
      process.kill(started.pid as number, 0);
      return false;
    } catch {
      return true;
    }
  });

  const second = supervise();
  second.recover();
  const status = await second.status("orphan");
  assert.equal(status.state, "running");
  assert.notEqual(status.pid, started.pid);
  await second.stop("orphan");
});

test("an app over its memory limit is killed and restarted", async () => {
  const supervisor = supervise();
  const source = "const hog = Buffer.alloc(120 * 1024 * 1024, 1); setInterval(() => hog.length, 1000);";
  await supervisor.start(nodeApp("hog", source, { maxRssMb: 80 }));

  const status = await waitFor(async () => {
    const now = await supervisor.status("hog");
    return now.restarts >= 1 ? now : null;
  });
  assert.equal(status.lastExit?.signal, "SIGKILL");
  await supervisor.stop("hog");
});
