import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import type { McpServer } from "@modelcontextprotocol/server";
import { createApiClient } from "../src/api/client.ts";
import { SaeSession } from "../src/auth/sae-session.ts";
import { registerDocumentos } from "../src/tools/documentos.ts";
import { registerEmpleados } from "../src/tools/empleados.ts";
import { registerEmpresas } from "../src/tools/empresas.ts";
import { registerEquipos } from "../src/tools/equipos.ts";
import { registerGenerico } from "../src/tools/generico.ts";
import { registerNeumaticos } from "../src/tools/neumaticos.ts";
import { registerTesoreria } from "../src/tools/tesoreria.ts";
import { API, json, makeClient, mockFetch } from "./helpers.ts";

type Tool = {
  cfg: { inputSchema?: { safeParse: (v: unknown) => { success: boolean; data?: unknown } }; annotations?: { readOnlyHint?: boolean } };
  cb: (args: unknown) => Promise<{ isError?: boolean; content: { text: string }[] }>;
};

let restore: (() => void) | undefined;
afterEach(() => restore?.());

function setup(routes: (url: URL) => unknown) {
  const m = mockFetch(async (url) => {
    if (url.endsWith("/auth/login")) return json({ accessToken: "t", refreshToken: "r" });
    const u = new URL(url);
    const body = routes(u);
    return body instanceof Response ? body : json(body ?? {});
  });
  restore = m.restore;
  const api = createApiClient(API, new SaeSession(makeClient(), API));
  const tools = new Map<string, Tool>();
  const fake = { registerTool: (name: string, cfg: Tool["cfg"], cb: Tool["cb"]) => void tools.set(name, { cfg, cb }) } as unknown as McpServer;
  const ctx = { clientName: "test", maxChars: 50_000 };
  for (const register of [registerEquipos, registerNeumaticos, registerEmpleados, registerEmpresas, registerTesoreria, registerDocumentos, registerGenerico]) {
    register(fake, api, ctx);
  }
  const call = async (name: string, args: unknown = {}) => {
    const tool = tools.get(name);
    assert.ok(tool, name);
    const res = await tool.cb(args);
    const text = res.content[0]?.text ?? "";
    return { isError: res.isError === true, text, json: () => JSON.parse(text) };
  };
  return { call, tools, calls: m.calls };
}

test("todas las herramientas son de sólo lectura y están registradas", () => {
  const { tools } = setup(() => ({}));
  assert.equal(tools.size, 16);
  for (const [name, t] of tools) {
    assert.equal(t.cfg.annotations?.readOnlyHint, true, name);
    assert.ok(name.startsWith("sae_"));
  }
});

test("sae_buscar_equipos: mapea estado, pide limit 20 por defecto y compacta", async () => {
  const { call, calls } = setup(() => ({
    data: [{ id: 1, internalCode: "EQ-1", licensePlate: "AB123CD", status: "ACTIVE", createdAt: "x", model: { name: "R", brand: { name: "Scania" } } }],
    meta: { total: 57 },
  }));
  const r = await call("sae_buscar_equipos", { q: "scania", estado: "activo" });
  const url = new URL(calls.find((c) => c.includes("/equipments"))!);
  assert.equal(url.searchParams.get("status"), "ACTIVE");
  assert.equal(url.searchParams.get("limit"), "20");
  assert.equal(url.searchParams.get("q"), "scania");
  const out = r.json();
  assert.equal(out.total, 57);
  assert.equal(out.mostrando, 1);
  assert.match(out.aviso, /57 resultados/);
  assert.equal(out.items[0].estado, "activo");
});

test("esquemas: limite 0 o >100 y estados en inglés se rechazan", () => {
  const { tools } = setup(() => ({}));
  const schema = tools.get("sae_buscar_equipos")!.cfg.inputSchema!;
  assert.equal(schema.safeParse({ limite: 0 }).success, false);
  assert.equal(schema.safeParse({ limite: 101 }).success, false);
  assert.equal(schema.safeParse({ limite: 100 }).success, true);
  assert.equal(schema.safeParse({ estado: "ACTIVE" }).success, false);
  assert.equal(tools.get("sae_novedades_empleado")!.cfg.inputSchema!.safeParse({ id: 1, desde: "ayer" }).success, false);
});

