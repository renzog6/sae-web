import assert from "node:assert/strict";
import { chmod, mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, test } from "node:test";
import type { McpServer } from "@modelcontextprotocol/server";
import { createApiClient } from "../src/api/client.ts";
import { sha256Hex, type McpClient } from "../src/auth/clients.ts";
import { SaeSession } from "../src/auth/sae-session.ts";
import { loadConfig } from "../src/config.ts";
import { createDownloads } from "../src/downloads/index.ts";
import { registerDescargas, todayAr } from "../src/tools/descargas.ts";
import { API, json, mockFetch } from "./helpers.ts";

type Cb = (args: unknown) => Promise<{ isError?: boolean; content: { text: string }[] }>;
const tmpDirs: string[] = [];
let restore: (() => void) | undefined;
afterEach(async () => {
  restore?.();
  while (tmpDirs.length) await rm(tmpDirs.pop()!, { recursive: true, force: true });
});

function pdf(name: string, extra: Record<string, string> = {}) {
  return new Response(Buffer.from("%PDF-1.4 test"), {
    headers: { "content-type": "application/pdf", "content-disposition": `attachment; filename="${name}"`, ...extra },
  });
}

async function setup(routes: (u: URL) => Response, clientExtra: Partial<McpClient> = {}, env: Record<string, string> = {}) {
  const dir = await mkdtemp(join(tmpdir(), "sae-mcp-dl-"));
  tmpDirs.push(dir);
  const config = loadConfig({ SAE_API_URL: API, SAE_DOWNLOAD_DIR: dir, SAE_PUBLIC_URL: "http://mcp.test:8765", MCP_ALLOWED_HOSTS: "mcp.test,localhost", ...env });
  const client: McpClient = { name: "Hermes", tokenSha256: sha256Hex("t"), saeEmail: "h@x.com", saePassword: "pw", ...clientExtra };
  const m = mockFetch(async (url) => (url.endsWith("/auth/login") ? json({ accessToken: "t" }) : routes(new URL(url))));
  restore = m.restore;
  const downloads = createDownloads(config);
  const api = createApiClient(API, new SaeSession(client, API));
  const tools = new Map<string, Cb>();
  const fake = { registerTool: (name: string, _cfg: unknown, cb: Cb) => void tools.set(name, cb) } as unknown as McpServer;
  registerDescargas(fake, api, { clientName: client.name, maxChars: 50_000 }, { client, config, downloads });
  const call = async (name: string, args: unknown) => {
    const res = await tools.get(name)!(args);
    const text = res.content[0]!.text;
    return { isError: res.isError === true, text, json: () => JSON.parse(text) };
  };
  return { call, calls: m.calls, dir, downloads, tools };
}

test("cuatro herramientas de descarga, todas de sólo lectura", async () => {
  const { tools } = await setup(() => pdf("x.pdf"));
  assert.deepEqual([...tools.keys()].sort(), ["sae_comprobante_movimiento", "sae_descargar_documento", "sae_descargar_vacaciones_pdf", "sae_exportar"]);
});

test("vacaciones: modo link, nombre con apellido, nombre y año; sin datos personales en el resto", async () => {
  const { call, dir } = await setup((u) => {
    if (u.pathname.endsWith("/pdf")) return pdf("vacaciones_7.pdf");
    if (u.pathname === "/api/employee-vacations/7") return json({ data: { id: 7, employeeId: 3, year: 2026, startDate: "2026-02-01T00:00:00.000Z", employee: { bankCbu: "999" } } });
    if (u.pathname === "/api/employees/3") return json({ data: { id: 3, bankCbu: "999", person: { firstName: "Juan", lastName: "Pérez", dni: "123" } } });
    return json({}, 404);
  });
  const r = await call("sae_descargar_vacaciones_pdf", { vacacionId: 7 });
  assert.equal(r.isError, false);
  const out = r.json();
  assert.equal(out.nombre, "vacaciones-perez-juan-2026.pdf");
  assert.equal(out.tipo, "application/pdf");
  assert.equal(out.tamanoBytes, 13);
  assert.match(out.url, /^http:\/\/mcp\.test:8765\/files\/[A-Za-z0-9_-]{43}$/);
  assert.equal(out.ruta, undefined);
  assert.ok(Date.parse(out.venceEn) > Date.now());
  assert.match(out.aviso, /un solo uso, vence en 15 min/);
  assert.ok(!/999|123|bankCbu/.test(r.text));
  assert.ok(dir.length > 0);
});

