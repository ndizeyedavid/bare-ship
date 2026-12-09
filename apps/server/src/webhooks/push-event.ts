import { isBranch, isRepo, isSha } from "../validation.ts";

export interface PushEvent {
  repo: string;
  branch: string;
  sha: string;
}

const BRANCH_REF = "refs/heads/";

export function parsePush(payload: unknown): PushEvent | null {
  if (typeof payload !== "object" || payload === null) return null;
  const { ref, after, deleted, repository } = payload as Record<string, unknown>;
  if (deleted === true || typeof ref !== "string" || !ref.startsWith(BRANCH_REF)) return null;
  if (typeof repository !== "object" || repository === null) return null;

  const repo = (repository as Record<string, unknown>).full_name;
  const branch = ref.slice(BRANCH_REF.length);
  if (!isRepo(repo) || !isBranch(branch) || !isSha(after)) return null;
  return { repo, branch, sha: after };
}