test("sae_equipo: id y q a la vez, o ninguno → isError", async () => {
  const { call, calls } = setup(() => ({}));
  assert.equal((await call("sae_equipo", { id: 1, q: "x" })).isError, true);
  assert.equal((await call("sae_equipo", {})).isError, true);
  assert.equal(calls.length, 0);
});

test("sae_equipo: 0, 1 y varias coincidencias", async () => {
  let n = 0;
  const { call } = setup((u) => {
    if (u.pathname === "/api/equipments") {
      if (n === 0) return { data: [], meta: { total: 0 } };
      if (n === 1) return { data: [{ id: 4, internalCode: "EQ-4", licensePlate: "AA1", status: "ACTIVE" }], meta: { total: 1 } };
      return { data: [{ id: 4, internalCode: "EQ-4" }, { id: 5, internalCode: "EQ-5", licensePlate: "BB2" }], meta: { total: 2 } };
    }
    if (u.pathname.includes("/positions/equipment/")) return [{ id: 10, positionKey: "LO", positionNumber: 1, axle: { order: 1, axleType: "STEERING" } }];
    if (u.pathname === "/api/tires/assignments/open") return { data: [] };
    return {};
  });
  const none = await call("sae_equipo", { q: "zzz" });
  assert.equal(none.isError, true);
  assert.match(none.text, /No se encontró/);

  n = 1;
  const one = await call("sae_equipo", { q: "AA1" });
  assert.equal(one.isError, false);
  assert.equal(one.json().id, 4);
  assert.equal(one.json().neumaticosMontados[0].neumatico, null);

  n = 2;
  const many = await call("sae_equipo", { q: "EQ" });
  assert.equal(many.isError, false);
  assert.equal(many.json().candidatos.length, 2);
  assert.match(many.json().mensaje, /"id"/);
});

test("sae_empleado: sin bancarios ni alimentos y datos personales sólo si se piden", async () => {
  const emp = {
    id: 7, employeeCode: "1", status: "ACTIVE", hireDate: "2020-01-01", bankCbu: "9999", bankName: "BANCO", bankAlias: "AL", hasAlimonyRetention: true, alimonyReference: "REF",
    person: { firstName: "Ana", lastName: "Gómez", dni: "11222333", cuil: "27-11222333-4" },
  };
  const { call } = setup(() => emp.id && { data: emp });
  const plain = await call("sae_empleado", { id: 7 });
  assert.ok(!/9999|BANCO|REF|11222333|27-11222333/.test(plain.text));
  const personal = await call("sae_empleado", { id: 7, datosPersonales: true });
  assert.match(personal.text, /11222333/);
  assert.ok(!/9999|BANCO|"REF"|bank|alimony/i.test(personal.text));
});

test("sae_vacaciones_empleado: resumen y filtro de año", async () => {
  const { call } = setup(() => ({
    data: { id: 7, person: { firstName: "A", lastName: "B" }, vacations: [
      { id: 1, type: "ASSIGNED", year: 2026, days: 14, startDate: "2026-01-01", endDate: "2026-01-01" },
      { id: 2, type: "TAKEN", year: 2026, days: 7, startDate: "2026-02-01", endDate: "2026-02-07" },
    ] },
  }));
  const r = (await call("sae_vacaciones_empleado", { id: 7, anio: 2026 })).json();
  assert.deepEqual(r.resumenPorAnio, [{ anio: 2026, asignados: 14, tomados: 7, saldo: 7 }]);
  assert.equal(r.periodos[0].id, 2);
  assert.equal((await call("sae_vacaciones_empleado", { id: 7, anio: 2020 })).json().periodos.length, 0);
});

