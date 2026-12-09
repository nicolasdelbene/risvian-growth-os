import { test } from "node:test";
import assert from "node:assert/strict";
import worker, { type Env } from "./index.ts";
import { signState } from "./state.ts";
import { loadBrandCredentials } from "../../daily/src/credentials.ts";
import { supabaseDirectory } from "../../daily/src/directory.ts";
import { decryptCredential } from "../../../src/crypto/credentials.ts";

// Spec 017. Todos los valores son sintéticos; ningún test usa red: `fetch` es un doble en memoria.
const KEY = btoa("k".repeat(32));
const SECRET = "secreto-de-prueba-sintetico";
const TOKEN = "token-sintetico-abc123";
const SERVICE_KEY = "clave-de-servicio-sintetica";
const BRAND = "22222222-2222-4222-8222-222222222222";
const OTHER_BRAND = "33333333-3333-4333-8333-333333333333";
const NOW = Date.UTC(2026, 11, 8, 12, 0, 0);
const env: Env = { TN_CLIENT_ID: "id-prueba", TN_CLIENT_SECRET: SECRET, TOKEN_ENC_KEY: KEY, SUPABASE_URL: "https://proyecto-sintetico.test", SUPABASE_SERVICE_KEY: SERVICE_KEY };
const SENSITIVE = [TOKEN, SECRET, KEY, SERVICE_KEY];

interface Row { brand_id: string; source: string; ciphertext: string; store_or_account_id: string; status: string; updated_at?: string }

// Doble de PostgREST sobre `brand_credentials` + doble del intercambio de Tiendanube.
function fakes(initial: Row[] = []) {
  const rows: Row[] = structuredClone(initial);
  const calls = { tiendanube: 0, supabase: 0 };
  const f = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    if (url.hostname === "www.tiendanube.com") {
      calls.tiendanube++;
      return new Response(JSON.stringify({ access_token: TOKEN, user_id: 777 }));
    }
    calls.supabase++;
    assert.equal(url.pathname, "/rest/v1/brand_credentials");
    assert.equal((init?.headers as Record<string, string>).apikey, SERVICE_KEY);
    const q = url.searchParams;
    const strip = (v: string | null) => (v ?? "").replace(/^eq\./, "");
    const matches = (r: Row) =>
      (!q.has("source") || r.source === strip(q.get("source"))) &&
      (!q.has("store_or_account_id") || r.store_or_account_id === strip(q.get("store_or_account_id"))) &&
      (!q.has("brand_id") || r.brand_id === strip(q.get("brand_id")));
    if (init?.method === "POST") {
      const row = JSON.parse(String(init.body)) as Row;
      const i = rows.findIndex((r) => r.brand_id === row.brand_id && r.source === row.source);
      if (i >= 0) rows[i] = row; else rows.push(row);
      return new Response(null, { status: 201 });
    }
    if (init?.method === "DELETE") {
      for (let i = rows.length - 1; i >= 0; i--) if (matches(rows[i])) rows.splice(i, 1);
      return new Response(null, { status: 204 });
    }
    return new Response(JSON.stringify(rows.filter(matches)));
  }) as unknown as typeof fetch;
  return { rows, calls, f };
}

async function sign(body: string, secret = SECRET) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return [...new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(body)))].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const hook = async (kind: string, body: string, sig?: string) =>
  new Request(`https://x.test/webhooks/tiendanube/${kind}`, { method: "POST", body, headers: { "x-linkedstore-hmac-sha256": sig ?? (await sign(body)) } });
const callback = (state: string, code = "abc") => new Request(`https://x.test/oauth/tiendanube/callback?code=${code}&state=${encodeURIComponent(state)}`);
const stateOf = (location: string) => new URL(location).searchParams.get("state")!;
const call = (req: Request, f: typeof fetch) => worker.fetch(req, env, { fetch: f, now: () => NOW });

