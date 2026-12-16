import assert from "node:assert/strict";
import { lstat, mkdir, mkdtemp, readFile, readdir, rm, stat, symlink, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, test } from "node:test";
import { FileTooLargeError, ApiError, createApiClient } from "../src/api/client.ts";
import { parseContentDisposition } from "../src/api/content-disposition.ts";
import { SaeSession } from "../src/auth/sae-session.ts";
import { downloadModeOf, parseClients, sha256Hex, validateClientsForConfig } from "../src/auth/clients.ts";
import { loadConfig } from "../src/config.ts";
import { cleanupIntervalMs, createCleanup } from "../src/downloads/cleanup.ts";
import { LinkRegistry } from "../src/downloads/links.ts";
import { extensionForMime, safeFileName, safeSegment } from "../src/downloads/names.ts";
import { RateLimiter } from "../src/downloads/rate-limit.ts";
import { DownloadStore, DownloadStoreError } from "../src/downloads/store.ts";
import { errorMessage } from "../src/tools/common.ts";
import { API, json, makeClient, mockFetch } from "./helpers.ts";

const tmpDirs: string[] = [];
let restore: (() => void) | undefined;
afterEach(async () => {
  restore?.();
  restore = undefined;
  while (tmpDirs.length) await rm(tmpDirs.pop()!, { recursive: true, force: true });
});
async function tmp(): Promise<string> {
  const d = await mkdtemp(join(tmpdir(), "sae-mcp-test-"));
  tmpDirs.push(d);
  return d;
}

test("nombres seguros: traversal, unicode, largo, extensión", () => {
  assert.equal(safeFileName("../../etc/passwd"), "passwd");
  assert.equal(safeFileName("..\\..\\windows\\system32\\cmd.exe"), "cmd.exe");
  assert.equal(safeFileName("/abs/olute/Informe Anual.PDF"), "informe-anual.pdf");
  assert.equal(safeFileName("Pérez Ñandú – Vacaciones 2026.pdf"), "perez-nandu-vacaciones-2026.pdf");
  assert.equal(safeFileName("日本語.pdf"), "archivo.pdf");
  assert.equal(safeFileName(""), "archivo");
  assert.equal(safeFileName(undefined, "documento"), "documento");
  assert.equal(safeFileName("..."), "archivo");
  assert.equal(safeFileName(".htaccess"), "htaccess");
  assert.ok(!safeFileName("a..b..c.txt").includes(".."));
  const long = safeFileName(`${"x".repeat(300)}.xlsx`);
  assert.ok(long.length <= 100);
  assert.ok(long.endsWith(".xlsx"));
  for (const evil of ["a/b", "a\\b", "..", "a\0b", "con:aux", "<script>.html", "a b%2e%2e%2fc"]) {
    const n = safeFileName(evil);
    assert.match(n, /^[a-z0-9][a-z0-9._-]*$/, evil);
    assert.ok(!n.includes("..") && !n.includes("/") && !n.includes("\\"));
  }
  assert.equal(safeSegment("Hermes/../Bot"), "hermes-bot");
  assert.equal(extensionForMime("application/pdf"), "pdf");
  assert.equal(extensionForMime("x/y"), "");
});

test("Content-Disposition: filename, filename*, comillas escapadas", () => {
  assert.equal(parseContentDisposition('attachment; filename="vacaciones_5.pdf"'), "vacaciones_5.pdf");
  assert.equal(parseContentDisposition("attachment; filename=vacaciones_5.pdf"), "vacaciones_5.pdf");
  assert.equal(parseContentDisposition("attachment; filename*=UTF-8''Informe%20a%C3%B1o.pdf"), "Informe año.pdf");
  assert.equal(parseContentDisposition("attachment; filename=\"fallback.pdf\"; filename*=UTF-8''real%20%E2%82%AC.pdf"), "real €.pdf");
  assert.equal(parseContentDisposition('attachment; filename="a\\"b.pdf"'), 'a"b.pdf');
  assert.equal(parseContentDisposition('attachment; filename="a;b.pdf"'), "a;b.pdf");
  assert.equal(parseContentDisposition("attachment; filename*=iso-8859-1''a%F1o.pdf"), "año.pdf");
  assert.equal(parseContentDisposition("inline"), undefined);
  assert.equal(parseContentDisposition(null), undefined);
  assert.equal(parseContentDisposition("attachment; filename*=UTF-8''%E0%A4%A"), undefined);
});

