import assert from "node:assert/strict";
import { test } from "node:test";
import worker, { createWorker, type WorkerEnv } from "./index.ts";
import { signState } from "./state.ts";
import { supabaseTokenStore } from "./store-supabase.ts";
import { decryptCredential, encryptCredential } from "../../../src/crypto/credentials.ts";
import { loadBrandCredentials } from "../../daily/src/credentials.ts";
import { supabaseDirectory } from "../../daily/src/directory.ts";

// Todos los valores son sintéticos.
const KEY = Buffer.alloc(32, 9).toString("base64");
const SERVICE_KEY = "synthetic-service-key-aaa";
const DB_URL = "https://synthetic-project.example.test";
const env: WorkerEnv = {
  META_APP_ID: "123456789",
  META_APP_SECRET: "synthetic-app-secret-zzz",
  STATE_SECRET: "synthetic-state-secret-yyy",
  TOKEN_KEY: KEY,
  REDIRECT_URI: "https://example.test/oauth/meta/callback",
  SUPABASE_URL: DB_URL,
  SUPABASE_SERVICE_KEY: SERVICE_KEY,
};
const NOW = Date.UTC(2026, 11, 8);
const DAY = 24 * 3600 * 1000;
const BRAND = "0b8f1c2e-3d4a-4b5c-8d6e-7f8091a2b3c4";
const OTHER = "1c9a2d3f-4e5b-4c6d-9e7f-80a1b2c3d4e5";
const SHORT = "synthetic-short-token-111";
const LONG = "synthetic-long-token-222";
const RENEWED = "synthetic-renewed-token-444";
const CODE = "synthetic-code-333";

interface Row { brand_id: string; source: string; ciphertext: string; store_or_account_id: string; status: string; updated_at: string }

/** PostgREST falso en memoria + Meta falso. Registra toda petición. */
function world(opts: { dbFail?: boolean; metaFail?: boolean } = {}) {
  const rows: Row[] = [];
  const calls: { host: string; method: string; url: string }[] = [];
  const f = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    const method = init?.method ?? "GET";
    calls.push({ host: url.host, method, url: url.toString() });
    if (url.host === "graph.facebook.com") {
      if (opts.metaFail) return new Response(`error ${env.META_APP_SECRET} ${CODE} ${LONG}`, { status: 400 });
      const q = url.searchParams;
      const token = q.get("grant_type") === "fb_exchange_token" ? (q.get("fb_exchange_token") === LONG ? RENEWED : LONG) : SHORT;
      return Response.json({ access_token: token, expires_in: 60 * 86400 });
    }
    assert.equal(url.host, new URL(DB_URL).host, "petición a un host inesperado");
    assert.equal(url.pathname.startsWith("/rest/v1/brand_credentials"), true);
    assert.equal((init?.headers as Record<string, string>).Authorization, `Bearer ${SERVICE_KEY}`);
    if (opts.dbFail) return new Response(`boom ${SERVICE_KEY} ${DB_URL}`, { status: 500 });
    const p = url.searchParams;
    const match = (r: Row) => (!p.get("brand_id") || r.brand_id === p.get("brand_id")!.slice(3)) && (!p.get("source") || r.source === p.get("source")!.slice(3));
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, string>) : {};
    if (method === "GET") return Response.json(rows.filter(match));
    if (method === "POST") rows.push(body as unknown as Row);
    if (method === "PATCH") for (const r of rows.filter(match)) Object.assign(r, body);
    return new Response(null, { status: 201 });
  }) as typeof fetch;
  return { rows, calls, f };
}

const get = (path: string) => new Request(`https://example.test${path}`);
const wk = (w: ReturnType<typeof world>, now = NOW, log: (l: string) => void = () => {}) => createWorker({ fetch: w.f, now: () => now, log });
const stateFor = (brand: string, now = NOW) => signState(env.STATE_SECRET, brand, now);
const cbUrl = async (brand: string) => `/oauth/meta/callback?code=${CODE}&state=${encodeURIComponent(await stateFor(brand))}`;
const everything = async (r: Response) => `${await r.clone().text()}${[...r.headers].join("|")}`;

