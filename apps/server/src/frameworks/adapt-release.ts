import { readManifest } from "../releases/package-manifest.ts";
import { note } from "../supervisor/log-file.ts";
import { type Framework, detectFramework } from "./detect-framework.ts";
import { wrapNextConfig } from "./next-config.ts";
import { wrapViteConfig } from "./vite-config.ts";

const CLIENT_ROUTERS = ["react-router", "react-router-dom", "vue-router", "wouter"];

function adapt(framework: Framework, dir: string, basePath: string | null): string | null {
  if (framework === "vite") {
    wrapViteConfig(dir, basePath);
    return basePath ? `vite base set to ${basePath}/, preview bound to PORT` : "vite preview bound to PORT";
  }
  if (basePath === null) return null;
  if (framework === "next") {
    wrapNextConfig(dir, basePath);
    return `next basePath set to ${basePath}`;
  }
  return framework === "create-react-app" ? `PUBLIC_URL set to ${basePath}` : `BASE_PATH set to ${basePath}`;
}

export function adaptRelease(dir: string, basePath: string | null, logPath: string): void {
  const manifest = readManifest(dir);
  const framework = detectFramework(manifest);
  const done = adapt(framework, dir, basePath);
  if (done) note(logPath, `base path: ${done}`);
  if (basePath === null || framework === "next") return;
  const router = CLIENT_ROUTERS.find((name) => manifest.dependencies.includes(name));
  if (router) note(logPath, `base path: ${router} found, its routes only match if the router's base is ${basePath}`);
}
