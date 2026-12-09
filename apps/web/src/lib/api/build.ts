import { api } from "./client.ts";
import type { BuildInfo, BuildTarget } from "./types.ts";

const path = (slug: string) => `/apps/${encodeURIComponent(slug)}/build`;

export const getBuild = (slug: string) => api<BuildInfo>(path(slug));
export const setBuildTarget = (slug: string, target: BuildTarget) => api<BuildInfo>(path(slug), { method: "PUT", body: { target } });