test("sae_novedades_empleado: pide tipo en inglés, limit 0 y filtra fechas acá", async () => {
  const { call, calls } = setup(() => ({
    data: [
      { id: 1, type: "SICK_LEAVE", description: "a", startDate: "2026-01-10T00:00:00Z", endDate: "2026-01-12T00:00:00Z", employee: { bankCbu: "1" } },
      { id: 2, type: "SICK_LEAVE", description: "b", startDate: "2026-05-10T00:00:00Z", endDate: null },
    ],
  }));
  const r = (await call("sae_novedades_empleado", { id: 3, tipo: "enfermedad", desde: "2026-05-01" })).json();
  const url = new URL(calls.find((c) => c.includes("by-employee"))!);
  assert.equal(url.searchParams.get("type"), "SICK_LEAVE");
  assert.equal(url.searchParams.get("limit"), "0");
  assert.equal(r.total, 1);
  assert.equal(r.items[0].id, 2);
});

test("sae_get: ruta no permitida → isError sin llamar a la API; permitida → datos sin campos sensibles", async () => {
  const { call, calls } = setup(() => ({ data: [{ id: 1, name: "x", employee: { dni: "1", bankCbu: "2" } }] }));
  const bad = await call("sae_get", { ruta: "/api/users" });
  assert.equal(bad.isError, true);
  assert.match(bad.text, /no está permitida/);
  assert.equal((await call("sae_get", { ruta: "/api/equipments/../users" })).isError, true);
  assert.equal(calls.length, 0);

  const ok = await call("sae_get", { ruta: "equipments", filtros: { q: "a", limit: 0 } });
  assert.equal(ok.isError, false);
  assert.ok(!/dni|bankCbu/.test(ok.text));
  const url = new URL(calls.find((c) => c.includes("/api/equipments"))!);
  assert.equal(url.searchParams.get("limit"), "100");
});

test("sae_movimientos_caja: con fechas pide 200 y filtra; sin fechas pide el límite", async () => {
  const { call, calls } = setup(() => ({
    data: [
      { id: 1, movementDate: "2026-06-10T00:00:00Z", type: "INCOME", amount: "10.00" },
      { id: 2, movementDate: "2026-05-10T00:00:00Z", type: "EXPENSE", amount: "5.50" },
    ],
    meta: { total: 2 },
  }));
  const filtered = (await call("sae_movimientos_caja", { cajaId: 1, desde: "2026-06-01" })).json();
  assert.equal(new URL(calls.find((c) => c.includes("movements"))!).searchParams.get("limit"), "200");
  assert.equal(filtered.total, 1);
  assert.equal(filtered.items[0].monto, "10.00");
  await call("sae_movimientos_caja", { cajaId: 1, limite: 5 });
  assert.equal(new URL(calls.filter((c) => c.includes("movements")).at(-1)!).searchParams.get("limit"), "5");
});

test("errores de la API se informan en español como isError", async () => {
  const { call } = setup(() => new Response(JSON.stringify({ message: "Forbidden resource" }), { status: 403, headers: { "content-type": "application/json" } }));
  const r = await call("sae_cajas");
  assert.equal(r.isError, true);
  assert.match(r.text, /Sin permiso/);
});

test("sae_stock_neumaticos y sae_reporte_neumaticos", async () => {
  const { call, calls } = setup((u) => {
    if (u.pathname.endsWith("/stock/summary"))
      return { data: [{ mainCode: "295/80R22.5", aliases: [], stock: { total: 2, new: 2, recapped: 0 }, fleet: {}, coverage: "SHORTAGE", shortage: 3, models: [], equipmentNeeding: [] }, { mainCode: "11R22.5", aliases: [], stock: {}, fleet: {} }], totals: { inStock: 2 } };
    if (u.pathname.endsWith("/cost-per-km")) return [{ brand: "A", totalCost: 10, km: 100 }];
    if (u.pathname.endsWith("/yearly-recaps")) return { year: 2026, totalRecaps: 2, totalCost: 100, costByBrand: { A: 100 } };
    return {};
  });
  const stock = (await call("sae_stock_neumaticos", { medida: "295/80" })).json();
  assert.equal(stock.medidas.length, 1);
  assert.equal(stock.totales, undefined);
  assert.equal((await call("sae_reporte_neumaticos", { tipo: "costo-km", marca: "A" })).json().porMarca[0].costoPorKm, 0.1);
  const rec = (await call("sae_reporte_neumaticos", { tipo: "recapados", anio: 2026 })).json();
  assert.equal(rec.recapados, 2);
  assert.equal(new URL(calls.find((c) => c.includes("yearly-recaps"))!).searchParams.get("year"), "2026");
});