test("S016-C2 el default expone fetch y scheduled; /health 200 sin datos; ruta desconocida 404", async () => {
  assert.equal(typeof worker.fetch, "function");
  assert.equal(typeof worker.scheduled, "function");
  for (const path of ["/health", "/oauth/meta/health"]) {
    const res = await worker.fetch(get(path), env);
    assert.equal(res.status, 200);
    const text = await everything(res);
    assert.deepEqual(JSON.parse(await res.text()), { ok: true, service: "risvian-meta" });
    for (const v of [env.META_APP_SECRET, env.STATE_SECRET, env.TOKEN_KEY, env.SUPABASE_SERVICE_KEY, env.SUPABASE_URL, env.META_APP_ID]) assert.equal(text.includes(v), false);
  }
  assert.equal((await worker.fetch(get("/nada"), env)).status, 404);
  assert.equal((await worker.fetch(new Request("https://example.test/health", { method: "POST" }), env)).status, 404);
});

test("S016-C3 start -> callback guarda la fila cifrada y workers/daily la descifra", async () => {
  const w = world();
  const w1 = wk(w);
  const start = await w1.fetch(get(`/oauth/meta/start?brand=${BRAND}`), env);
  assert.equal(start.status, 302);
  const state = new URL(start.headers.get("location")!).searchParams.get("state")!;
  const res = await w1.fetch(get(`/oauth/meta/callback?code=${CODE}&state=${encodeURIComponent(state)}`), env);
  assert.equal(res.status, 200);
  assert.equal(w.rows.length, 1);
  const row = w.rows[0];
  assert.equal(row.brand_id, BRAND);
  assert.equal(row.source, "meta");
  assert.equal(row.status, "ok");
  assert.equal(JSON.stringify(row).includes(LONG), false);
  assert.equal(JSON.stringify(row).includes(SHORT), false);
  // Test cruzado: el lector del proceso diario, con la misma clave, obtiene el token.
  const dir = supabaseDirectory({ url: DB_URL, key: SERVICE_KEY, fetch: w.f });
  const creds = await loadBrandCredentials(dir, KEY, BRAND);
  assert.equal(creds.meta?.token, LONG);
  assert.equal(creds.meta?.status, "ok");
  // El almacén devuelve el vencimiento que se guardó.
  const rec = (await supabaseTokenStore({ url: DB_URL, key: SERVICE_KEY, fetch: w.f }).get(BRAND))!;
  assert.equal(rec.expiresAt, NOW + 60 * DAY);
  // Reconectar actualiza la misma fila y conserva la cuenta publicitaria ya cargada.
  row.store_or_account_id = "act_synthetic";
  assert.equal((await w1.fetch(get(await cbUrl(BRAND)), env)).status, 200);
  assert.equal(w.rows.length, 1);
  assert.equal(w.rows[0].store_or_account_id, "act_synthetic");
});

test("S016-C4 callback con state inválido: 400 sin llamar a Meta ni a la base", async () => {
  const w = world();
  const good = await stateFor(BRAND);
  const expired = await stateFor(BRAND, NOW - 11 * 60 * 1000);
  const foreign = await signState("otro-secreto", BRAND, NOW);
  const tampered = `${good.slice(0, -2)}${good.endsWith("AA") ? "BB" : "AA"}`;
  for (const state of [tampered, expired, foreign, "", "basura"]) {
    const res = await wk(w).fetch(get(`/oauth/meta/callback?code=${CODE}&state=${encodeURIComponent(state)}`), env);
    assert.equal(res.status, 400);
  }
  assert.equal(w.calls.length, 0);
});

