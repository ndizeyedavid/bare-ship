import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const IDENTITY = ["-c", "user.name=test", "-c", "user.email=test@example.com"];

export interface GitFixture {
  gitBase: string;
  commit(serverSource: string): string;
}

export function createGitFixture(root: string, repo: string): GitFixture {
  const bare = join(root, "remotes", `${repo}.git`);
  const work = join(root, "work");
  mkdirSync(bare, { recursive: true });
  mkdirSync(work, { recursive: true });
  const git = (cwd: string, ...args: string[]) => execFileSync("git", [...IDENTITY, ...args], { cwd }).toString().trim();

  git(bare, "init", "-q", "--bare");
  git(bare, "config", "uploadpack.allowAnySHA1InWant", "true");
  git(work, "init", "-q");
  git(work, "checkout", "-q", "-b", "main");
  git(work, "remote", "add", "origin", bare);
  writeFileSync(join(work, "package.json"), JSON.stringify({ name: "fixture", scripts: { start: "node server.js" } }));

  return {
    gitBase: `file://${join(root, "remotes")}/`,
    commit(serverSource) {
      writeFileSync(join(work, "server.js"), serverSource);
      git(work, "add", ".");
      git(work, "commit", "-q", "-m", "change");
      git(work, "push", "-q", "origin", "main");
      return git(work, "rev-parse", "HEAD");
    },
  };
}

export function server(label: string): string {
  return `require("node:http")
    .createServer((_req, res) => res.end("${label} greeting=" + process.env.GREETING))
    .listen(Number(process.env.PORT), "127.0.0.1");`;
}