test("store: estructura cliente/aleatorio/nombre y permisos", async () => {
  const dir = await tmp();
  const store = new DownloadStore(dir);
  const a = await store.save("Hermes", Buffer.from("hola"), "../Vacaciones Pérez.pdf");
  const b = await store.save("Hermes", Buffer.from("chau"), "../Vacaciones Pérez.pdf");
  assert.match(a.relPath, /^hermes\/[0-9a-f]{32}\/vacaciones-perez\.pdf$/);
  assert.notEqual(a.relPath, b.relPath);
  assert.equal((await readFile(a.absPath)).toString(), "hola");
  assert.ok(a.absPath.startsWith(store.dir));
  if (process.platform !== "win32") {
    assert.equal((await stat(a.absPath)).mode & 0o777, 0o600);
    assert.equal((await stat(join(a.absPath, ".."))).mode & 0o777, 0o700);
  }
});

test("enlaces: un solo uso y vencimiento", () => {
  let now = 1_000_000;
  const links = new LinkRegistry(() => now);
  const { token, expiresAt } = links.create({ absPath: "/x/y.pdf", filename: "y.pdf", contentType: "application/pdf", client: "c" }, 60_000);
  assert.ok(/^[A-Za-z0-9_-]{43}$/.test(token), "32 bytes en base64url");
  assert.equal(expiresAt, now + 60_000);
  assert.equal(links.consume(token)?.filename, "y.pdf");
  assert.equal(links.consume(token), undefined, "ya usado");
  assert.equal(links.consume("desconocido"), undefined);

  const t2 = links.create({ absPath: "/x/z.pdf", filename: "z.pdf", contentType: "application/pdf", client: "c" }, 60_000).token;
  now += 60_001;
  assert.equal(links.consume(t2), undefined, "vencido");

  const t3 = links.create({ absPath: "/x/w.pdf", filename: "w.pdf", contentType: "x", client: "c" }, 1000).token;
  now += 2000;
  assert.deepEqual(links.purgeExpired(), ["/x/w.pdf"]);
  assert.equal(links.size, 0);
  assert.equal(links.consume(t3), undefined);
});

test("cleanup: borra archivos viejos y enlaces vencidos, deja lo reciente", async () => {
  const dir = await tmp();
  const store = new DownloadStore(dir);
  const links = new LinkRegistry();
  const old = await store.save("c", Buffer.from("1"), "viejo.pdf");
  const fresh = await store.save("c", Buffer.from("2"), "nuevo.pdf");
  const past = new Date(Date.now() - 60 * 60 * 1000);
  await utimes(join(old.absPath, ".."), past, past);
  const cleanup = createCleanup({ dir: store.dir, ttlMs: 15 * 60 * 1000, links });
  assert.equal(await cleanup.runOnce(), 1);
  await assert.rejects(stat(old.absPath));
  assert.equal((await readFile(fresh.absPath)).toString(), "2");

  // un enlace vencido borra su archivo
  const exp = await store.save("c", Buffer.from("3"), "vencido.pdf");
  links.create({ absPath: exp.absPath, filename: "vencido.pdf", contentType: "x", client: "c" }, -1);
  await cleanup.runOnce();
  await assert.rejects(stat(exp.absPath));
  assert.equal((await readdir(join(dir, "c"))).length, 1);
  // inicio y parada del timer no dejan el proceso colgado (unref)
  cleanup.start();
  cleanup.stop();
  await createCleanup({ dir: join(dir, "no-existe"), ttlMs: 1, links }).runOnce();
});

function bodyOf(chunks: Uint8Array[]): ReadableStream<Uint8Array> {
  return new ReadableStream({
    start(c) {
      for (const ch of chunks) c.enqueue(ch);
      c.close();
    },
  });
}

function binaryApi(handler: (url: string) => Response) {
  const m = mockFetch(async (url) => (url.endsWith("/auth/login") ? json({ accessToken: "t" }) : handler(url)));
  restore = m.restore;
  return { api: createApiClient(API, new SaeSession(makeClient(), API)), calls: m.calls };
}

test("getBinary: bytes, tipo y nombre del Content-Disposition", async () => {
  const { api, calls } = binaryApi(
    () => new Response(Buffer.from("PDF!"), { headers: { "content-type": "application/pdf; charset=binary", "content-disposition": "attachment; filename*=UTF-8''a%C3%B1o.pdf" } }),
  );
  const r = await api.getBinary("/api/x/1/pdf", { query: { from: "2026-01-01", to: undefined }, maxMb: 1 });
  assert.equal(r.bytes.toString(), "PDF!");
  assert.equal(r.contentType, "application/pdf");
  assert.equal(r.filename, "año.pdf");
  assert.equal(calls.at(-1), "http://api.test/api/x/1/pdf?from=2026-01-01");
});

