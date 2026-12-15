import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { ALLOWED_TEMPLATES, resolveAllowedPath } from "../src/api/allowlist.ts";
import { ALLOWED_FILTER_KEYS, isAllowedFilterKey, sanitizeFilters } from "../src/tools/generico.ts";
import { ToolInputError } from "../src/tools/common.ts";

const openapi = JSON.parse(readFileSync(new URL("../../sae-backend/openapi.json", import.meta.url), "utf8")) as {
  paths: Record<string, { get?: unknown }>;
};

test("cada plantilla permitida existe como GET en openapi.json", () => {
  for (const t of ALLOWED_TEMPLATES) {
    assert.ok(openapi.paths[t]?.get, `${t} no es un GET del backend`);
  }
  assert.equal(new Set(ALLOWED_TEMPLATES).size, ALLOWED_TEMPLATES.length, "plantillas repetidas");
});

test("la lista no incluye ADMIN, exportaciones, auth ni fichas completas", () => {
  const blockedPrefixes = [
    "/api/auth",
    "/api/users",
    "/api/payroll",
    "/api/employee-accounts",
    "/api/employees",
    "/api/employee-vacations",
    "/api/employee-incidents",
    "/api/persons",
    "/api/contacts",
    "/api/locations",
    "/api/inspections",
    "/api/equipment-transactions",
    "/api/validators",
    "/api/treasury/payment-orders",
    "/api/treasury/transfers",
    "/api/treasury/custodians",
    "/api/treasury/renditions",
    "/api/treasury/movements",
    "/api/server-files/audit",
  ];
  for (const t of ALLOWED_TEMPLATES) {
    for (const p of blockedPrefixes) assert.ok(!t.startsWith(p), `${t} empieza con ${p}`);
    assert.ok(!/(export|\/pdf|download|content|receipt|salaries|account)/.test(t.replace("/api/server-files", "")), `${t} parece binario o ADMIN`);
  }
});

test("acepta rutas con o sin /api y {id} numérico", () => {
  assert.deepEqual(resolveAllowedPath("/api/equipments"), { ok: true, path: "/api/equipments", template: "/api/equipments" });
  assert.deepEqual(resolveAllowedPath("equipments/12"), { ok: true, path: "/api/equipments/12", template: "/api/equipments/{id}" });
  assert.deepEqual(resolveAllowedPath("/tires/sizes/3/aliases/"), { ok: true, path: "/api/tires/sizes/3/aliases", template: "/api/tires/sizes/{sizeId}/aliases" });
  assert.equal(resolveAllowedPath("/api/tires/stock/summary").ok, true);
  assert.equal(resolveAllowedPath("/api/tires/12").ok, true);
  // la barra final es un caso normal
  assert.deepEqual(resolveAllowedPath("/api/equipments/"), { ok: true, path: "/api/equipments", template: "/api/equipments" });
  assert.equal(resolveAllowedPath("/api/companies/5/").ok, true);
  assert.equal(resolveAllowedPath("  /api/companies/5").ok, false);
});

test("rechaza ADMIN, exportaciones, auth, traversal, query string y lo que no está en la lista", () => {
  const bad = [
    "/api/users",
    "/api/users/1",
    "/api/payroll/runs",
    "/api/employees/1/salaries",
    "/api/employees/1/account",
    "/api/employee-accounts/balances",
    "/api/employees",
    "/api/employees/1",
    "/api/treasury/payment-orders",
    "/api/server-files/audit",
    "/api/server-files/1/download",
    "/api/tires/reports/export/average-life",
    "/api/employee-vacations/1/pdf",
    "/api/auth/profile",
    "/auth/profile",
    "/api/equipments/abc",
    "/api/equipments/{id}",
    "/api/equipments/12/",
    "/api/equipments?limit=0",
    "/api/equipments/../users",
    "/api/equipments/%2e%2e/users",
    "/api//users",
    "//api/users",
    "/api/equipments#x",
    "/API/EQUIPMENTS",
    "/Api/equipments",
    "/api/api/equipments",
    "/api/api/users",
    "/api/equipments/１２",
    "/api/equipments/12\t",
    "/api/equipments\n",
    "/api/equipments\n/users",
    "/api/equipments\0",
    "/api/equipments/12\0/x",
    "/api/equipments/1e3",
    "/api/equipments/-1",
    "/api/treasury/cash-boxes/1/movements",
    "/api/equipments\\..\\users",
    "http://evil.example.com/api/equipments",
    "",
    "/",
    "/api",
  ];
  for (const r of bad) {
    const res = resolveAllowedPath(r);
    if (r === "/api/equipments/12/") {
      assert.equal(res.ok, true); // la barra final se normaliza
      continue;
    }
    assert.equal(res.ok, false, `debería rechazar ${JSON.stringify(r)}`);
    if (!res.ok) assert.match(res.error, /Rutas permitidas, por ejemplo/);
  }
});

