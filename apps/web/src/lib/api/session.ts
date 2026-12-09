import { api } from "./client.ts";

interface Session {
  authenticated: boolean;
}

export const getSession = () => api<Session>("/session");
export const logOut = () => api<Session>("/logout", { method: "POST" });
