import { useCallback, useEffect, useState } from "react";
import { LOGGED_OUT_EVENT } from "../lib/api/client.ts";
import { getSession, logOut } from "../lib/api/session.ts";

export type SessionState = "checking" | "in" | "out";

export function useSession(): { state: SessionState; leave: () => void } {
  const [state, setState] = useState<SessionState>("checking");

  useEffect(() => {
    getSession()
      .then((session) => setState(session.authenticated ? "in" : "out"))
      .catch(() => setState("out"));
    const onLoggedOut = () => setState("out");
    window.addEventListener(LOGGED_OUT_EVENT, onLoggedOut);
    return () => window.removeEventListener(LOGGED_OUT_EVENT, onLoggedOut);
  }, []);

  const leave = useCallback(() => {
    void logOut().finally(() => setState("out"));
  }, []);

  return { state, leave };
}