test("vacaciones: si falla el nombre, vacaciones-<id>.pdf; si falla el PDF, error", async () => {
  const a = await setup((u) => (u.pathname.endsWith("/pdf") ? pdf("x.pdf") : json({}, 404)));
  assert.equal((await a.call("sae_descargar_vacaciones_pdf", { vacacionId: 9 })).json().nombre, "vacaciones-9.pdf");
  restore?.();
  const b = await setup(() => json({ message: "not found" }, 404));
  const r = await b.call("sae_descargar_vacaciones_pdf", { vacacionId: 9 });
  assert.equal(r.isError, true);
  assert.match(r.text, /No se encontró/);
});

test("modo path: ruta = prefijo + ruta relativa con barras, sin url", async () => {
  const { call, dir } = await setup(() => pdf("recibo.pdf"), { downloadMode: "path", downloadPathPrefix: "/opt/data/downloads/sae/" });
  const out = (await call("sae_descargar_documento", { archivoId: 12 })).json();
  assert.equal(out.url, undefined);
  assert.match(out.ruta, /^\/opt\/data\/downloads\/sae\/hermes\/[0-9a-f]{32}\/documento-12-recibo\.pdf$/);
  assert.equal(out.nombre, "documento-12-recibo.pdf");
  assert.match(out.aviso, /^El archivo está en \/opt\/data/);
  const rel = out.ruta.replace("/opt/data/downloads/sae/", "");
  assert.equal((await readFile(join(dir, ...rel.split("/")))).toString(), "%PDF-1.4 test");
});

