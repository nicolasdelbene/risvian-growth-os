import { test } from "node:test";
import assert from "node:assert/strict";
import { encryptCredential as encrypt, decryptCredential as decrypt } from "../../../src/crypto/credentials.ts";
import { verifyHmac } from "./crypto.ts";
import { memoryStore } from "./store.ts";
import { signState } from "./state.ts";
import worker, { type Env } from "./index.ts";

// Todos los valores son sintéticos.
const KEY = btoa("k".repeat(32));
const OTHER = btoa("o".repeat(32));
const SECRET = "secreto-de-prueba-sintetico";
const TOKEN = "token-sintetico-abc123";
const env: Env = { TN_CLIENT_ID: "id-prueba", TN_CLIENT_SECRET: SECRET, TOKEN_ENC_KEY: KEY };
const SENSITIVE = [TOKEN, SECRET, KEY];

async function sign(body: string, secret = SECRET) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const s = new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(body)));
  return [...s].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const okFetch = (async () => new Response(JSON.stringify({ access_token: TOKEN, user_id: 777, scope: "read_orders" }))) as unknown as typeof fetch;
const hook = async (path: string, body: string, sig?: string) =>
  new Request(`https://x.test${path}`, { method: "POST", body, headers: { "x-linkedstore-hmac-sha256": sig ?? (await sign(body)) } });
const noLeak = async (r: Response) => {
  const t = await r.clone().text();
  for (const v of SENSITIVE) assert.ok(!t.includes(v), "filtra un valor sensible");
};
const BRAND = "11111111-1111-4111-8111-111111111111";
// Desde la spec 017 el callback exige un `state` firmado; estas pruebas llevan uno válido.
const cb = async (code = "abc") => new Request(`https://x.test/oauth/tiendanube/callback?state=${await signState(SECRET, BRAND, Date.now())}${code ? `&code=${code}` : ""}`);

test("C2 encrypt/decrypt hacen ida y vuelta; otra clave falla", async () => {
  const blob = await encrypt(TOKEN, KEY);
  assert.ok(!blob.includes(TOKEN));
  assert.equal(await decrypt(blob, KEY), TOKEN);
  await assert.rejects(decrypt(blob, OTHER));
});

test("C3 verifyHmac acepta firma correcta y rechaza alterada", async () => {
  const sig = await sign("cuerpo");
  assert.equal(await verifyHmac("cuerpo", sig, SECRET), true);
  assert.equal(await verifyHmac("cuerpo", sig.replace(/.$/, sig.endsWith("0") ? "1" : "0"), SECRET), false);
  assert.equal(await verifyHmac("cuerpo!", sig, SECRET), false);
  assert.equal(await verifyHmac("cuerpo", "", SECRET), false);
});

test("C4 callback con código válido guarda el token cifrado y responde 200", async () => {
  const store = memoryStore();
  const res = await worker.fetch(await cb(), env, { fetch: okFetch, store });
  assert.equal(res.status, 200);
  await noLeak(res);
  const saved = await store.get("777");
  assert.ok(saved && !saved.includes(TOKEN));
  assert.equal(await decrypt(saved, KEY), TOKEN);
});

test("C5 callback sin code responde 400; con falla del intercambio responde 502 sin detalle", async () => {
  const store = memoryStore();
  assert.equal((await worker.fetch(await cb(""), env, { fetch: okFetch, store })).status, 400);
  const bad = (async () => { throw new Error(`boom ${TOKEN} ${SECRET}`); }) as unknown as typeof fetch;
  const r502 = await worker.fetch(await cb(), env, { fetch: bad, store });
  assert.equal(r502.status, 502);
  assert.ok(!(await r502.text()).includes("boom"));
  const notOk = (async () => new Response(`detalle-interno ${TOKEN}`, { status: 400 })) as unknown as typeof fetch;
  const r2 = await worker.fetch(await cb(), env, { fetch: notOk, store });
  assert.equal(r2.status, 502);
  assert.ok(!(await r2.text()).includes("detalle-interno"));
  assert.equal(await store.get("777"), null);
});

test("C6 store-redact: firma válida borra el token; inválida da 401 y el token sigue", async () => {
  const store = memoryStore();
  await store.save("777", await encrypt(TOKEN, KEY));
  const body = JSON.stringify({ store_id: 777 });
  const bad = await worker.fetch(await hook("/webhooks/tiendanube/store-redact", body, "0".repeat(64)), env, { store });
  assert.equal(bad.status, 401);
  assert.ok(await store.get("777"));
  const good = await worker.fetch(await hook("/webhooks/tiendanube/store-redact", body), env, { store });
  assert.equal(good.status, 200);
  assert.equal(await store.get("777"), null);
});

test("C7 customers-redact y customers-data-request: 200 con firma válida, 401 con inválida", async () => {
  const store = memoryStore();
  const body = JSON.stringify({ store_id: 777, customer: { id: 1, email: "cliente@example.test" }, orders_to_redact: [1] });
  for (const p of ["customers-redact", "customers-data-request"]) {
    const ok = await worker.fetch(await hook(`/webhooks/tiendanube/${p}`, body), env, { store });
    assert.equal(ok.status, 200);
    assert.ok(!(await ok.text()).includes("example.test"));
    assert.equal((await worker.fetch(await hook(`/webhooks/tiendanube/${p}`, body, "f".repeat(64)), env, { store })).status, 401);
  }
});

test("C8 ningún valor de prueba aparece en respuestas ni errores", async () => {
  const store = memoryStore();
  const bad = (async () => { throw new Error(`boom ${TOKEN} ${SECRET} ${KEY}`); }) as unknown as typeof fetch;
  const body = JSON.stringify({ store_id: 777 });
  const responses = [
    await worker.fetch(await cb(), env, { fetch: okFetch, store }),
    await worker.fetch(await cb(""), env, { fetch: okFetch, store }),
    await worker.fetch(await cb(), env, { fetch: bad, store }),
    await worker.fetch(await hook("/webhooks/tiendanube/store-redact", body, "0".repeat(64)), env, { store }),
    await worker.fetch(await hook("/webhooks/tiendanube/store-redact", body), env, { store }),
    await worker.fetch(await hook("/webhooks/tiendanube/customers-redact", body), env, { store }),
    await worker.fetch(new Request("https://x.test/otra"), env, { store }),
  ];
  for (const r of responses) {
    await noLeak(r);
    for (const [, v] of r.headers) for (const s of SENSITIVE) assert.ok(!v.includes(s));
  }
  await assert.rejects(decrypt("AAAA", KEY), (e: Error) => SENSITIVE.every((s) => !e.message.includes(s)));
  await assert.rejects(encrypt(TOKEN, "corta"), (e: Error) => SENSITIVE.every((s) => !e.message.includes(s)));
});
