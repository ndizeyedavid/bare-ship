import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { InvalidSpecError } from "../../src/supervisor/app-spec.ts";
import { NativeSupervisor } from "../../src/supervisor/native-supervisor.ts";
import { groupPids, isPidTaken } from "../../src/supervisor/proc.ts";
import { UnknownAppError } from "../../src/supervisor/supervisor.ts";
import { FAST, STAY_UP, nodeApp, useTempHome, waitFor } from "./harness.ts";

let supervisor: NativeSupervisor;

before(() => {
  useTempHome();
  supervisor = new NativeSupervisor(FAST);
});

after(async () => {
  for (const slug of ["web", "tree", "swap"]) await supervisor.stop(slug).catch(() => undefined);
  supervisor.close();
});

async function collect(lines: AsyncIterable<string>): Promise<string[]> {
  const out: string[] = [];
  for await (const line of lines) out.push(line);
  return out;
}

test("start runs the app, logs its output, stop ends it", async () => {
  const started = await supervisor.start(nodeApp("web", STAY_UP));
  assert.equal(started.state, "running");
  const pid = started.pid;
  assert.ok(pid);

  await waitFor(async () => (await collect(supervisor.logs("web"))).includes("up"));
  const status = await supervisor.status("web");
  assert.ok(status.rssMb !== null && status.rssMb > 5);

  const stopped = await supervisor.stop("web");
  assert.equal(stopped.state, "stopped");
  assert.equal(stopped.pid, null);
  assert.equal(isPidTaken(pid), false);
});

test("stop takes the whole process group down", async () => {
  const spec = nodeApp("tree", "");
  const started = await supervisor.start({ ...spec, command: "/bin/sh", args: ["-c", "sleep 600 & sleep 600 & wait"] });
  const pid = started.pid;
  assert.ok(pid);
  await waitFor(() => groupPids(pid).length === 3);

  await supervisor.stop("tree");
  assert.deepEqual(groupPids(pid), []);
});

test("start on a running app replaces the process", async () => {
  const first = await supervisor.start(nodeApp("swap", STAY_UP));
  const second = await supervisor.start(nodeApp("swap", STAY_UP));
  assert.ok(first.pid && second.pid);
  assert.notEqual(first.pid, second.pid);
  assert.equal(isPidTaken(first.pid), false);
});

test("the app only sees its own env", async () => {
  process.env.CONTROL_PLANE_SECRET = "leak";
  const source = 'console.log(`secret=${process.env.CONTROL_PLANE_SECRET} port=${process.env.PORT}`); setInterval(() => {}, 1000);';
  await supervisor.start(nodeApp("web", source, { env: { PORT: "4100" } }));
  const lines = await waitFor(async () => {
    const all = await collect(supervisor.logs("web"));
    return all.some((line) => line.startsWith("secret=")) ? all : null;
  });
  assert.ok(lines.includes("secret=undefined port=4100"));
});

test("bad specs and unknown apps are rejected", async () => {
  const spec = nodeApp("web", STAY_UP);
  await assert.rejects(supervisor.start({ ...spec, slug: "../etc" }), InvalidSpecError);
  await assert.rejects(supervisor.start({ ...spec, cwd: "/tmp" }), InvalidSpecError);
  await assert.rejects(supervisor.start({ ...spec, env: { "BAD KEY": "x" } }), InvalidSpecError);
  await assert.rejects(supervisor.stop("ghost"), UnknownAppError);
});