test("P2 el default export expone fetch; /health da 200 sin datos sensibles; ruta desconocida da 404", async () => {
  assert.equal(typeof worker.fetch, "function");
  const { f, calls } = fakes();
  const h = await call(new Request("https://x.test/health"), f);
  assert.equal(h.status, 200);
  const body = await h.text();
  assert.deepEqual(JSON.parse(body), { ok: true });
  for (const v of [...SENSITIVE, env.SUPABASE_URL!, env.TN_CLIENT_ID]) assert.ok(!body.includes(v));
  assert.equal((await call(new Request("https://x.test/otra"), f)).status, 404);
  assert.equal((await call(new Request("https://x.test/health", { method: "POST" }), f)).status, 404);
  assert.deepEqual(calls, { tiendanube: 0, supabase: 0 });
});

test("P3 start redirige con state firmado; el callback guarda la fila cifrada que workers/daily descifra", async () => {
  const { f, rows } = fakes();
  const start = await call(new Request(`https://x.test/oauth/tiendanube/start?brand=${BRAND}`), f);
  assert.equal(start.status, 302);
  const loc = start.headers.get("location")!;
  assert.ok(loc.startsWith("https://www.tiendanube.com/apps/id-prueba/authorize?"));
  const state = stateOf(loc);
  assert.ok(!loc.includes(SECRET));

  const res = await call(callback(state), f);
  assert.equal(res.status, 200);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].brand_id, BRAND);
  assert.equal(rows[0].source, "tiendanube");
  assert.equal(rows[0].store_or_account_id, "777");
  assert.ok(!JSON.stringify(rows).includes(TOKEN), "el token no está en claro");

  // Prueba cruzada: el proceso diario lee la misma fila sin cambios.
  const dir = supabaseDirectory({ url: env.SUPABASE_URL!, key: SERVICE_KEY, fetch: f });
  const creds = await loadBrandCredentials(dir, KEY, BRAND);
  assert.equal(creds.tiendanube?.token, TOKEN);
  assert.equal(creds.tiendanube?.id, "777");
  assert.equal(await decryptCredential(rows[0].ciphertext, KEY), TOKEN);

  // Reconectar la misma marca reemplaza la fila, no la duplica.
  assert.equal((await call(callback(state), f)).status, 200);
  assert.equal(rows.length, 1);

  assert.equal((await call(new Request("https://x.test/oauth/tiendanube/start?brand=no-es-uuid"), f)).status, 400);
  assert.equal((await call(new Request("https://x.test/oauth/tiendanube/start"), f)).status, 400);
});

test("P4 callback con state ausente, alterado, vencido o de otra firma: 400 sin llamar a Tiendanube ni a la base", async () => {
  const { f, calls, rows } = fakes();
  const good = await signState(SECRET, BRAND, NOW);
  const expired = await signState(SECRET, BRAND, NOW - 11 * 60 * 1000);
  const foreign = await signState("otro-secreto-sintetico", BRAND, NOW);
  const [payload, sig] = good.split(".");
  const forged = `${btoa(JSON.stringify({ b: OTHER_BRAND, e: NOW + 60000 })).replace(/=+$/, "")}.${sig}`;
  const cases = ["", "basura", `${payload}.`, `${payload}.${sig.slice(0, -2)}AA`, forged, expired, foreign];
  for (const state of cases) {
    const r = await call(callback(state), f);
    assert.equal(r.status, 400, `state: ${state.slice(0, 12)}`);
  }
  assert.equal((await call(new Request("https://x.test/oauth/tiendanube/callback?code=abc"), f)).status, 400);
  assert.deepEqual(calls, { tiendanube: 0, supabase: 0 });
  assert.equal(rows.length, 0);
  // Y uno vigente (dentro de los 10 minutos) sí pasa.
  assert.equal((await call(callback(await signState(SECRET, BRAND, NOW - 9 * 60 * 1000)), f)).status, 200);
});

