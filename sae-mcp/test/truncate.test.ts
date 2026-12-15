import assert from "node:assert/strict";
import { test } from "node:test";
import { assertDateRange, listResult, runTool, ToolInputError, truncateText } from "../src/tools/common.ts";

test("no recorta textos cortos", () => {
  assert.equal(truncateText("hola", 10), "hola");
});

test("recorta en una coma, con el aviso primero", () => {
  const text = JSON.stringify(Array.from({ length: 50 }, (_, i) => ({ id: i })));
  const out = truncateText(text, 400);
  assert.ok(out.startsWith("[Respuesta recortada: "));
  assert.match(out, /limite/);
  const body = out.slice(out.indexOf("\n") + 1);
  assert.ok(out.length <= 400, "el total, aviso incluido, no pasa de maxChars");
  assert.ok(body.length > 0);
  assert.ok(text.startsWith(body));
  assert.ok(!body.endsWith(","), "no deja una coma colgando");
});

test("el total recortado respeta maxChars en distintos tamaños", () => {
  for (const max of [250, 300, 1000]) {
    const text = JSON.stringify(Array.from({ length: 500 }, (_, i) => ({ id: i, nombre: "x".repeat(20) })));
    assert.ok(truncateText(text, max).length <= max, String(max));
  }
});

test("listResult: aviso antes que items y total nunca menor a lo mostrado", () => {
  const r = listResult([1, 2, 3], 10);
  assert.deepEqual(Object.keys(r), ["total", "mostrando", "aviso", "items"]);
  assert.equal(listResult([1, 2], 0).total, 2);
  assert.equal("aviso" in listResult([1, 2], 2), false);
  const merged = listResult([1], 5, "Ojo extra");
  assert.deepEqual(Object.keys(merged), ["total", "mostrando", "aviso", "items"]);
  assert.match(merged.aviso!, /Hay 5 resultados[\s\S]*Ojo extra/);
  assert.equal(listResult([1, 2], 2, "Sólo esto").aviso, "Sólo esto");
});

test("runTool devuelve JSON compacto", async () => {
  const r = await runTool({ clientName: "t", maxChars: 1000 }, "x", "/x", async () => ({ a: [1, 2], b: "c" }));
  assert.equal(r.content[0]?.type === "text" && r.content[0].text, '{"a":[1,2],"b":"c"}');
});

test("assertDateRange", () => {
  assert.doesNotThrow(() => assertDateRange("2026-01-01", "2026-01-01"));
  assert.doesNotThrow(() => assertDateRange(undefined, "2026-01-01"));
  assert.throws(() => assertDateRange("2026-02-01", "2026-01-01"), ToolInputError);
});
