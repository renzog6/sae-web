import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdtemp, rm, stat } from "node:fs/promises";
import { get as httpGet, request, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, mock, test } from "node:test";
import { createApp } from "../src/app.ts";
import { parseClients, sha256Hex } from "../src/auth/clients.ts";
import { loadConfig } from "../src/config.ts";
import { createDownloads } from "../src/downloads/index.ts";

const TOKEN_A = "token-a-rate";
const TOKEN_B = "token-b-rate";
const clients = parseClients(
  JSON.stringify(
    [["a", TOKEN_A], ["b", TOKEN_B]].map(([name, tok]) => ({ name, tokenSha256: sha256Hex(tok!), saeEmail: `${name}@x.com`, saePassword: "pw" })),
  ),
);

let dir: string;
let server: Server;
let base: string;
let downloads: ReturnType<typeof createDownloads>;

before(async () => {
  dir = await mkdtemp(join(tmpdir(), "sae-mcp-app-"));
  const config = loadConfig({ SAE_API_URL: "http://127.0.0.1:1/api", SAE_DOWNLOAD_DIR: dir, MCP_RATE_LIMIT_PER_MIN: "2", MCP_ALLOWED_HOSTS: "localhost,127.0.0.1" });
  downloads = createDownloads(config);
  server = createApp(config, clients, downloads).listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(async () => {
  await new Promise((r) => server.close(r));
  await rm(dir, { recursive: true, force: true });
});

async function makeLink(ttlMs = 60_000, name = "informe año.pdf") {
  const saved = await downloads.store.save("a", Buffer.from("%PDF contenido"), name);
  const { token } = downloads.links.create({ absPath: saved.absPath, filename: saved.name, contentType: "application/pdf", client: "a" }, ttlMs);
  return { token, saved };
}

test("GET /files/:token: 200 con cabeceras, y después 404 (un solo uso); el archivo se borra", async () => {
  const log = mock.method(console, "log", () => undefined);
  try {
    const { token, saved } = await makeLink();
    const res = await fetch(`${base}/files/${token}`);
    assert.equal(res.status, 200);
    assert.equal(await res.text(), "%PDF contenido");
    assert.equal(res.headers.get("content-type"), "application/pdf");
    assert.equal(res.headers.get("cache-control"), "no-store");
    assert.match(res.headers.get("content-disposition")!, /^attachment; filename="informe-ano\.pdf"; filename\*=UTF-8''informe-ano\.pdf$/);
    assert.equal(res.headers.get("content-length"), "14");
    await new Promise((r) => setTimeout(r, 50));
    await assert.rejects(stat(saved.absPath), "el archivo se borró tras la descarga");

    const again = await fetch(`${base}/files/${token}`);
    assert.equal(again.status, 404);
    assert.match(again.headers.get("content-type") ?? "", /json/);

    const lines = log.mock.calls.map((c) => String(c.arguments[0]));
    assert.ok(lines.some((l) => l.includes('"event":"download"') && l.includes('"client":"a"') && l.includes('"status":200')));
    assert.ok(!lines.some((l) => l.includes(token)), "el token no se loguea");
  } finally {
    log.mock.restore();
  }
});

test("GET /files/:token: desconocido o vencido → 404 JSON", async () => {
  const unknown = await fetch(`${base}/files/inexistente`);
  assert.equal(unknown.status, 404);
  assert.match(unknown.headers.get("content-type") ?? "", /json/);
  assert.ok(((await unknown.json()) as { error: string }).error);
  const { token } = await makeLink(-1);
  assert.equal((await fetch(`${base}/files/${token}`)).status, 404);
});

test("GET /files/:token: sin Bearer (el token es la credencial)", async () => {
  const { token } = await makeLink();
  const res = await fetch(`${base}/files/${token}`, { headers: {} });
  assert.equal(res.status, 200);
  await res.arrayBuffer();
});

const HEADERS = { "content-type": "application/json", accept: "application/json, text/event-stream" };
const toolCall = (id: number) => ({ jsonrpc: "2.0", id, method: "tools/call", params: { name: "sae_tablero", arguments: {} } });
const post = (token: string, body: unknown) => fetch(`${base}/mcp`, { method: "POST", headers: { ...HEADERS, authorization: `Bearer ${token}` }, body: JSON.stringify(body) });

test("límite por cliente: 429 JSON-RPC tras N tools/call, sin afectar a otro cliente; initialize no cuenta", async () => {
  const log = mock.method(console, "log", () => undefined);
  try {
    for (let i = 0; i < 3; i++) {
      const init = await post(TOKEN_A, { jsonrpc: "2.0", id: 100 + i, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } } });
      assert.equal(init.status, 200);
      await init.text();
    }
    for (const id of [1, 2]) {
      const ok = await post(TOKEN_A, toolCall(id));
      assert.equal(ok.status, 200, "dentro del límite");
      await ok.text();
    }
    const limited = await post(TOKEN_A, toolCall(3));
    assert.equal(limited.status, 429);
    assert.ok(Number(limited.headers.get("retry-after")) >= 1);
    const body = (await limited.json()) as { jsonrpc: string; id: number; error: { message: string } };
    assert.equal(body.jsonrpc, "2.0");
    assert.equal(body.id, 3);
    assert.equal(body.error.message, "Demasiadas llamadas; esperá un momento");

    const other = await post(TOKEN_B, toolCall(1));
    assert.equal(other.status, 200, "el otro cliente sigue pudiendo");
    await other.text();

    const lines = log.mock.calls.map((c) => String(c.arguments[0]));
    assert.ok(lines.some((l) => l.includes('"event":"rate_limited"') && l.includes('"client":"a"')));
    assert.ok(!lines.some((l) => l.includes(TOKEN_A)));
  } finally {
    log.mock.restore();
  }
});

