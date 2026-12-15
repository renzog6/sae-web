import assert from "node:assert/strict";
import { test } from "node:test";
import { findClientByToken, parseClients, sha256Hex } from "../src/auth/clients.ts";

const entry = (name: string, token: string) => ({
  name,
  tokenSha256: sha256Hex(token),
  saeEmail: `${name}@example.com`,
  saePassword: "x",
});

test("sha256Hex devuelve 64 caracteres hexadecimales", () => {
  assert.match(sha256Hex("abc"), /^[0-9a-f]{64}$/);
  assert.equal(sha256Hex("abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
});

test("findClientByToken encuentra al cliente correcto", () => {
  const clients = parseClients(JSON.stringify([entry("a", "tok-a"), entry("b", "tok-b")]));
  assert.equal(findClientByToken(clients, "tok-b")?.name, "b");
  assert.equal(findClientByToken(clients, "tok-a")?.name, "a");
});

test("findClientByToken rechaza tokens inválidos", () => {
  const clients = parseClients(JSON.stringify([entry("a", "tok-a")]));
  assert.equal(findClientByToken(clients, "otro"), undefined);
  assert.equal(findClientByToken(clients, ""), undefined);
});

test("parseClients rechaza nombres duplicados", () => {
  assert.throws(() => parseClients(JSON.stringify([entry("a", "1"), entry("a", "2")])), /duplicado/);
});

test("parseClients rechaza archivos inválidos", () => {
  assert.throws(() => parseClients("no es json"), /JSON/);
  assert.throws(() => parseClients(JSON.stringify({ name: "a" })), /inválido/);
  assert.throws(() => parseClients(JSON.stringify([{ ...entry("a", "1"), tokenSha256: "corto" }])), /inválido/);
  assert.throws(() => parseClients(JSON.stringify([{ ...entry("a", "1"), downloadMode: "otro" }])), /inválido/);
});

test("parseClients rechaza tokenSha256 duplicado y lista vacía", () => {
  const a = entry("a", "1");
  assert.throws(() => parseClients(JSON.stringify([a, { ...a, name: "b" }])), /duplicado/);
  assert.throws(() => parseClients("[]"), /vacía/);
});
