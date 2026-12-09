import { isPortOpen } from "../releases/wait-for-port.ts";
import type { AppConfig } from "./app-store.ts";

const FIRST_APP_PORT = 4711;
const LAST_PORT = 65_535;

export interface PickedPort {
  port: number;
  note: string | null;
}

async function blocker(port: number, others: AppConfig[]): Promise<string | null> {
  const holder = others.find((other) => other.port === port);
  if (holder) return `port ${port} is used by ${holder.slug}`;
  return (await isPortOpen(port)) ? `port ${port} is in use by another program on this server` : null;
}

async function firstFree(others: AppConfig[]): Promise<number> {
  for (let port = FIRST_APP_PORT; port <= LAST_PORT; port += 1) {
    if ((await blocker(port, others)) === null) return port;
  }
  throw new Error("no free port left for apps");
}

export async function pickPort(wanted: number | undefined, others: AppConfig[]): Promise<PickedPort> {
  if (wanted === undefined) return { port: await firstFree(others), note: null };
  const blocked = await blocker(wanted, others);
  if (blocked === null) return { port: wanted, note: null };
  const port = await firstFree(others);
  return { port, note: `${blocked}, so port ${port} is used instead` };
}
