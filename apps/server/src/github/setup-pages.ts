import { randomBytes } from "node:crypto";

const WEBHOOK_PATH = "/_bare_ship/webhooks/github";
export const CALLBACK_PATH = "/_bare_ship/github/callback";
export const INSTALLED_PATH = "/_bare_ship/github/installed";

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ESCAPES[char] ?? char);
}

function page(title: string, body: string): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>body{font:16px system-ui,sans-serif;max-width:32rem;margin:15vh auto;padding:0 1rem}button{font:inherit;padding:.6rem 1rem}</style>
</head><body><h1>${escapeHtml(title)}</h1>${body}</body></html>`;
}

export function webhookUrl(publicUrl: string): string {
  return `${publicUrl}${WEBHOOK_PATH}`;
}

export function buildManifest(publicUrl: string): object {
  return {
    name: `bare-ship-${randomBytes(3).toString("hex")}`,
    url: publicUrl,
    hook_attributes: { url: webhookUrl(publicUrl), active: true },
    redirect_url: `${publicUrl}${CALLBACK_PATH}`,
    setup_url: `${publicUrl}${INSTALLED_PATH}`,
    public: false,
    default_permissions: { contents: "read", metadata: "read", actions: "write" },
    default_events: ["push"],
  };
}

export function connectPage(publicUrl: string, state: string): string {
  const action = `https://github.com/settings/apps/new?state=${encodeURIComponent(state)}`;
  const manifest = escapeHtml(JSON.stringify(buildManifest(publicUrl)));
  return page(
    "Connect bare-ship to GitHub",
    `<p>This creates a private GitHub App for this server with read-only access to the repositories you choose.</p>
<form method="post" action="${escapeHtml(action)}"><input type="hidden" name="manifest" value="${manifest}">
<button type="submit">Continue to GitHub</button></form>`,
  );
}

export function messagePage(title: string, message: string): string {
  return page(title, `<p>${escapeHtml(message)}</p>`);
}