test("sae_documentos: filtros y recorte local", async () => {
  const { call, calls } = setup(() => ({ data: Array.from({ length: 30 }, (_, i) => ({ id: i + 1, filename: `f${i}.pdf`, category: "OTHER", size: 1, mimetype: "application/pdf", uploadedAt: "2026-01-01", equipmentId: 9, sha256: "zz" })) }));
  const r = (await call("sae_documentos", { equipoId: 9, categoria: "seguro" })).json();
  const url = new URL(calls.find((c) => c.includes("server-files"))!);
  assert.equal(url.searchParams.get("equipmentId"), "9");
  assert.equal(url.searchParams.get("category"), "INSURANCE");
  assert.equal(r.total, 30);
  assert.equal(r.mostrando, 20);
  assert.ok(!r.items[0].sha256);
});

const SIZES = [
  { id: 1, mainCode: "295/80R22.5", aliases: [{ aliasCode: "295/80 R22.5" }] },
  { id: 2, mainCode: "295/75R22.5", aliases: [] },
  { id: 3, mainCode: "11R22.5", aliases: [] },
];

function tiresRoutes(tireCalls: URL[]) {
  return (u: URL) => {
    if (u.pathname === "/api/tires/sizes") return { data: SIZES, meta: { total: 3 } };
    if (u.pathname === "/api/tires") {
      tireCalls.push(u);
      return { data: [{ id: 1, serialNumber: "S1", status: "IN_STOCK", model: { name: "M", brand: { name: "B" }, size: { mainCode: "295/80R22.5" } }, assignments: [] }], meta: { total: 1 } };
    }
    return {};
  };
}

test("sae_buscar_neumaticos: sin medida no consulta medidas; mapea estado", async () => {
  const tireCalls: URL[] = [];
  const { call, calls } = setup(tiresRoutes(tireCalls));
  const r = (await call("sae_buscar_neumaticos", { q: "S1", estado: "stock" })).json();
  assert.equal(calls.some((c) => c.includes("/tires/sizes")), false);
  assert.equal(tireCalls[0]?.searchParams.get("status"), "IN_STOCK");
  assert.equal(tireCalls[0]?.searchParams.get("sizeId"), null);
  assert.equal(r.items[0].estado, "stock");
});

test("sae_buscar_neumaticos: medida única, con espacios en lugar de barra, usa sizeId", async () => {
  const tireCalls: URL[] = [];
  const { call, calls } = setup(tiresRoutes(tireCalls));
  const r = await call("sae_buscar_neumaticos", { medida: "295 80R22.5" });
  assert.equal(r.isError, false);
  assert.equal(new URL(calls.find((c) => c.includes("/tires/sizes"))!).searchParams.get("limit"), "0");
  assert.equal(tireCalls[0]?.searchParams.get("sizeId"), "1");
});

test("sae_buscar_neumaticos: varias medidas parciales → candidatos, sin buscar neumáticos; ninguna → isError", async () => {
  const tireCalls: URL[] = [];
  const { call } = setup(tiresRoutes(tireCalls));
  const many = (await call("sae_buscar_neumaticos", { medida: "295" })).json();
  assert.deepEqual(many.medidas, ["295/80R22.5", "295/75R22.5"]);
  assert.equal(tireCalls.length, 0);
  const none = await call("sae_buscar_neumaticos", { medida: "999" });
  assert.equal(none.isError, true);
  assert.match(none.text, /No existe la medida/);
});

test("sae_stock_neumaticos: prefiere la coincidencia exacta de medida", async () => {
  const { call } = setup(() => ({
    data: [
      { mainCode: "295/80R22.5", aliases: [], stock: {}, fleet: {}, coverage: "SHORTAGE" },
      { mainCode: "295/80R22.5X", aliases: [], stock: {}, fleet: {}, coverage: "EXACT" },
    ],
    totals: {},
  }));
  const exact = (await call("sae_stock_neumaticos", { medida: "295 80R22.5" })).json();
  assert.equal(exact.medidas.length, 1);
  assert.equal(exact.medidas[0].cobertura, "faltante");
  assert.equal((await call("sae_stock_neumaticos", { medida: "295/80" })).json().medidas.length, 2);
});

