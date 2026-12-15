import assert from "node:assert/strict";
import { test } from "node:test";
import { truncateText } from "../src/tools/common.ts";

test("no recorta textos cortos", () => {
  assert.equal(truncateText("hola", 10), "hola");
});

test("recorta textos largos y lo avisa", () => {
  const out = truncateText("x".repeat(50), 20);
  assert.ok(out.startsWith("x".repeat(20)));
  assert.match(out, /recortada: 50 caracteres/);
});
