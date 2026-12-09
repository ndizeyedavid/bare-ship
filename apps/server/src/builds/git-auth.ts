import { existsSync, writeFileSync } from "node:fs";
import { gitAskpassPath } from "../paths.ts";

const ASKPASS = '#!/bin/sh\nprintf \'%s\\n\' "$BARE_SHIP_GIT_TOKEN"\n';
const HTTPS = "https://";

export interface GitAuth {
  url: string;
  env: Record<string, string>;
}

// the token rides in the environment, so it never shows up in ps or in .git/config
export function gitAuth(repoUrl: string, token: string | null): GitAuth {
  if (token === null || !repoUrl.startsWith(HTTPS)) return { url: repoUrl, env: {} };
  const askpass = gitAskpassPath();
  if (!existsSync(askpass)) writeFileSync(askpass, ASKPASS, { mode: 0o700 });
  return {
    url: `${HTTPS}x-access-token@${repoUrl.slice(HTTPS.length)}`,
    env: { GIT_ASKPASS: askpass, BARE_SHIP_GIT_TOKEN: token },
  };
}
