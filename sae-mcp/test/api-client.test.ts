import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { ApiError, createApiClient, unwrap } from "../src/api/client.ts";
import { SaeSession } from "../src/auth/sae-session.ts";
import { errorMessage } from "../src/tools/common.ts";
import { API, json, makeClient, mockFetch } from "./helpers.ts";

let restore: (() => void) | undefined;
afterEach(() => restore?.());

const PATH = "/api/dashboard/summary";

function authAnd(api: (input: unknown, init?: RequestInit) => Response | Promise<Response>) {
  let n = 0;
  return mockFetch(async (url, input, init) => {
    if (url.endsWith("/auth/login") || url.endsWith("/auth/refresh")) {
      n++;
      return json({ accessToken: `tok${n}`, refreshToken: "r" });
    }
    return api(input, init);
  });
}

test("el cliente sólo expone get", () => {
  const client = createApiClient(API, new SaeSession(makeClient(), API));
  assert.deepEqual(Object.keys(client), ["get", "getBinary"]);
});

test("get agrega el Bearer y devuelve los datos", async () => {
  let auth: string | null = null;
  const m = authAnd((input) => {
    auth = (input as Request).headers.get("authorization");
    return json({ ok: true });
  });
  restore = m.restore;
  const client = createApiClient(API, new SaeSession(makeClient(), API));
  const data = unwrap(await client.get(PATH));
  assert.deepEqual(data, { ok: true });
  assert.equal(auth, "Bearer tok1");
  assert.ok(m.calls.includes("http://api.test" + PATH), "no duplica /api");
});

test("ante un 401 renueva y reintenta una sola vez", async () => {
  let hits = 0;
  const m = authAnd((input) => {
    hits++;
    return (input as Request).headers.get("authorization") === "Bearer tok1" ? json({ message: "x" }, 401) : json({ ok: 1 });
  });
  restore = m.restore;
  const client = createApiClient(API, new SaeSession(makeClient(), API));
  assert.deepEqual(unwrap(await client.get(PATH)), { ok: 1 });
  assert.equal(hits, 2);
});

test("un segundo 401 termina en ApiError 401, sin loop", async () => {
  let hits = 0;
  const m = authAnd(() => {
    hits++;
    return json({ message: "no autorizado" }, 401);
  });
  restore = m.restore;
  const client = createApiClient(API, new SaeSession(makeClient(), API));
  await assert.rejects(
    async () => unwrap(await client.get(PATH)),
    (e: unknown) => e instanceof ApiError && e.status === 401,
  );
  assert.equal(hits, 2);
});

test("un timeout de la API se informa en español", async () => {
  let signalSeen = false;
  const m = authAnd((_input, init) => {
    signalSeen = init?.signal instanceof AbortSignal;
    throw new DOMException("timeout", "TimeoutError");
  });
  restore = m.restore;
  const client = createApiClient(API, new SaeSession(makeClient(), API), 1000);
  await assert.rejects(client.get(PATH), (e: unknown) => {
    assert.equal(errorMessage(e).text, "La API de SAE no respondió a tiempo.");
    return true;
  });
  assert.ok(signalSeen);
});

test("errorMessage traduce 403 y 404", () => {
  assert.match(errorMessage(new ApiError(403, "x")).text, /Sin permiso/);
  assert.equal(errorMessage(new ApiError(404, "x")).status, 404);
  assert.match(errorMessage(new Error("boom")).text, /No se pudo consultar/);
});

/** fetch que queda colgado hasta que se aborta la señal. */
function hang(init?: RequestInit): Promise<Response> {
  return new Promise((_resolve, reject) => {
    const signal = init?.signal;
    if (!signal) return; // sin señal quedaría colgado: el test fallaría por timeout del runner
    signal.addEventListener("abort", () => reject(signal.reason));
  });
}

test("timeout real: la señal aborta una llamada colgada", async () => {
  const m = authAnd((_input, init) => hang(init));
  restore = m.restore;
  const client = createApiClient(API, new SaeSession(makeClient(), API), 50);
  const started = Date.now();
  await assert.rejects(client.get(PATH), (e: unknown) => {
    assert.equal(errorMessage(e).text, "La API de SAE no respondió a tiempo.");
    return true;
  });
  assert.ok(Date.now() - started < 2000);
});

test("el reintento tras un 401 también tiene timeout", async () => {
  let hits = 0;
  const m = authAnd((_input, init) => {
    hits++;
    return hits === 1 ? json({ message: "x" }, 401) : hang(init);
  });
  restore = m.restore;
  const client = createApiClient(API, new SaeSession(makeClient(), API), 50);
  await assert.rejects(client.get(PATH), (e: unknown) => errorMessage(e).status === "timeout");
  assert.equal(hits, 2);
});
