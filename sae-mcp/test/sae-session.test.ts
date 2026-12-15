import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { getSession, SaeAuthError, SaeSession } from "../src/auth/sae-session.ts";
import { API, json, makeClient, mockFetch } from "./helpers.ts";

let restore: (() => void) | undefined;
afterEach(() => restore?.());

test("logins concurrentes se deduplican en una sola llamada", async () => {
  const m = mockFetch(async () => json({ accessToken: "a1", refreshToken: "r1" }));
  restore = m.restore;
  const s = new SaeSession(makeClient(), API);
  const tokens = await Promise.all([s.getAccessToken(), s.getAccessToken(), s.getAccessToken()]);
  assert.deepEqual(tokens, ["a1", "a1", "a1"]);
  assert.equal(m.calls.length, 1);
  assert.ok(m.calls[0]?.endsWith("/auth/login"));
});

test("renew usa refresh", async () => {
  const m = mockFetch(async (url) =>
    url.endsWith("/auth/login") ? json({ accessToken: "a1", refreshToken: "r1" }) : json({ accessToken: "a2", refreshToken: "r2" }),
  );
  restore = m.restore;
  const s = new SaeSession(makeClient(), API);
  const first = await s.getAccessToken();
  assert.equal(await s.renew(first), "a2");
  assert.deepEqual(m.calls.map((u) => u.split("/").pop()), ["login", "refresh"]);
});

test("si el refresh falla, hace login de nuevo", async () => {
  let logins = 0;
  const m = mockFetch(async (url) => {
    if (url.endsWith("/auth/refresh")) return json({ message: "expirado" }, 401);
    logins++;
    return json({ accessToken: `a${logins}`, refreshToken: "r" });
  });
  restore = m.restore;
  const s = new SaeSession(makeClient(), API);
  const first = await s.getAccessToken();
  assert.equal(await s.renew(first), "a2");
  assert.deepEqual(m.calls.map((u) => u.split("/").pop()), ["login", "refresh", "login"]);
});

test("un login fallido no se cachea y respeta el cooldown", async () => {
  let ok = false;
  const m = mockFetch(async () => (ok ? json({ accessToken: "a1" }) : json({ message: "mal" }, 401)));
  restore = m.restore;
  const s = new SaeSession(makeClient(), API, 60_000);
  await assert.rejects(s.getAccessToken(), SaeAuthError);
  ok = true;
  await assert.rejects(s.getAccessToken(), /falló hace poco/);
  assert.equal(m.calls.length, 1, "durante el cooldown no se llama al backend");

  const s2 = new SaeSession(makeClient("c2"), API, 0);
  ok = false;
  await assert.rejects(s2.getAccessToken(), SaeAuthError);
  ok = true;
  assert.equal(await s2.getAccessToken(), "a1");
});

test("las sesiones están aisladas por cliente", () => {
  const a = getSession(makeClient("iso-a"), API);
  const b = getSession(makeClient("iso-b"), API);
  assert.notEqual(a, b);
  assert.equal(getSession(makeClient("iso-a"), API), a);
});

test("el cooldown es por cliente y conserva la causa", async () => {
  const m = mockFetch(async () => json({ message: "mal" }, 401));
  restore = m.restore;
  const a = new SaeSession(makeClient("cd-a"), API, 60_000);
  await assert.rejects(a.getAccessToken(), /credenciales rechazadas.*HTTP 401/);
  await assert.rejects(a.getAccessToken(), /falló hace poco \(credenciales rechazadas/);
  m.restore();

  const m2 = mockFetch(async () => json({ accessToken: "b1" }));
  restore = m2.restore;
  const b = new SaeSession(makeClient("cd-b"), API);
  assert.equal(await b.getAccessToken(), "b1");
});

test("tras vencer el cooldown reintenta y se recupera", async () => {
  let ok = false;
  const m = mockFetch(async () => (ok ? json({ accessToken: "a9" }) : json({ message: "x" }, 503)));
  restore = m.restore;
  const s = new SaeSession(makeClient("cd-c"), API, 20);
  await assert.rejects(s.getAccessToken(), /API no disponible/);
  ok = true;
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(await s.getAccessToken(), "a9");
});
