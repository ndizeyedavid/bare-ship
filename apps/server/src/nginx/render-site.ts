export interface Site {
  domain: string;
  controlPort: number;
  appPort: number | null;
}

const PROXY_HEADERS = [
  "proxy_http_version 1.1;",
  "proxy_set_header Host $host;",
  "proxy_set_header X-Real-IP $remote_addr;",
  "proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;",
  "proxy_set_header X-Forwarded-Proto $scheme;",
];

function location(path: string, lines: string[]): string {
  return [`    location ${path} {`, ...lines.map((line) => `        ${line}`), "    }"].join("\n");
}

function proxy(port: number, extra: string[] = []): string[] {
  return [`proxy_pass http://127.0.0.1:${port};`, ...PROXY_HEADERS, ...extra];
}

export function renderSite(site: Site): string {
  const app = site.appPort === null ? ["return 404;"] : proxy(site.appPort);
  return [
    "server {",
    "    listen 80;",
    `    server_name ${site.domain};`,
    "",
    location("/_bare_ship/", proxy(site.controlPort, ["proxy_buffering off;"])),
    "",
    location("/", app),
    "}",
    "",
  ].join("\n");
}
