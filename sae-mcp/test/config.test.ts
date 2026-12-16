import assert from "node:assert/strict";
import { test } from "node:test";
import { loadConfig } from "../src/config.ts";

const base = { SAE_API_URL: "http://localhost:3305/api" };

test("defaults y normalización de la URL", () => {
  const c = loadConfig({ ...base, SAE_API_URL: "http://localhost:3305/api/" });
  assert.equal(c.SAE_API_URL, "http://localhost:3305/api");
  assert.equal(c.MCP_HOST, "127.0.0.1");
  assert.equal(c.MCP_PORT, 8765);
  assert.equal(c.SAE_API_TIMEOUT_MS, 30000);
  assert.equal(c.MCP_ALLOWED_HOSTS, undefined);
});

test("falta SAE_API_URL", () => {
  assert.throws(() => loadConfig({}), /SAE_API_URL/);
});

test("la ruta de la API debe ser /api", () => {
  assert.throws(() => loadConfig({ SAE_API_URL: "http://localhost:3305" }), /exactamente \/api/);
  assert.throws(() => loadConfig({ SAE_API_URL: "http://localhost:3305/api/v2" }), /exactamente \/api/);
});

test("host no loopback exige MCP_ALLOWED_HOSTS", () => {
  assert.throws(() => loadConfig({ ...base, MCP_HOST: "0.0.0.0" }), /MCP_ALLOWED_HOSTS/);
  assert.throws(() => loadConfig({ ...base, MCP_HOST: "0.0.0.0", MCP_ALLOWED_HOSTS: " , " }), /MCP_ALLOWED_HOSTS/);
  const c = loadConfig({ ...base, MCP_HOST: "0.0.0.0", MCP_ALLOWED_HOSTS: "sae-mcp, localhost" });
  assert.deepEqual(c.MCP_ALLOWED_HOSTS, ["sae-mcp", "localhost"]);
});

test("MCP_ALLOWED_HOSTS: minúsculas (el SDK compara así) y sin puerto ni esquema", () => {
  const c = loadConfig({ ...base, MCP_HOST: "0.0.0.0", MCP_ALLOWED_HOSTS: "SAE-MCP", SAE_PUBLIC_URL: "http://sae-mcp:8765" });
  assert.deepEqual(c.MCP_ALLOWED_HOSTS, ["sae-mcp"]);
  assert.throws(() => loadConfig({ ...base, MCP_HOST: "0.0.0.0", MCP_ALLOWED_HOSTS: "sae-mcp:8765" }), /sin esquema ni puerto/);
  assert.throws(() => loadConfig({ ...base, MCP_HOST: "0.0.0.0", MCP_ALLOWED_HOSTS: "http://sae-mcp" }), /sin esquema ni puerto/);
});

test("loopback no exige MCP_ALLOWED_HOSTS", () => {
  for (const host of ["127.0.0.1", "localhost", "::1"]) {
    assert.doesNotThrow(() => loadConfig({ ...base, MCP_HOST: host }));
  }
});
