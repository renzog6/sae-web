import assert from "node:assert/strict";
import { request } from "node:http";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { after, before, mock, test } from "node:test";
import { createApp } from "../src/app.ts";
import { parseClients, sha256Hex } from "../src/auth/clients.ts";
import { loadConfig } from "../src/config.ts";

const TOKEN = "tok-de-prueba-app";
const clients = parseClients(
  JSON.stringify([{ name: "app-test", tokenSha256: sha256Hex(TOKEN), saeEmail: "a@example.com", saePassword: "pw" }]),
);
// API inalcanzable: /health debe dar api "down" sin red real.
const config = loadConfig({ SAE_API_URL: "http://127.0.0.1:1/api", MCP_ALLOWED_HOSTS: "localhost,127.0.0.1" });

let server: Server;
let base: string;
let port: number;

before(async () => {
  server = createApp(config, clients).listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  port = (server.address() as AddressInfo).port;
  base = `http://127.0.0.1:${port}`;
});
after(() => new Promise((r) => server.close(r)));

const MCP_HEADERS = { "content-type": "application/json", accept: "application/json, text/event-stream" };

async function rpc(method: string, params: unknown, id = 1) {
  const res = await fetch(`${base}/mcp`, {
    method: "POST",
    headers: { ...MCP_HEADERS, authorization: `Bearer ${TOKEN}` },
    body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
  });
  const text = await res.text();
  const data = text.split("\n").find((l) => l.startsWith("data:"));
  return { res, body: JSON.parse(data ? data.slice(5) : text) };
}

test("401 sin token, con log auth_failed sin el token", async () => {
  const log = mock.method(console, "log", () => undefined);
  try {
    const res = await fetch(`${base}/mcp`, { method: "POST", headers: { ...MCP_HEADERS, authorization: "Bearer mal-token-secreto" }, body: "{}" });
    assert.equal(res.status, 401);
    assert.equal(res.headers.get("www-authenticate"), "Bearer");
    const lines = log.mock.calls.map((c) => String(c.arguments[0]));
    assert.ok(lines.some((l) => l.includes('"event":"auth_failed"')));
    assert.ok(!lines.some((l) => l.includes("mal-token-secreto")));
  } finally {
    log.mock.restore();
  }
});

test("JSON inválido devuelve -32700", async () => {
  const res = await fetch(`${base}/mcp`, { method: "POST", headers: MCP_HEADERS, body: "{bad" });
  assert.equal(res.status, 400);
  assert.equal(((await res.json()) as { error: { code: number } }).error.code, -32700);
});

test("rutas y métodos desconocidos devuelven 404 JSON", async () => {
  for (const [method, path] of [["GET", "/"], ["PUT", "/mcp"], ["GET", "/nada"]] as const) {
    const res = await fetch(`${base}${path}`, { method });
    assert.equal(res.status, 404, `${method} ${path}`);
    assert.match(res.headers.get("content-type") ?? "", /json/);
  }
});

test("GET y DELETE /mcp devuelven 405", async () => {
  for (const method of ["GET", "DELETE"]) {
    const res = await fetch(`${base}/mcp`, { method });
    assert.equal(res.status, 405);
    assert.equal(res.headers.get("allow"), "POST");
  }
});

test("/health responde ok con la API caída", async () => {
  const res = await fetch(`${base}/health`);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { status: "ok", api: "down" });
});

test("un Host no permitido da 403", async () => {
  const status = await new Promise<number>((resolve, reject) => {
    const req = request({ host: "127.0.0.1", port, path: "/health", headers: { host: "evil.example.com" } }, (res) => {
      res.resume();
      resolve(res.statusCode ?? 0);
    });
    req.on("error", reject);
    req.end();
  });
  assert.equal(status, 403);
});

test("initialize y tools/list con token válido", async () => {
  const init = await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } });
  assert.equal(init.body.result.serverInfo.name, "sae");
  assert.match(init.body.result.instructions, /Sólo lectura/);
  const list = await rpc("tools/list", {}, 2);
  const names: string[] = list.body.result.tools.map((t: { name: string }) => t.name);
  assert.equal(names.length, 21);
  assert.ok(names.includes("sae_tablero") && names.includes("sae_get") && names.includes("sae_vacaciones_empleado"));
  assert.ok(names.every((n) => n.startsWith("sae_")));
  for (const tool of list.body.result.tools) assert.equal(tool.annotations.readOnlyHint, true, tool.name);
});
