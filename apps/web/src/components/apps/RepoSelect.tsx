import type { Repo } from "../../lib/api/types.ts";

interface RepoSelectProps {
  repos: Repo[];
  value: string;
  onPick: (repo: Repo) => void;
}

export function RepoSelect({ repos, value, onPick }: RepoSelectProps) {
  return (
    <select
      className="input"
      value={value}
      onChange={(event) => {
        const picked = repos.find((repo) => repo.repo === event.target.value);
        if (picked) onPick(picked);
      }}
    >
      <option value="" disabled>
        Choose a repository
      </option>
      {repos.map((repo) => (
        <option key={repo.repo} value={repo.repo}>
          {repo.repo}
          {repo.private ? " (private)" : ""}
        </option>
      ))}
    </select>
  );
}
