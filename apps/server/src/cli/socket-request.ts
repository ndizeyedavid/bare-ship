import { request } from "node:http";
import { controlSocketPath } from "../paths.ts";

export interface SocketResponse {
  status: number;
  body: unknown;
}

export function socketRequest(method: string, path: string, payload?: unknown): Promise<SocketResponse> {
  const body = payload === undefined ? undefined : JSON.stringify(payload);
  const headers: Record<string, string | number> =
    body === undefined ? {} : { "content-type": "application/json", "content-length": Buffer.byteLength(body) };

  return new Promise((resolve, reject) => {
    const outgoing = request({ socketPath: controlSocketPath(), method, path, headers }, (response) => {
      const chunks: Buffer[] = [];
      response.on("data", (chunk: Buffer) => chunks.push(chunk));
      response.on("end", () => {
        const text = Buffer.concat(chunks).toString("utf8");
        resolve({ status: response.statusCode ?? 0, body: text === "" ? null : JSON.parse(text) });
      });
    });
    outgoing.on("error", reject);
    outgoing.end(body);
  });
}
