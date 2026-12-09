import type { Manifest } from "../releases/package-manifest.ts";

export type Framework = "next" | "vite" | "create-react-app" | "other";

const VITE_PREVIEW = /\bvite\s+preview\b/;

export function detectFramework(manifest: Manifest): Framework {
  const has = (name: string) => manifest.dependencies.includes(name);
  if (has("next")) return "next";
  if (has("vite")) return "vite";
  return has("react-scripts") ? "create-react-app" : "other";
}

export function expectsPrefix(manifest: Manifest): boolean {
  const framework = detectFramework(manifest);
  if (framework === "next") return true;
  return framework === "vite" && VITE_PREVIEW.test(manifest.scripts.start ?? "");
}