test("filtros: limit nunca 0 ni mayor a 100; claves válidas", () => {
  assert.equal(sanitizeFilters({ limit: 0 }).limit, 100);
  assert.equal(sanitizeFilters({ limit: 5000 }).limit, 100);
  assert.equal(sanitizeFilters({ limit: "0" }).limit, 100);
  assert.equal(sanitizeFilters({ limit: 20 }).limit, 20);
  assert.deepEqual(sanitizeFilters(undefined), {});
  assert.throws(() => sanitizeFilters({ "a&b": 1 }), ToolInputError);
  for (const bad of ["deleted", "fullName", "includeWithoutAxles", "Id", "positionConfigId", "__proto__x"]) {
    assert.equal(isAllowedFilterKey(bad), false, bad);
  }
  assert.throws(() => sanitizeFilters({ deleted: "include" }), (e: unknown) => e instanceof ToolInputError && /deleted/.test(e.message) && /Filtros permitidos: q, page, limit/.test(e.message));
  for (const ok of [...ALLOWED_FILTER_KEYS, "equipmentId", "companyId", "sizeId", "typeId"]) assert.equal(isAllowedFilterKey(ok), true, ok);
  assert.deepEqual(sanitizeFilters({ q: "a", equipmentId: 3, status: "ACTIVE" }), { q: "a", equipmentId: 3, status: "ACTIVE" });
});

/** GET de los controladores del backend que sólo puede ver ADMIN (rol a nivel de clase o de método, sin USER). */
function adminOnlyGetShapes(srcDir: string): string[] {
  const walk = (d: string): string[] =>
    readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
  const rolesOf = (lines: string[]) => lines.flatMap((l) => (l.match(/@Roles\(([^)]*)\)/)?.[1] ?? "").split(",").map((r) => r.trim()).filter(Boolean));
  const isAdminOnly = (roles: string[]) => roles.some((r) => r.endsWith("ADMIN")) && !roles.some((r) => r.endsWith("USER"));
  const shapes: string[] = [];
  for (const file of walk(srcDir).filter((f) => f.endsWith(".controller.ts") && !f.endsWith("base.controller.ts"))) {
    const lines = readFileSync(file, "utf8").split("\n");
    const classIdx = lines.findIndex((l) => /^export (abstract )?class/.test(l));
    if (classIdx < 0) continue;
    const prefix = lines.slice(0, classIdx).map((l) => l.match(/^@Controller\(\s*["']([^"']*)["']/)?.[1]).find((p) => p !== undefined) ?? "";
    const classRoles = rolesOf(lines.slice(0, classIdx).filter((l) => /^@Roles\(/.test(l)));
    for (let i = classIdx; i < lines.length; i++) {
      const m = lines[i]!.match(/^ {2}@Get\(\s*(?:["']([^"']*)["'])?\s*\)/);
      if (!m) continue;
      let a = i;
      while (a > classIdx + 1 && !/^ {2}}\s*$/.test(lines[a - 1]!)) a--;
      let b = i;
      while (b < lines.length && !/^ {2}(async |override |public )*\w+\(/.test(lines[b]!)) b++;
      const methodRoles = rolesOf(lines.slice(a, b).filter((l) => /@Roles\(/.test(l)));
      const roles = methodRoles.length > 0 ? methodRoles : classRoles;
      if (!isAdminOnly(roles)) continue;
      const path = ("/api/" + prefix + "/" + (m[1] ?? "")).replace(/\/+/g, "/").replace(/\/$/, "");
      shapes.push(path.replace(/:[A-Za-z]+/g, "*"));
    }
  }
  return shapes;
}

test("ninguna ruta GET sólo-ADMIN del backend está en la lista", (t) => {
  const srcDir = fileURLToPath(new URL("../../sae-backend/src", import.meta.url));
  if (!existsSync(srcDir)) return t.skip("no está ../sae-backend");
  const admin = adminOnlyGetShapes(srcDir);
  // Sanidad del parser: tiene que encontrar rutas conocidas.
  for (const known of ["/api/users", "/api/payroll/runs", "/api/employees/*/salaries", "/api/employee-accounts/balances", "/api/treasury/payment-orders", "/api/server-files/audit"]) {
    assert.ok(admin.includes(known), `el parser no encontró ${known}`);
  }
  const allowed = new Set(ALLOWED_TEMPLATES.map((tpl) => tpl.replace(/\{[^}]+\}/g, "*")));
  const leaked = admin.filter((shape) => allowed.has(shape));
  assert.deepEqual(leaked, [], "rutas ADMIN en la allowlist");
  // Las rutas USER+ADMIN que sí se permiten no deben figurar como sólo-ADMIN.
  assert.ok(!admin.includes("/api/treasury/cash-boxes"));
});