test("P5 store-redact borra la fila de esa tienda aunque llegue desordenada; con firma inválida da 401 y la fila sigue", async () => {
  const row = (brand: string, store: string): Row => ({ brand_id: brand, source: "tiendanube", ciphertext: "x", store_or_account_id: store, status: "ok" });
  const meta: Row = { brand_id: BRAND, source: "meta", ciphertext: "m", store_or_account_id: "777", status: "ok" };
  const { f, rows, calls } = fakes([row(BRAND, "777"), row(OTHER_BRAND, "888"), meta]);
  const body = JSON.stringify({ store_id: 777 });

  const bad = await call(await hook("store-redact", body, "0".repeat(64)), f);
  assert.equal(bad.status, 401);
  assert.equal(calls.supabase, 0);
  assert.equal(rows.length, 3);

  // Llega primero el pedido de otra tienda que no existe, después el de la tienda real, después un duplicado.
  assert.equal((await call(await hook("store-redact", JSON.stringify({ store_id: 999 })), f)).status, 200);
  assert.equal(rows.length, 3);
  assert.equal((await call(await hook("store-redact", body), f)).status, 200);
  assert.deepEqual(rows.map((r) => `${r.source}:${r.brand_id}`).sort(), [`meta:${BRAND}`, `tiendanube:${OTHER_BRAND}`].sort());
  assert.equal((await call(await hook("store-redact", body), f)).status, 200);
  assert.equal(rows.length, 2);
});

test("P6 customers-redact y customers-data-request: 200 con firma válida y 401 con inválida, sin tocar la base", async () => {
  const { f, calls } = fakes();
  const body = JSON.stringify({ store_id: 777, customer: { id: 1, email: "cliente@example.test" } });
  for (const kind of ["customers-redact", "customers-data-request"]) {
    const ok = await call(await hook(kind, body), f);
    assert.equal(ok.status, 200);
    assert.ok(!(await ok.text()).includes("example.test"));
    assert.equal((await call(await hook(kind, body, "f".repeat(64)), f)).status, 401);
  }
  assert.equal(calls.supabase, 0);
});

test("P7 ningún valor de prueba ni state válido aparece en respuestas ni logs", async () => {
  const logged: string[] = [];
  const orig = { log: console.log, error: console.error, warn: console.warn, info: console.info };
  for (const k of Object.keys(orig) as (keyof typeof orig)[]) console[k] = (...a: unknown[]) => void logged.push(a.map(String).join(" "));
  const responses: Response[] = [];
  const state = await signState(SECRET, BRAND, NOW);
  try {
    const { f } = fakes();
    const boom = (async () => { throw new Error(`boom ${TOKEN} ${SECRET} ${SERVICE_KEY} ${KEY}`); }) as unknown as typeof fetch;
    responses.push(await call(callback(state), f));
    responses.push(await call(callback(state), boom));
    responses.push(await call(callback("invalido"), f));
    responses.push(await call(new Request(`https://x.test/oauth/tiendanube/start?brand=${BRAND}`), f));
    responses.push(await call(await hook("store-redact", JSON.stringify({ store_id: 777 })), boom));
    responses.push(await worker.fetch(new Request("https://x.test/oauth/tiendanube/callback?state=" + encodeURIComponent(state)), { ...env, SUPABASE_URL: undefined }, { fetch: f, now: () => NOW }));
  } finally {
    Object.assign(console, orig);
  }
  assert.equal(responses[4].status >= 500, true);
  assert.equal(responses[5].status, 503);
  for (const r of responses) {
    const text = await r.clone().text();
    const headers = [...r.headers].map(([, v]) => v);
    // El `state` válido solo puede ir en el `location` de `start` (que lo emite a propósito).
    for (const v of [...SENSITIVE, state]) {
      assert.ok(!text.includes(v), "filtra en el cuerpo");
      if (r !== responses[3]) for (const h of headers) assert.ok(!h.includes(v), "filtra en una cabecera");
    }
  }
  for (const line of logged) for (const v of [...SENSITIVE, state]) assert.ok(!line.includes(v), "filtra en un log");
});
