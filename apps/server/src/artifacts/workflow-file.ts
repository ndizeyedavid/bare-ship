import type { AppConfig } from "../apps/app-store.ts";
import type { Config } from "../config.ts";
import { basePathEnv, basePathFor } from "../frameworks/base-path.ts";

export const WORKFLOW_PATH = ".github/workflows/bare-ship.yml";

export interface WorkflowFile {
  path: string;
  content: string;
  addUrl: string;
}

const TOKEN = `curl -fsS -H "Authorization: bearer $ACTIONS_ID_TOKEN_REQUEST_TOKEN" "$ACTIONS_ID_TOKEN_REQUEST_URL&audience=$BARE_SHIP_AUDIENCE"`;
const READ = `node -pe 'JSON.parse(require("fs").readFileSync(0, "utf8"))`;

const STEPS = `    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: NODE_MAJOR
      - name: Fit the app to its address
        run: curl -fsS "$BARE_SHIP_URL/adapt.mjs" -o "$RUNNER_TEMP/adapt.mjs" && node "$RUNNER_TEMP/adapt.mjs"
      - name: Install
        run: if [ -f package-lock.json ]; then npm ci --include=dev; else npm install --include=dev; fi
      - name: Build
        run: npm run build --if-present
      - name: Drop build-only packages
        run: npm prune --omit=dev
      - name: Pack
        run: tar -czf "$RUNNER_TEMP/release.tgz" --exclude=./.git --exclude=./.next/cache .
      - name: Send to the server
        run: |
          token=$(${TOKEN} | ${READ}.value')
          upload=$(curl -fsS -X POST -H "Authorization: Bearer $token" "$BARE_SHIP_URL/releases/$GITHUB_SHA/uploads" | ${READ}.upload')
          split -b 900k -d -a 5 "$RUNNER_TEMP/release.tgz" "$RUNNER_TEMP/part-"
          n=0
          for part in "$RUNNER_TEMP"/part-*; do
            curl -fsS --retry 3 -T "$part" -H "Content-Type: application/octet-stream" -o /dev/null "$BARE_SHIP_URL/uploads/$upload/parts/$n"
            n=$((n+1))
          done
          curl -fsS -X POST "$BARE_SHIP_URL/uploads/$upload/complete"
      - name: Tell the server the build failed
        if: failure()
        run: |
          token=$(${TOKEN} | ${READ}.value')
          curl -fsS -X POST -H "Authorization: Bearer $token" "$BARE_SHIP_URL/releases/$GITHUB_SHA/failed"
`;

function renderWorkflow(config: Config, app: AppConfig): string {
  const env = {
    BARE_SHIP_URL: `${config.publicUrl}/_bare_ship/ci/${app.slug}`,
    BARE_SHIP_AUDIENCE: config.domain,
    ...basePathEnv(basePathFor(app)),
  };
  return [
    "name: bare-ship",
    "on:",
    "  push:",
    `    branches: [${JSON.stringify(app.branch)}]`,
    "  workflow_dispatch:",
    "permissions:",
    "  contents: read",
    "  id-token: write",
    "concurrency:",
    "  group: bare-ship",
    "  cancel-in-progress: true",
    "jobs:",
    "  build:",
    "    runs-on: ubuntu-latest",
    "    env:",
    ...Object.entries(env).map(([name, value]) => `      ${name}: ${JSON.stringify(value)}`),
    STEPS.replace("NODE_MAJOR", String(process.versions.node.split(".")[0])),
  ].join("\n");
}

export function workflowFile(config: Config, app: AppConfig): WorkflowFile {
  const content = renderWorkflow(config, app);
  const query = new URLSearchParams({ filename: WORKFLOW_PATH, value: content });
  return { path: WORKFLOW_PATH, content, addUrl: `${config.gitBase}${app.repo}/new/${app.branch}?${query.toString()}` };
}