test("HEAD /files/:token no consume el enlace", async () => {
  const { token } = await makeLink();
  const head = await fetch(`${base}/files/${token}`, { method: "HEAD" });
  assert.equal(head.status, 405);
  assert.equal(head.headers.get("allow"), "GET");
  const get = await fetch(`${base}/files/${token}`);
  assert.equal(get.status, 200, "el enlace sigue vivo tras el HEAD");
  await get.arrayBuffer();
});

test("dos GET simultáneos al mismo enlace: uno 200 y otro 404", async () => {
  const { token } = await makeLink();
  const [a, b] = await Promise.all([fetch(`${base}/files/${token}`), fetch(`${base}/files/${token}`)]);
  assert.deepEqual([a.status, b.status].sort(), [200, 404]);
  await Promise.all([a.arrayBuffer(), b.arrayBuffer()]);
});

test("el token no aparece en console.log ni en console.error", async () => {
  const log = mock.method(console, "log", () => undefined);
  const err = mock.method(console, "error", () => undefined);
  try {
    const { token } = await makeLink();
    await (await fetch(`${base}/files/${token}`)).arrayBuffer();
    await (await fetch(`${base}/files/${token}`)).arrayBuffer();
    const all = [...log.mock.calls, ...err.mock.calls].map((c) => c.arguments.map(String).join(" "));
    assert.ok(all.length > 0);
    assert.ok(!all.some((l) => l.includes(token)));
  } finally {
    log.mock.restore();
    err.mock.restore();
  }
});

test("un Host no permitido en /files da 403 y no consume el enlace", async () => {
  const { token } = await makeLink();
  const status = await new Promise<number>((resolve, reject) => {
    const req = request({ host: "127.0.0.1", port: Number(new URL(base).port), path: `/files/${token}`, headers: { host: "evil.example.com" } }, (res) => {
      res.resume();
      resolve(res.statusCode ?? 0);
    });
    req.on("error", reject);
    req.end();
  });
  assert.equal(status, 403);
  const ok = await fetch(`${base}/files/${token}`);
  assert.equal(ok.status, 200);
  await ok.arrayBuffer();
});

