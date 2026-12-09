import { type Server, createServer } from "node:http";
import type { AddressInfo } from "node:net";

export interface FakeGitHub {
  url: string;
  calls: string[];
  authorizations: string[];
  close(): Promise<void>;
}

type Routes = Record<string, { status?: number; body: unknown }>;

export async function fakeGitHub(routes: Routes): Promise<FakeGitHub> {
  const calls: string[] = [];
  const authorizations: string[] = [];
  const server: Server = createServer((request, response) => {
    const key = `${request.method} ${request.url}`;
    calls.push(key);
    authorizations.push(request.headers.authorization ?? "");
    const route = routes[key];
    response.writeHead(route?.status ?? (route ? 200 : 404), { "content-type": "application/json" });
    response.end(JSON.stringify(route?.body ?? { message: "Not Found" }));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}`,
    calls,
    authorizations,
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
}
