import type { AppConfig } from "./app-store.ts";

interface Server {
  publicUrl: string;
  domain: string;
}

export function appUrl(server: Server, app: AppConfig): string {
  if (app.domain === null) return `${server.publicUrl}/${app.slug}/`;
  return app.domain === server.domain ? `${server.publicUrl}/` : `http://${app.domain}/`;
}