test("sae_stock_neumaticos: medida sin coincidencias → isError que sugiere listar", async () => {
  const { call } = setup(() => ({ data: [{ mainCode: "295/80R22.5", aliases: [], stock: {}, fleet: {} }], totals: {} }));
  const r = await call("sae_stock_neumaticos", { medida: "999/99R99" });
  assert.equal(r.isError, true);
  assert.match(r.text, /No hay medidas que coincidan con "999\/99R99"[\s\S]*sin "medida"/);
  assert.equal((await call("sae_stock_neumaticos", { medida: "295/80R22,5" })).isError, false);
});

test("sae_empresa: pide empresa y contactos; contactos con tipo en español; sin datos de personas", async () => {
  const { call, calls } = setup((u) => {
    if (u.pathname === "/api/companies/5") return { data: { id: 5, cuit: "30-1", name: "ACME", businessName: "ACME SA", addresses: [{ street: "Mitre", number: "1" }] } };
    if (u.pathname === "/api/contacts/company/5") return { data: [{ type: "EMAIL", value: "a@acme.com", label: "ventas", contactLinks: [{ person: { dni: "1" } }] }] };
    return {};
  });
  const r = await call("sae_empresa", { id: 5 });
  assert.equal(r.isError, false);
  assert.ok(calls.some((c) => c.includes("/contacts/company/5")));
  assert.deepEqual(r.json().contactos, [{ tipo: "email", valor: "a@acme.com", etiqueta: "ventas" }]);
  assert.ok(!r.text.includes('"dni"'));
});

test("sae_empresa: si falla la llamada de contactos o la de la empresa, error claro", async () => {
  const denied = () => new Response(JSON.stringify({ message: "Forbidden" }), { status: 403, headers: { "content-type": "application/json" } });
  const a = setup((u) => (u.pathname.startsWith("/api/contacts") ? denied() : { data: { id: 5, name: "ACME" } }));
  const r = await a.call("sae_empresa", { id: 5 });
  assert.equal(r.isError, true);
  assert.match(r.text, /Se encontró la empresa 5, pero no se pudieron leer sus contactos: Sin permiso/);
  restore?.();

  const b = setup((u) => (u.pathname.startsWith("/api/companies") ? new Response(JSON.stringify({ message: "nf" }), { status: 404, headers: { "content-type": "application/json" } }) : { data: [] }));
  const r2 = await b.call("sae_empresa", { id: 99 });
  assert.equal(r2.isError, true);
  assert.match(r2.text, /No se encontró/);
});

test("sae_cajas: mapea tipo y estado, montos como texto", async () => {
  const { call } = setup(() => ({
    data: [
      { id: 1, name: "Principal", type: "MAIN", status: "OPEN", initialBalance: "100.00", currentBalance: "250.50", company: { id: 1, name: "X" }, custodianEmployee: { id: 3, bankCbu: "9", person: { firstName: "Ana", lastName: "Paz" } } },
      { id: 2, name: "Sin estado" },
    ],
  }));
  const r = (await call("sae_cajas")).json();
  assert.equal(r.total, 2);
  assert.equal(r.items[0].tipo, "principal");
  assert.equal(r.items[0].saldoActual, "250.50");
  assert.equal(r.items[0].custodio, "Paz, Ana");
  assert.equal(r.items[1].estado, "desconocido");
  assert.ok(!r.items.some((i: Record<string, unknown>) => "bankCbu" in i));
});