test("getBinary: tope por Content-Length y por stream", async () => {
  const mb = 1024 * 1024;
  const declared = binaryApi(() => new Response("x", { headers: { "content-length": String(2 * mb) } }));
  await assert.rejects(declared.api.getBinary("/api/f", { maxMb: 1 }), (e: unknown) => e instanceof FileTooLargeError && e.message === "El archivo supera el límite de 1 MB");
  restore?.();

  // sin Content-Length (o mentiroso): se corta al leer
  const streamed = binaryApi(() => new Response(bodyOf([new Uint8Array(mb), new Uint8Array(mb)])));
  await assert.rejects(streamed.api.getBinary("/api/f", { maxMb: 1 }), FileTooLargeError);
  restore?.();

  const ok = binaryApi(() => new Response(bodyOf([new Uint8Array(mb)])));
  assert.equal((await ok.api.getBinary("/api/f", { maxMb: 1 })).bytes.length, mb);
  assert.match(errorMessage(new FileTooLargeError(20)).text, /^El archivo supera el límite de 20 MB/);
});

test("getBinary: errores de la API (403) y reintento tras 401", async () => {
  const forbidden = binaryApi(() => json({ message: "Forbidden resource" }, 403));
  await assert.rejects(forbidden.api.getBinary("/api/f", { maxMb: 1 }), (e: unknown) => e instanceof ApiError && e.status === 403 && /Forbidden/.test(e.message));
  restore?.();

  let hits = 0;
  const retry = binaryApi(() => (++hits === 1 ? json({}, 401) : new Response("ok")));
  assert.equal((await retry.api.getBinary("/api/f", { maxMb: 1 })).bytes.toString(), "ok");
  assert.equal(hits, 2);
});

test("limitador: ventana deslizante, aislamiento por cliente y Retry-After", () => {
  let now = 0;
  const rl = new RateLimiter(3, 60_000, () => now);
  assert.deepEqual(rl.consume("a"), { ok: true });
  now = 10_000;
  assert.deepEqual(rl.consume("a", 2), { ok: true });
  assert.deepEqual(rl.consume("a"), { ok: false, tooBig: false, retryAfterSeconds: 50 }, "el primero (t=0) vence en 50 s");
  // un lote de 2: hace falta que venzan 2 (t=0 y t=10 s): espera hasta t=70 s
  assert.deepEqual(rl.consume("a", 2), { ok: false, tooBig: false, retryAfterSeconds: 60 });
  assert.deepEqual(rl.consume("b"), { ok: true }, "otro cliente no se ve afectado");
  now = 30_000;
  assert.equal(rl.consume("a").ok, false);
  now = 60_001;
  assert.deepEqual(rl.consume("a"), { ok: true }, "se liberó el primero");
  assert.deepEqual(rl.consume("a", 0), { ok: true });
});

test("limitador: un lote mayor al límite nunca cabe", () => {
  const rl = new RateLimiter(3);
  assert.deepEqual(rl.consume("a", 4), { ok: false, tooBig: true });
  assert.deepEqual(rl.consume("a", 3), { ok: true });
});