test("el modo por defecto del servidor se aplica si el cliente no define uno", async () => {
  const { call } = await setup(() => pdf("a.pdf"), { downloadPathPrefix: "/mnt/x" }, { SAE_DOWNLOAD_MODE: "path" });
  assert.match((await call("sae_descargar_documento", { archivoId: 1 })).json().ruta, /^\/mnt\/x\/hermes\//);
});

test("documento: 404 es inexistente; 403 es archivo de otra empresa (así responde ServerFilesService)", async () => {
  const nf = await setup(() => json({ message: "nope" }, 404));
  const r404 = await nf.call("sae_descargar_documento", { archivoId: 5 });
  assert.equal(r404.isError, true);
  assert.match(r404.text, /documento 5 no existe o fue borrado/);
  restore?.();
  const fb = await setup(() => json({ message: "nope" }, 403));
  const r403 = await fb.call("sae_descargar_documento", { archivoId: 5 });
  assert.equal(r403.isError, true);
  assert.match(r403.text, /documento 5 es de otra empresa[\s\S]*sólo ve los archivos de su empresa[\s\S]*no intentes rodearlo/i);
  assert.doesNotMatch(r403.text, /no existe/);
});

test("documento: nombre desde el backend (filename*) y extensión por MIME si no hay nombre", async () => {
  const a = await setup(() => new Response("x", { headers: { "content-type": "application/pdf", "content-disposition": "attachment; filename*=UTF-8''P%C3%B3liza%20Seguro.pdf" } }));
  assert.equal((await a.call("sae_descargar_documento", { archivoId: 3 })).json().nombre, "documento-3-poliza-seguro.pdf");
  restore?.();
  const b = await setup(() => new Response("x", { headers: { "content-type": "image/png" } }));
  assert.equal((await b.call("sae_descargar_documento", { archivoId: 4 })).json().nombre, "documento-4-archivo.png");
});

test("tope de tamaño: error en español", async () => {
  const { call } = await setup(() => new Response("x", { headers: { "content-length": String(30 * 1024 * 1024) } }), {}, { SAE_DOWNLOAD_MAX_MB: "5" });
  const r = await call("sae_descargar_documento", { archivoId: 1 });
  assert.equal(r.isError, true);
  assert.match(r.text, /El archivo supera el límite de 5 MB/);
});

test("exportar: ruta y filtros reales de cada reporte", async () => {
  const xlsx = () => new Response("xlsx", { headers: { "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" } });
  const { call, calls } = await setup(xlsx);
  const hoy = todayAr();
  const last = () => new URL(calls.at(-1)!);

  const vida = (await call("sae_exportar", { reporte: "neumaticos-vida-util", marca: "Pirelli" })).json();
  assert.equal(last().pathname, "/api/tires/reports/export/average-life");
  assert.equal(last().searchParams.get("brand"), "Pirelli");
  assert.equal(vida.nombre, `neumaticos-vida-util-${hoy}.xlsx`);

  await call("sae_exportar", { reporte: "neumaticos-costo-km" });
  assert.equal(last().pathname, "/api/tires/reports/export/cost-per-km");
  assert.equal(last().searchParams.get("brand"), null);

  await call("sae_exportar", { reporte: "neumaticos-ranking" });
  assert.equal(last().pathname, "/api/tires/reports/export/brand-ranking");

  const rec = (await call("sae_exportar", { reporte: "neumaticos-recapados", anio: 2025 })).json();
  assert.equal(last().pathname, "/api/tires/reports/export/yearly-recaps");
  assert.equal(last().searchParams.get("year"), "2025");
  assert.equal(rec.nombre, `neumaticos-recapados-2025-${hoy}.xlsx`);
  assert.equal(rec.tipo, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");

  const caja = (await call("sae_exportar", { reporte: "movimientos-caja", cajaId: 4, desde: "2026-06-01", hasta: "2026-06-30" })).json();
  assert.equal(last().pathname, "/api/treasury/cash-boxes/4/movements/export");
  assert.equal(last().searchParams.get("from"), "2026-06-01");
  assert.equal(last().searchParams.get("to"), "2026-06-30");
  assert.equal(caja.nombre, `movimientos-caja-4-${hoy}.xlsx`);
});

test("exportar: movimientos-caja sin cajaId o con rango invertido → isError sin llamar a la API", async () => {
  const { call, calls } = await setup(() => new Response("x"));
  const a = await call("sae_exportar", { reporte: "movimientos-caja" });
  assert.equal(a.isError, true);
  assert.match(a.text, /cajaId/);
  const b = await call("sae_exportar", { reporte: "movimientos-caja", cajaId: 1, desde: "2026-02-01", hasta: "2026-01-01" });
  assert.equal(b.isError, true);
  assert.equal(calls.length, 0);
});

test("exportar: rechaza parámetros que no aplican al reporte", async () => {
  const { call, calls } = await setup(() => new Response("x"));
  const a = await call("sae_exportar", { reporte: "neumaticos-ranking", marca: "X", anio: 2025 });
  assert.equal(a.isError, true);
  assert.match(a.text, /marca, anio no aplican al reporte neumaticos-ranking \(no acepta filtros\)/);
  const b = await call("sae_exportar", { reporte: "neumaticos-recapados", marca: "X" });
  assert.match(b.text, /marca no aplican[\s\S]*acepta: anio/);
  const c = await call("sae_exportar", { reporte: "movimientos-caja", cajaId: 1, anio: 2025 });
  assert.match(c.text, /anio no aplican[\s\S]*cajaId, desde, hasta/);
  const d = await call("sae_exportar", { reporte: "neumaticos-vida-util", cajaId: 3 });
  assert.match(d.text, /cajaId/);
  assert.equal(calls.length, 0);
});

test("exportar: 403 de la API se informa como falta de permiso", async () => {
  const { call } = await setup(() => json({ message: "Forbidden resource" }, 403));
  const r = await call("sae_exportar", { reporte: "movimientos-caja", cajaId: 1 });
  assert.equal(r.isError, true);
  assert.match(r.text, /Sin permiso/);
});

test("comprobante: 403 va al mensaje genérico de permiso", async () => {
  const { call } = await setup(() => json({ message: "Forbidden" }, 403));
  assert.match((await call("sae_comprobante_movimiento", { movimientoId: 1 })).text, /Sin permiso/);
});

test("guardado: si no se puede escribir, mensaje claro y sin restos", async () => {
  if (process.platform === "win32" || process.getuid?.() === 0) return; // chmod de sólo lectura no aplica
  const { call, dir } = await setup(() => pdf("x.pdf"));
  await chmod(dir, 0o500);
  try {
    const r = await call("sae_descargar_documento", { archivoId: 1 });
    assert.equal(r.isError, true);
    assert.match(r.text, /No se pudo guardar el archivo en el servidor MCP \(sin espacio o sin permisos\)/);
  } finally {
    await chmod(dir, 0o700);
  }
  assert.deepEqual(await readdir(dir), []);
});

test("comprobante: nombre del backend; 404 explicado", async () => {
  const a = await setup(() => pdf("R-0001-00000012.pdf"));
  assert.equal((await a.call("sae_comprobante_movimiento", { movimientoId: 12 })).json().nombre, "comprobante-12-r-0001-00000012.pdf");
  restore?.();
  const b = await setup(() => json({ message: "El movimiento no tiene un recibo PDF" }, 404));
  const r = await b.call("sae_comprobante_movimiento", { movimientoId: 12 });
  assert.equal(r.isError, true);
  assert.match(r.text, /No se pudo obtener el comprobante del movimiento 12: El movimiento no tiene un recibo PDF/);
});