test("S016-C5 scheduled renueva los que vencen en menos de 10 días y marca needs_reconnect ante falla", async () => {
  const w = world();
  const put = async (brand: string, token: string, daysLeft: number) =>
    w.rows.push({
      brand_id: brand, source: "meta", ciphertext: await encryptCredential(token, KEY, "dotted"), store_or_account_id: "act_x",
      status: "ok", updated_at: new Date(NOW + daysLeft * DAY - 60 * DAY).toISOString(),
    });
  await put(BRAND, LONG, 9);
  await put(OTHER, "synthetic-far-token-555", 11);
  const logs: string[] = [];
  await wk(w, NOW, (l) => logs.push(l)).scheduled({}, env);
  const metaCalls = w.calls.filter((c) => c.host === "graph.facebook.com");
  assert.equal(metaCalls.length, 1);
  assert.equal(new URL(metaCalls[0].url).searchParams.get("fb_exchange_token"), LONG);
  const [a, b] = [w.rows.find((r) => r.brand_id === BRAND)!, w.rows.find((r) => r.brand_id === OTHER)!];
  assert.equal(a.status, "ok");
  assert.equal(await decryptCredential(a.ciphertext, KEY), RENEWED);
  assert.equal(Date.parse(a.updated_at) + 60 * DAY, NOW + 60 * DAY);
  assert.equal(await decryptCredential(b.ciphertext, KEY), "synthetic-far-token-555");
  assert.deepEqual(logs, ["meta refresh: renovados=1 fallidos=0"]);
  // Falla de Meta: la fila queda needs_reconnect y conserva su token.
  const w2 = world({ metaFail: true });
  w2.rows.push({ ...a, ciphertext: await encryptCredential(LONG, KEY, "dotted"), updated_at: new Date(NOW - 55 * DAY).toISOString() });
  await wk(w2).scheduled({}, env);
  assert.equal(w2.rows[0].status, "needs_reconnect");
  assert.equal(await decryptCredential(w2.rows[0].ciphertext, KEY), LONG);
  // Una fila needs_reconnect no se vuelve a intentar.
  await wk(w2).scheduled({}, env);
  assert.equal(w2.calls.filter((c) => c.host === "graph.facebook.com").length, 1);
});

test("S016-C6 los errores de la base y de Meta no filtran claves, tokens ni la URL", async () => {
  const sensitive = [env.META_APP_SECRET, env.STATE_SECRET, env.TOKEN_KEY, SERVICE_KEY, DB_URL, new URL(DB_URL).host, CODE, LONG, SHORT];
  const logs: string[] = [];
  const origError = console.error;
  const origLog = console.log;
  console.error = (...a: unknown[]) => void logs.push(a.join(" "));
  console.log = (...a: unknown[]) => void logs.push(a.join(" "));
  try {
    // Base caída en el callback: 502 genérico.
    const dbDown = world({ dbFail: true });
    const r1 = await wk(dbDown, NOW, (l) => logs.push(l)).fetch(get(await cbUrl(BRAND)), env);
    assert.equal(r1.status, 502);
    // Meta caído en el callback.
    const metaDown = world({ metaFail: true });
    const r2 = await wk(metaDown, NOW, (l) => logs.push(l)).fetch(get(await cbUrl(BRAND)), env);
    assert.equal(r2.status, 502);
    assert.equal(metaDown.rows.length, 0);
    // Base caída en el cron: se registra una línea genérica.
    await wk(dbDown, NOW, (l) => logs.push(l)).scheduled({}, env);
    // La capa de almacenamiento sola: el error no lleva clave ni URL.
    const err = await supabaseTokenStore({ url: DB_URL, key: SERVICE_KEY, fetch: dbDown.f }).list().catch((e: Error) => e.message);
    logs.push(String(err));
    const all = [await everything(r1), await everything(r2), ...logs].join("\n");
    for (const v of sensitive) assert.equal(all.includes(v), false, `aparece un valor sensible`);
    assert.equal(logs.length >= 2, true);
  } finally {
    console.error = origError;
    console.log = origLog;
  }
});
