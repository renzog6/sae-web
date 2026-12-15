import assert from "node:assert/strict";
import { test } from "node:test";
import { ToolInputError } from "../src/tools/common.ts";
import { employeeSearchQuery } from "../src/tools/empleados.ts";
import { manyResult, resolveByIdOrText } from "../src/tools/resolve.ts";

const candidate = (x: { id: number; n: string }) => ({ id: x.id, label: x.n });
const base = { entity: "equipos", candidate };

test("exactamente uno de id o q", async () => {
  const search = async () => ({ items: [], total: 0 });
  await assert.rejects(resolveByIdOrText({ ...base, search }), ToolInputError);
  await assert.rejects(resolveByIdOrText({ ...base, search, id: 1, q: "x" }), /no los dos/);
  await assert.rejects(resolveByIdOrText({ ...base, search, q: "   " }), ToolInputError);
});

test("id no busca", async () => {
  let called = false;
  const r = await resolveByIdOrText({ ...base, id: 5, search: async () => ((called = true), { items: [], total: 0 }) });
  assert.deepEqual(r, { kind: "found", id: 5 });
  assert.equal(called, false);
});

test("q: 0 coincidencias → no encontrado", async () => {
  await assert.rejects(resolveByIdOrText({ ...base, q: "zzz", search: async () => ({ items: [], total: 0 }) }), /No se encontró equipos para "zzz"/);
});

test("q: 1 coincidencia → ese registro", async () => {
  const item = { id: 9, n: "Camión" };
  const r = await resolveByIdOrText({ ...base, q: "cam", search: async () => ({ items: [item], total: 1 }) });
  assert.deepEqual(r, { kind: "found", id: 9, item });
});

test("q: varias coincidencias → candidatos (máx. 10)", async () => {
  const items = Array.from({ length: 12 }, (_, i) => ({ id: i + 1, n: `E${i + 1}` }));
  const r = await resolveByIdOrText({ ...base, q: "e", search: async () => ({ items, total: 30 }) });
  assert.equal(r.kind, "many");
  if (r.kind !== "many") return;
  assert.equal(r.candidates.length, 10);
  assert.equal(r.total, 30);
  const msg = manyResult("equipos", "e", r);
  assert.match(msg.mensaje, /Hay 30 coincidencias/);
  assert.equal(msg.candidatos[0]?.id, 1);
  assert.ok(msg.aviso);
});

test("búsqueda de empleados: una palabra → q, varias → fullName", () => {
  assert.deepEqual(employeeSearchQuery(" Pérez "), { q: "Pérez" });
  assert.deepEqual(employeeSearchQuery("Pérez Juan"), { fullName: "Pérez Juan" });
});

test("q: entre varias coincidencias, una exacta (case-insensitive) gana", async () => {
  const items = [{ id: 1, n: "EQ-10" }, { id: 2, n: "eq-1" }, { id: 3, n: "EQ-100" }];
  const exactKeys = (x: { n: string }) => [x.n];
  const r = await resolveByIdOrText({ ...base, q: " EQ-1 ", search: async () => ({ items, total: 3 }), exactKeys });
  assert.deepEqual(r, { kind: "found", id: 2, item: items[1] });
  // dos exactas → sigue siendo ambiguo
  const dup = [{ id: 1, n: "A" }, { id: 2, n: "a" }];
  const r2 = await resolveByIdOrText({ ...base, q: "a", search: async () => ({ items: dup, total: 2 }), exactKeys });
  assert.equal(r2.kind, "many");
});
