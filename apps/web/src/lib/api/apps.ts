import { api } from "./client.ts";
import type { AddedApp, AppSummary, Deploy, NewApp, Overview } from "./types.ts";

const path = (slug: string, rest = "") => `/apps/${encodeURIComponent(slug)}${rest}`;

export const listApps = () => api<AppSummary[]>("/apps");
export const getOverview = () => api<Overview>("/overview");
export const addApp = (app: NewApp) => api<AddedApp>("/apps", { method: "POST", body: app });
export const listDeploys = (slug: string) => api<Deploy[]>(path(slug, "/deploys"));
export const deployLatest = (slug: string) => api<{ queued: string }>(path(slug, "/deploy"), { method: "POST" });
export const restartApp = (slug: string) => api<AppSummary>(path(slug, "/restart"), { method: "POST" });
export const stopApp = (slug: string) => api<{ state: string }>(path(slug, "/stop"), { method: "POST" });
export const rollbackApp = (slug: string) => api<{ rolledBackTo: string }>(path(slug, "/rollback"), { method: "POST" });
export const removeApp = (slug: string) => api<{ removed: string }>(path(slug), { method: "DELETE" });
export const getBuildLog = (slug: string, sha: string) => api<{ lines: string[] }>(path(slug, `/builds/${sha}/log`));
