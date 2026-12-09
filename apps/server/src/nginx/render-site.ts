export interface PathApp {
  slug: string;
  port: number;
}

export interface Site {
  domain: string;
  controlPort: number;
  appPort: number | null;
  pathApps?: PathApp[];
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

function pathLocations(app: PathApp): string[] {
  return [
    location(`= /${app.slug}`, [`return 301 /${app.slug}/;`]),
    "",
    location(`/${app.slug}/`, [
      `proxy_pass http://127.0.0.1:${app.port}/;`,
      ...PROXY_HEADERS,
      `proxy_set_header X-Forwarded-Prefix /${app.slug};`,
    ]),
    "",
  ];
}

function rootLocations(appPort: number | null): string[] {
  if (appPort !== null) return [location("/", proxy(appPort))];
  return [location("= /", ["return 302 /_bare_ship/;"]), "", location("/", ["return 404;"])];
}

export function renderSite(site: Site): string {
  return [
    "server {",
    "    listen 80;",
    `    server_name ${site.domain};`,
    "",
    location("/_bare_ship/", proxy(site.controlPort, ["proxy_buffering off;"])),
    "",
    ...(site.pathApps ?? []).flatMap(pathLocations),
    ...rootLocations(site.appPort),
    "}",
    "",
  ].join("\n");
}
