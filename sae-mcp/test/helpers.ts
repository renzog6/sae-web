import { mock } from "node:test";
import type { McpClient } from "../src/auth/clients.ts";

export const API = "http://api.test/api";

export function makeClient(name = "c1"): McpClient {
  return { name, tokenSha256: "a".repeat(64), saeEmail: `${name}@example.com`, saePassword: "pw" };
}

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

export function urlOf(input: unknown): string {
  return input instanceof Request ? input.url : String(input);
}

export type FetchHandler = (url: string, input: unknown, init?: RequestInit) => Response | Promise<Response>;

/** Reemplaza globalThis.fetch y registra las URLs llamadas. */
export function mockFetch(handler: FetchHandler) {
  const calls: string[] = [];
  const m = mock.method(globalThis, "fetch", async (input: unknown, init?: RequestInit) => {
    const url = urlOf(input);
    calls.push(url);
    return handler(url, input, init);
  });
  return { calls, restore: () => m.mock.restore() };
}