test("sae_neumaticos_por_equipo: mapea la flota y respeta incluirSinEjes y limite", async () => {
  const rows = Array.from({ length: 30 }, (_, i) => ({
    id: i + 1, name: `E${i + 1}`, licensePlate: `P${i + 1}`, type: { name: "Tractor" }, model: { name: "R", brand: { name: "Scania" } },
    axleCount: 3, positionCount: 10, mountedCount: 8, axlesWithoutSize: 1, spareCount: 1, spareMountedCount: 0,
  }));
  const { call, calls } = setup(() => ({ data: rows }));
  const r = (await call("sae_neumaticos_por_equipo", { incluirSinEjes: true, limite: 5 })).json();
  assert.equal(new URL(calls[calls.length - 1]!).searchParams.get("includeWithoutAxles"), "true");
  assert.equal(r.total, 30);
  assert.equal(r.mostrando, 5);
  assert.equal(r.items[0].libres, 2);
  assert.equal(r.items[0].marca, "Scania");
  await call("sae_neumaticos_por_equipo", {});
  assert.equal(new URL(calls[calls.length - 1]!).searchParams.get("includeWithoutAxles"), null);
});

test("sae_buscar_empleados: una palabra va por q, varias por fullName", async () => {
  const { call, calls } = setup(() => ({ data: [{ id: 1, employeeCode: "1", status: "ACTIVE", bankCbu: "9", person: { firstName: "Juan", lastName: "Pérez", dni: "1" } }], meta: { total: 1 } }));
  const one = await call("sae_buscar_empleados", { q: "Pérez", estado: "baja", categoriaId: 2, puestoId: 3 });
  const u1 = new URL(calls[calls.length - 1]!);
  assert.equal(u1.searchParams.get("q"), "Pérez");
  assert.equal(u1.searchParams.get("fullName"), null);
  assert.equal(u1.searchParams.get("status"), "TERMINATED");
  assert.equal(u1.searchParams.get("categoryId"), "2");
  assert.equal(u1.searchParams.get("positionId"), "3");
  assert.ok(!/bank|dni|"1"/.test(one.text.replace('"legajo":"1"', "")));
  await call("sae_buscar_empleados", { q: "Pérez Juan" });
  const u2 = new URL(calls[calls.length - 1]!);
  assert.equal(u2.searchParams.get("fullName"), "Pérez Juan");
  assert.equal(u2.searchParams.get("q"), null);
  await call("sae_buscar_empleados", {});
  const u3 = new URL(calls[calls.length - 1]!);
  assert.equal(u3.searchParams.get("q"), null);
  assert.equal(u3.searchParams.get("fullName"), null);
});

test("sae_empleado: varias coincidencias, pero una exacta por legajo → esa", async () => {
  const mk = (id: number, code: string, last: string) => ({ id, employeeCode: code, status: "ACTIVE", person: { firstName: "X", lastName: last } });
  const { call } = setup(() => ({ data: [mk(1, "100", "Pérez"), mk(2, "1000", "Gómez")], meta: { total: 2 } }));
  const r = (await call("sae_empleado", { q: "100" })).json();
  assert.equal(r.id, 1);
  restore?.();
  const amb = setup(() => ({ data: [mk(1, "7", "Pérez"), mk(2, "8", "Pérez")], meta: { total: 2 } }));
  assert.equal((await amb.call("sae_empleado", { q: "Pérez" })).json().candidatos.length, 2);
});

test("sae_novedades_empleado: empleado inexistente → isError; desde > hasta → isError sin llamar a la API", async () => {
  const nf = () => new Response(JSON.stringify({ message: "nf" }), { status: 404, headers: { "content-type": "application/json" } });
  const a = setup((u) => (u.pathname === "/api/employees/9" ? nf() : { data: [] }));
  const r = await a.call("sae_novedades_empleado", { id: 9 });
  assert.equal(r.isError, true);
  assert.match(r.text, /No se encontró el empleado con id 9/);
  assert.ok(!a.calls.some((c) => c.includes("by-employee")));
  restore?.();

  const b = setup(() => ({ data: [] }));
  const bad = await b.call("sae_novedades_empleado", { id: 1, desde: "2026-05-02", hasta: "2026-05-01" });
  assert.equal(bad.isError, true);
  assert.match(bad.text, /no puede ser posterior/);
  assert.equal(b.calls.length, 0);
});

