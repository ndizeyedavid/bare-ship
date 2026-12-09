# bare-ship

A lightweight, self-hosted deploy platform with a web UI. Connect a GitHub repo, push code, and the app builds on your own VPS and goes live.

`bare-ship` is a codename and may change.

> Status: pre-alpha. A spike deploys a hello-world Node app from a signed push webhook to a live URL on the 256 MiB target. Two real Express repos have been deployed from GitHub. There is no dashboard and no GitHub login yet.

## The problem

The cheapest hosts are often not real VPSes. They are containers with a small memory cap, a custom PID 1, no systemd and no Docker. You get a shell, a home directory and port 80. Deploying to one means SSH, `git pull`, a manual build and hoping the process is still alive tomorrow.

bare-ship gives that kind of box a push-to-deploy flow: webhook in, build on the box, atomic release swap, supervised process, nginx route.

## Constraints

These are hard requirements, not targets.

| Constraint | Consequence |
| --- | --- |
| 256 MiB RAM cap for everything | One build at a time; every dependency has to justify its memory |
| No systemd | Process supervision and boot recovery are our own job |
| No Docker | Apps run as plain processes; isolation is by directory and port |
| Custom PID 1 | No init hooks to rely on |
| Only the home directory persists | All state lives under `~/.bare_ship/`; system paths may vanish |
| nginx is shared and already running | Only `nginx -t` then `nginx -s reload`; never stop or restart it |

## Why existing tools don't fit

| Tool | Why it can't run here |
| --- | --- |
| Coolify | Needs Docker, and asks for about 2 GB of RAM as a minimum |
| Dokploy | Needs Docker (Swarm), with a similar memory floor |
| Piku | No Docker, but it expects systemd to run its uWSGI supervisor, and it has no web UI or GitHub webhook flow |

All three are good tools on a normal VPS. None of them starts on a 256 MiB container without an init system.

## v1 scope

In:

- One-command installer on bare Ubuntu with nginx
- GitHub login, repo and branch picker, auto-registered webhook with HMAC verification
- Builds on the VPS, one at a time through a queue
- Fallback for builds that will not fit in memory: build on GitHub Actions and ship the built output to the VPS
- Node apps only (Vite, NestJS, small Next)
- Per-commit releases with a `current` symlink and one-click rollback
- Encrypted env vars
- Live build and runtime logs over SSE
- A generated nginx server block per app
- Process supervision with restart on crash, by a built-in supervisor that runs inside the control plane

Out: other languages, multi-user accounts, SSL automation, Docker.

## State layout

```
~/.bare_ship/
  db.sqlite
  nginx/                     generated server blocks
  apps/<slug>/
    releases/<sha>/
    current -> releases/<sha>
    logs/
    run.json               supervisor state for the app
  master.key                 key for encrypted env vars
  control.sock               local admin socket
```

## Repo layout

```
apps/server/        control plane on Fastify (API, webhooks, builds, releases, supervisor, nginx)
apps/web/           dashboard, Vite + React, compiled to static files
scripts/baseline.sh memory baseline for a target box
docs/devlog/        dated engineering notes
```

npm workspaces, no extra monorepo tooling.

## Running it today

There is no installer or dashboard yet. On the target box:

```sh
npm ci --omit=dev && npm run build -w @bare-ship/server
scripts/control-plane.sh start            # settings come from ~/.bare_ship/control-plane.env
node apps/server/dist/cli/bare-ship.js apps
```

`control-plane.sh` keeps the control plane alive and restarts it if it dies. To connect GitHub, run `bare-ship.js github-setup` and open the link it prints; after that, pushes to the repositories you select deploy on their own. The `bare-ship.js` command talks to it over a private unix socket: `add`, `deploy`, `deploys`, `restart`, `rollback`, `repos`, `env`, `env-set`, `env-unset`.

## Measuring a target box

```sh
bash scripts/baseline.sh --fetch-node
```

It reports idle memory for Node, nginx and PM2, then peak container memory during `npm ci` and `npm run build` for three fixture apps (hello-world Node, Vite, Next). It works on cgroup v1 and v2, never starts or touches nginx, and keeps everything it downloads under `~/.bare_ship/baseline/`.

| Flag | Effect |
| --- | --- |
| `--fetch-node` | Download a pinned Node into `~/.bare_ship/baseline/node` if `node` is missing |
| `--skip-builds` | Only measure idle memory |
| `--keep` | Keep build directories and the temporary PM2 install |

Results from the first run are in [docs/devlog/2026-12-08-scaffold-and-baseline.md](docs/devlog/2026-12-08-scaffold-and-baseline.md).

## License

MIT
