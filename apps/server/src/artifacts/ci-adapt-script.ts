import { NEXT_CONFIG, renderNextConfig } from "../frameworks/next-config.ts";
import { NOT_A_NODE_APP } from "../releases/package-manifest.ts";
import { VITE_CONFIG, renderViteConfig } from "../frameworks/vite-config.ts";

const MARK = "__ORIGINAL_CONFIG__";

const RUN = `
import { randomUUID } from "node:crypto";
import { appendFileSync, existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";

if (!existsSync("package.json")) {
  console.log("::error::" + notNode);
  process.exit(1);
}
const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const deps = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });
const plan = deps.includes("next") ? plans.next : deps.includes("vite") ? plans.vite : null;
if (plan) {
  const found = plan.extensions.find((extension) => existsSync(plan.stem + "." + extension));
  const kept = found ? plan.stem + ".original." + found : null;
  if (kept) renameSync(plan.stem + "." + found, kept);
  writeFileSync(plan.stem + ".mjs", kept ? plan.wrapped.replaceAll(mark, kept) : plan.bare);
  console.log("bare-ship: wrapped " + plan.stem);
}

const { ACTIONS_ID_TOKEN_REQUEST_URL: tokenUrl, ACTIONS_ID_TOKEN_REQUEST_TOKEN: tokenKey, BARE_SHIP_URL: server } = process.env;
if (tokenUrl && server && process.env.GITHUB_ENV) {
  const ask = async (url, bearer) => {
    const response = await fetch(url, { headers: { authorization: "Bearer " + bearer } });
    if (!response.ok) throw new Error(new URL(url).pathname + " answered " + response.status);
    return response.json();
  };
  const identity = await ask(tokenUrl + "&audience=" + encodeURIComponent(process.env.BARE_SHIP_AUDIENCE), tokenKey);
  const { vars } = await ask(server + "/releases/" + process.env.GITHUB_SHA + "/env", identity.value);
  const lines = [];
  for (const [name, text] of Object.entries(vars)) {
    for (const line of text.split("\\n")) if (line.trim().length > 3) console.log("::add-mask::" + line);
    const fence = "bare_ship_" + randomUUID();
    lines.push(name + "<<" + fence, text, fence);
  }
  appendFileSync(process.env.GITHUB_ENV, lines.map((line) => line + "\\n").join(""));
  console.log("bare-ship: " + Object.keys(vars).length + " environment variable(s) loaded for the build");
}
`;

export function renderAdaptScript(basePath: string | null): string {
  const plans = {
    next: basePath === null ? null : { ...NEXT_CONFIG, wrapped: renderNextConfig(MARK, basePath), bare: renderNextConfig(null, basePath) },
    vite: { ...VITE_CONFIG, wrapped: renderViteConfig(MARK, basePath), bare: renderViteConfig(null, basePath) },
  };
  return [`const mark = ${JSON.stringify(MARK)};`, `const notNode = ${JSON.stringify(NOT_A_NODE_APP)};`, `const plans = ${JSON.stringify(plans)};`, RUN].join("\n");
}