test("sae_novedades_empleado: no devuelve datos del empleado", async () => {
  const { call } = setup((u) => (u.pathname.includes("by-employee") ? { data: [{ id: 1, type: "WARNING", description: "d", startDate: "2026-01-01T00:00:00Z", employee: { bankCbu: "9", person: { dni: "1" } } }] } : { data: { id: 3, bankCbu: "9" } }));
  const r = await call("sae_novedades_empleado", { id: 3 });
  assert.ok(!/bank|dni|9"/.test(r.text.replace(/"id":\d+/g, "")));
  assert.equal(r.json().items[0].tipo, "apercibimiento");
});

test("sae_movimientos_caja: fecha de calendario (medianoche UTC) incluida con desde = hasta; instante del sistema en su día UTC", async () => {
  const mov = [
    { id: 1, movementDate: "2026-06-01T00:00:00.000Z", type: "INCOME", amount: "1.00" },
    { id: 2, movementDate: "2026-07-01T01:30:00.000Z", type: "EXPENSE", amount: "2.00" },
  ];
  const { call } = setup(() => ({ data: mov, meta: { total: 300 } }));
  const june1 = (await call("sae_movimientos_caja", { cajaId: 1, desde: "2026-06-01", hasta: "2026-06-01" })).json();
  assert.deepEqual(june1.items.map((i: { id: number }) => i.id), [1]);
  assert.equal(june1.items[0].fecha, "2026-06-01");
  const july1 = (await call("sae_movimientos_caja", { cajaId: 1, desde: "2026-07-01", hasta: "2026-07-01" })).json();
  assert.deepEqual(july1.items.map((i: { id: number }) => i.id), [2]);
  assert.equal(july1.items[0].fecha, "2026-07-01T01:30:00.000Z");
  const june30 = (await call("sae_movimientos_caja", { cajaId: 1, desde: "2026-06-30", hasta: "2026-06-30" })).json();
  assert.deepEqual(june30.items, []);
  // el aviso de "sólo últimos 200" va antes que items
  assert.deepEqual(Object.keys(june1), ["total", "mostrando", "aviso", "items"]);
  assert.match(june1.aviso, /sólo se revisaron los últimos 2/);
});

test("sae_movimientos_caja: desde > hasta → isError; día UTC en el filtro", async () => {
  const mov = [
    { id: 1, movementDate: "2026-05-31T23:30:00Z", type: "INCOME", amount: "1.00" },
    { id: 2, movementDate: "2026-06-01T12:00:00Z", type: "TRANSFER_OUT", amount: "2.00" },
  ];
  const { call, calls } = setup(() => ({ data: mov, meta: { total: 2 } }));
  const bad = await call("sae_movimientos_caja", { cajaId: 1, desde: "2026-06-02", hasta: "2026-06-01" });
  assert.equal(bad.isError, true);
  assert.equal(calls.length, 0);
  const r = (await call("sae_movimientos_caja", { cajaId: 1, desde: "2026-06-01" })).json();
  assert.deepEqual(r.items.map((i: { id: number }) => i.id), [2]);
  assert.equal(r.items[0].tipo, "transferencia_salida");
});

test("sae_get: filtro no permitido, movimientos de caja y fichas de personas", async () => {
  const { call, calls } = setup(() => ({ data: [{ id: 1, custodianEmployee: { id: 3, employeeCode: "7", bankCbu: "1", person: { firstName: "Ana", lastName: "Paz", dni: "2" } }, counterpartyDocument: "30-1" }] }));
  const del = await call("sae_get", { ruta: "/api/equipments", filtros: { deleted: "include" } });
  assert.equal(del.isError, true);
  assert.match(del.text, /Filtro no permitido: "deleted"[\s\S]*q, page, limit/);
  assert.equal((await call("sae_get", { ruta: "/api/treasury/cash-boxes/1/movements" })).isError, true);
  assert.equal(calls.length, 0);
  const ok = await call("sae_get", { ruta: "/api/treasury/cash-boxes" });
  assert.deepEqual(ok.json(), { data: [{ id: 1, custodianEmployee: { id: 3, nombre: "Paz, Ana" } }] });
});