test("si el archivo desapareció antes de abrirlo: 404 JSON", async () => {
  const { token, saved } = await makeLink();
  await rm(saved.absPath);
  const res = await fetch(`${base}/files/${token}`);
  assert.equal(res.status, 404);
  assert.match(res.headers.get("content-type") ?? "", /json/);
});

test("descarga abortada por el cliente: el archivo se borra igual", async () => {
  const saved = await downloads.store.save("a", Buffer.alloc(40 * 1024 * 1024, 1), "grande.bin");
  const { token } = downloads.links.create({ absPath: saved.absPath, filename: saved.name, contentType: "application/octet-stream", client: "a" }, 60_000);
  const log = mock.method(console, "log", () => undefined);
  try {
    await new Promise<void>((resolve, reject) => {
      const req = httpGet(`${base}/files/${token}`, (res) => {
        res.once("data", () => {
          req.destroy();
          resolve();
        });
      });
      req.on("error", () => resolve());
      setTimeout(() => reject(new Error("sin datos")), 5000).unref();
    });
    for (let i = 0; i < 50; i++) {
      if (!existsSync(saved.absPath)) break;
      await new Promise((r) => setTimeout(r, 100));
    }
    assert.equal(existsSync(saved.absPath), false);
    assert.equal((await fetch(`${base}/files/${token}`)).status, 404, "y el enlace ya no sirve");
  } finally {
    log.mock.restore();
  }
});

test("lotes: varios tools/call cuentan por separado; Retry-After correcto; lote enorme → otro mensaje sin Retry-After; id nulo en lotes", async () => {
  const config = loadConfig({ SAE_API_URL: "http://127.0.0.1:1/api", SAE_DOWNLOAD_DIR: dir, MCP_RATE_LIMIT_PER_MIN: "3", MCP_ALLOWED_HOSTS: "localhost,127.0.0.1" });
  const batchClients = parseClients(JSON.stringify([{ name: "lotes", tokenSha256: sha256Hex("tok-lotes"), saeEmail: "l@x.com", saePassword: "pw" }]));
  const srv = createApp(config, batchClients, createDownloads(config)).listen(0, "127.0.0.1");
  await new Promise((r) => srv.once("listening", r));
  const url = `http://127.0.0.1:${(srv.address() as AddressInfo).port}/mcp`;
  const send = (body: unknown) => fetch(url, { method: "POST", headers: { ...HEADERS, authorization: "Bearer tok-lotes" }, body: JSON.stringify(body) });
  const log = mock.method(console, "log", () => undefined);
  try {
    const big = await send([toolCall(1), toolCall(2), toolCall(3), toolCall(4)]);
    assert.equal(big.status, 429);
    assert.equal(big.headers.get("retry-after"), null);
    const bigBody = (await big.json()) as { error: { message: string }; id: unknown };
    assert.equal(bigBody.error.message, "El lote supera el límite de 3 llamadas por minuto");
    assert.equal(bigBody.id, null, "en lotes el id es null");

    const two = await send([toolCall(1), toolCall(2), { jsonrpc: "2.0", method: "tools/list", id: 9 }]);
    assert.equal(two.status, 200, "tools/list no cuenta");
    await two.text();

    const over = await send([toolCall(5), toolCall(6)]);
    assert.equal(over.status, 429);
    const retry = Number(over.headers.get("retry-after"));
    assert.ok(retry >= 55 && retry <= 60, `Retry-After ${retry}`);
    assert.equal(((await over.json()) as { error: { message: string } }).error.message, "Demasiadas llamadas; esperá un momento");

    const single = await send(toolCall(77));
    assert.equal(single.status, 200, "queda 1 de cupo");
    await single.text();
    const last = await send(toolCall(78));
    assert.equal(last.status, 429);
    assert.equal(((await last.json()) as { id: number }).id, 78, "pedido simple: se devuelve su id");
  } finally {
    log.mock.restore();
    await new Promise((r) => srv.close(r));
  }
});
