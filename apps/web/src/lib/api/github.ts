import { api } from "./client.ts";
import type { GitHubStatus, Repo } from "./types.ts";

export const getGitHubStatus = () => api<GitHubStatus>("/github");
export const listRepos = () => api<Repo[]>("/github/repos");
export const startGitHubSetup = () => api<{ open: string }>("/github/setup", { method: "POST" });