test("config: variables de descargas, URL pública y límite", () => {
  const base = { SAE_API_URL: "http://localhost:3305/api" };
  const c = loadConfig(base);
  assert.equal(c.SAE_DOWNLOAD_DIR, "./tmp/downloads");
  assert.equal(c.SAE_DOWNLOAD_MODE, "link");
  assert.equal(c.SAE_DOWNLOAD_TTL_MIN, 15);
  assert.equal(c.SAE_DOWNLOAD_MAX_MB, 20);
  assert.equal(c.MCP_RATE_LIMIT_PER_MIN, 60);
  assert.equal(c.SAE_PUBLIC_URL, "http://localhost:8765");
  assert.equal(loadConfig({ ...base, MCP_PORT: "9000" }).SAE_PUBLIC_URL, "http://localhost:9000");
  assert.equal(loadConfig({ ...base, SAE_PUBLIC_URL: "https://mcp.example.com/", MCP_ALLOWED_HOSTS: "mcp.example.com" }).SAE_PUBLIC_URL, "https://mcp.example.com");
  for (const bad of ["ftp://x.com", "http://x.com/ruta", "no es url", "http://x.com?a=1"]) {
    assert.throws(() => loadConfig({ ...base, SAE_PUBLIC_URL: bad }), /SAE_PUBLIC_URL/, bad);
  }
  assert.throws(() => loadConfig({ ...base, SAE_DOWNLOAD_FILE_MODE: "777" }), /SAE_DOWNLOAD_FILE_MODE/);
  assert.throws(() => loadConfig({ ...base, SAE_DOWNLOAD_DIR_MODE: "777" }), /SAE_DOWNLOAD_DIR_MODE/);
  assert.equal(loadConfig({ ...base, SAE_DOWNLOAD_FILE_MODE: "640", SAE_DOWNLOAD_DIR_MODE: "750" }).SAE_DOWNLOAD_DIR_MODE, "750");
  assert.equal(c.SAE_DOWNLOAD_FILE_MODE, "600");
  assert.equal(c.SAE_DOWNLOAD_DIR_MODE, "700");
  assert.throws(() => loadConfig({ ...base, SAE_DOWNLOAD_MODE: "otro" }), /SAE_DOWNLOAD_MODE/);
  assert.throws(() => loadConfig({ ...base, SAE_DOWNLOAD_TTL_MIN: "0" }), /SAE_DOWNLOAD_TTL_MIN/);
  assert.throws(() => loadConfig({ ...base, MCP_RATE_LIMIT_PER_MIN: "0" }), /MCP_RATE_LIMIT_PER_MIN/);
});

test("clientes: modo path sin downloadPathPrefix falla (propio o heredado)", () => {
  const entry = (extra: object) => ({ name: "c", tokenSha256: sha256Hex("t"), saeEmail: "a@b.c", saePassword: "x", ...extra });
  assert.throws(() => parseClients(JSON.stringify([entry({ downloadMode: "path" })])), /downloadPathPrefix/);
  assert.throws(() => parseClients(JSON.stringify([entry({ downloadMode: "path", downloadPathPrefix: "  " })])), /downloadPathPrefix/);
  const ok = parseClients(JSON.stringify([entry({ downloadMode: "path", downloadPathPrefix: "/opt/data" })]));
  assert.doesNotThrow(() => validateClientsForConfig(ok, "link"));
  const plain = parseClients(JSON.stringify([entry({})]));
  assert.equal(downloadModeOf(plain[0]!, "link"), "link");
  assert.doesNotThrow(() => validateClientsForConfig(plain, "link"));
  assert.throws(() => validateClientsForConfig(plain, "path"), /modo "path" sin downloadPathPrefix: c/);
  const linkOverride = parseClients(JSON.stringify([entry({ downloadMode: "link" })]));
  assert.doesNotThrow(() => validateClientsForConfig(linkOverride, "path"));
});

test("config: el host de SAE_PUBLIC_URL tiene que pasar la validación de Host", () => {
  const base = { SAE_API_URL: "http://localhost:3305/api" };
  // sin lista y con MCP_HOST loopback: sólo localhost
  assert.throws(() => loadConfig({ ...base, SAE_PUBLIC_URL: "http://sae-mcp:8765" }), /SAE_PUBLIC_URL[\s\S]*sae-mcp[\s\S]*MCP_ALLOWED_HOSTS/);
  assert.doesNotThrow(() => loadConfig({ ...base, SAE_PUBLIC_URL: "http://127.0.0.1:8765" }));
  assert.doesNotThrow(() => loadConfig({ ...base, SAE_PUBLIC_URL: "http://localhost:9999" }));
  // con lista: tiene que figurar (sin distinguir mayúsculas)
  const docker = { ...base, MCP_HOST: "0.0.0.0", MCP_ALLOWED_HOSTS: "sae-mcp,localhost" };
  assert.doesNotThrow(() => loadConfig({ ...docker, SAE_PUBLIC_URL: "http://SAE-MCP:8765" }));
  assert.throws(() => loadConfig({ ...docker, SAE_PUBLIC_URL: "http://10.0.0.5:8765" }), /10\.0\.0\.5[\s\S]*no está en MCP_ALLOWED_HOSTS/);
  assert.throws(() => loadConfig({ ...docker, SAE_PUBLIC_URL: "http://localhost:8765/x" }), /sin ruta/);
});

