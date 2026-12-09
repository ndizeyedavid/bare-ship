import { api } from "./client.ts";

interface EnvResult {
  keys: string[];
  restarted?: boolean;
  rebuild?: string;
}

const path = (slug: string) => `/apps/${encodeURIComponent(slug)}/env`;

export const listEnvKeys = (slug: string) => api<EnvResult>(path(slug));
export const setEnvVars = (slug: string, vars: Record<string, string>) => api<EnvResult>(path(slug), { method: "PUT", body: { vars } });
export const unsetEnvVar = (slug: string, key: string) => api<EnvResult>(path(slug), { method: "DELETE", body: { keys: [key] } });