test("clientes: downloadPathPrefix se normaliza y debe ser absoluto", () => {
  const entry = (p: string) => ({ name: "c", tokenSha256: sha256Hex("t"), saeEmail: "a@b.c", saePassword: "x", downloadMode: "path", downloadPathPrefix: p });
  assert.equal(parseClients(JSON.stringify([entry("  /opt/data/downloads/sae//  ")]))[0]?.downloadPathPrefix, "/opt/data/downloads/sae");
  assert.equal(parseClients(JSON.stringify([entry("/opt\\data\\sae\\")]))[0]?.downloadPathPrefix, "/opt/data/sae");
  for (const bad of ["opt/data", "C:\\data", "./relativa", "/", "   "]) {
    assert.throws(() => parseClients(JSON.stringify([entry(bad)])), /downloadPathPrefix/, bad);
  }
});

test("store: modos configurables en archivos y carpetas (también con umask restrictivo)", async () => {
  if (process.platform === "win32") return;
  const dir = await tmp();
  const old = process.umask(0o077);
  try {
    const store = new DownloadStore(dir, { file: 0o644, dir: 0o755 });
    const f = await store.save("hermes", Buffer.from("x"), "a.pdf");
    assert.equal((await stat(f.absPath)).mode & 0o777, 0o644);
    assert.equal((await stat(join(f.absPath, ".."))).mode & 0o777, 0o755);
    assert.equal((await stat(join(f.absPath, "..", ".."))).mode & 0o777, 0o755);
  } finally {
    process.umask(old);
  }
});

test("store: si falla la escritura, borra lo creado y lanza DownloadStoreError", async () => {
  const dir = await tmp();
  const file = join(dir, "es-un-archivo");
  await (await import("node:fs/promises")).writeFile(file, "x");
  const store = new DownloadStore(file); // el "directorio" base es un archivo: mkdir falla
  await assert.rejects(store.save("c", Buffer.from("x"), "a.pdf"), DownloadStoreError);
  assert.match(errorMessage(new DownloadStoreError(new Error("ENOSPC"))).text, /No se pudo guardar el archivo en el servidor MCP \(sin espacio o sin permisos\)/);
});

test("cleanup: sólo borra lo que creó el store (cliente seguro / 32 hex / carpeta real)", async () => {
  const dir = await tmp();
  const links = new LinkRegistry();
  const past = new Date(Date.now() - 60 * 60 * 1000);
  const mk = async (...parts: string[]) => {
    const p = join(dir, ...parts);
    await mkdir(p, { recursive: true });
    await writeFile(join(p, "f.txt"), "x");
    await utimes(p, past, past);
    return p;
  };
  const hex = "a".repeat(32);
  const mine = await mk("hermes", hex); // viejo y del store: se borra
  const foreignClient = await mk("Mis Cosas", hex); // cliente que no es un segmento seguro
  const foreignSub = await mk("hermes", "backup-importante"); // segundo nivel que no es 32 hex
  const upper = await mk("hermes", "C".repeat(32)); // hex en mayúsculas: no es del store
  const loose = join(dir, "suelto.txt");
  await writeFile(loose, "x");
  // un enlace simbólico a una carpeta ajena: no se sigue
  const outside = await tmp();
  await writeFile(join(outside, "intocable.txt"), "x");
  await utimes(outside, past, past);
  let linked = false;
  try {
    await symlink(outside, join(dir, "hermes", "b".repeat(32)), "dir");
    await symlink(outside, join(dir, "enlace"), "dir");
    linked = true;
  } catch {
    // sin permisos para crear enlaces (Windows): se omite esta parte
  }
  const cleanup = createCleanup({ dir, ttlMs: 15 * 60 * 1000, links });
  await cleanup.runOnce();
  await assert.rejects(stat(mine), "el del store y viejo se borra");
  for (const kept of [foreignClient, foreignSub, upper, loose]) await stat(kept);
  if (linked) {
    assert.equal((await readdir(outside)).includes("intocable.txt"), true, "no sigue enlaces simbólicos");
    await lstat(join(dir, "enlace"));
  }
});

test("cleanup: el intervalo es min(10 min, TTL/2) con piso de 1 min", () => {
  assert.equal(cleanupIntervalMs(60 * 60 * 1000), 10 * 60 * 1000);
  assert.equal(cleanupIntervalMs(15 * 60 * 1000), 7.5 * 60 * 1000);
  assert.equal(cleanupIntervalMs(4 * 60 * 1000), 2 * 60 * 1000);
  assert.equal(cleanupIntervalMs(60 * 1000), 60 * 1000);
});
