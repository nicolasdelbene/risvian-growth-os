import assert from "node:assert/strict";
import { test } from "node:test";
import { refreshIfDue } from "./refresh.ts";
import { route } from "./index.ts";
import { memoryStore } from "./store.ts";
import { decryptCredential, encryptCredential } from "../../../src/crypto/credentials.ts";

const decrypt = (k: string, p: string) => decryptCredential(p, k);
const encrypt = (k: string, p: string) => encryptCredential(p, k, "dotted");
import { signState } from "./state.ts";
import type { Env } from "./oauth.ts";

// Todos los valores son sintéticos.
const KEY = Buffer.alloc(32, 7).toString("base64");
const env: Env = {
  META_APP_ID: "123456789",
  META_APP_SECRET: "synthetic-app-secret-zzz",
  STATE_SECRET: "synthetic-state-secret-yyy",
  TOKEN_KEY: KEY,
  REDIRECT_URI: "https://example.test/oauth/meta/callback",
};
const NOW = Date.UTC(2026, 11, 8);
const DAY = 24 * 3600 * 1000;
const SHORT = "synthetic-short-token-111";
const LONG = "synthetic-long-token-222";
const CODE = "synthetic-code-333";

function fakeMeta(opts: { fail?: boolean } = {}) {
  const calls: string[] = [];
  const f = (async (input: string | URL | Request) => {
    const url = String(input);
    calls.push(url);
    if (opts.fail) return new Response(`error con ${env.META_APP_SECRET} y ${CODE}`, { status: 400 });
    const q = new URL(url).searchParams;
    const token = q.get("grant_type") === "fb_exchange_token" ? LONG : SHORT;
    return Response.json({ access_token: token, token_type: "bearer", expires_in: 60 * 86400 });
  }) as typeof fetch;
  return { f, calls };
}

const get = (path: string) => new Request(`https://example.test${path}`);
const everything = async (r: Response) => `${await r.clone().text()}${[...r.headers].join("|")}`;

test("C2 start redirige con ads_read, redirect_uri y state verificable", async () => {
  const m = fakeMeta();
  const res = await route(get("/oauth/meta/start?brand=nikita"), env, { fetch: m.f, store: memoryStore(), now: () => NOW });
  assert.equal(res.status, 302);
  const loc = new URL(res.headers.get("location")!);
  assert.equal(loc.origin + loc.pathname, "https://www.facebook.com/v27.0/dialog/oauth");
  assert.equal(loc.searchParams.get("scope"), "ads_read");
  assert.equal(loc.searchParams.get("redirect_uri"), env.REDIRECT_URI);
  assert.equal(loc.searchParams.get("client_id"), env.META_APP_ID);
  // El state verifica: el callback con ese state y un código llega a Meta.
  const cb = await route(get(`/oauth/meta/callback?code=${CODE}&state=${encodeURIComponent(loc.searchParams.get("state")!)}`), env, { fetch: m.f, store: memoryStore(), now: () => NOW + 1000 });
  assert.equal(cb.status, 200);
  assert.equal(m.calls.length > 0, true);
  // Sin marca válida no hay redirección.
  const bad = await route(get("/oauth/meta/start?brand=%3Cscript%3E"), env, { fetch: m.f, store: memoryStore(), now: () => NOW });
  assert.equal(bad.status, 400);
});

test("C3 callback con state alterado o vencido responde 400 y no llama a Meta", async () => {
  const m = fakeMeta();
  const deps = { fetch: m.f, store: memoryStore(), now: () => NOW };
  const good = await signState(env.STATE_SECRET, "nikita", NOW);
  const tampered = `${good.slice(0, -2)}${good.endsWith("AA") ? "BB" : "AA"}`;
  const otherBrand = `${(await signState(env.STATE_SECRET, "otra", NOW)).split(".")[0]}.${good.split(".")[1]}`;
  const expired = await signState(env.STATE_SECRET, "nikita", NOW - 11 * 60 * 1000);
  const foreign = await signState("otro-secreto", "nikita", NOW);
  for (const state of [tampered, otherBrand, expired, foreign, "", "basura"]) {
    const res = await route(get(`/oauth/meta/callback?code=${CODE}&state=${encodeURIComponent(state)}`), env, deps);
    assert.equal(res.status, 400, `state ${state.slice(0, 8)}`);
  }
  assert.equal(m.calls.length, 0);
  assert.equal((await deps.store.list()).length, 0);
});

test("C4 callback válido guarda el token cifrado y responde 200", async () => {
  const m = fakeMeta();
  const store = memoryStore();
  const state = await signState(env.STATE_SECRET, "nikita", NOW);
  const res = await route(get(`/oauth/meta/callback?code=${CODE}&state=${encodeURIComponent(state)}`), env, { fetch: m.f, store, now: () => NOW + 1000 });
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type")!, /text\/html/);
  assert.match(await res.text(), /conectada/);
  assert.equal(m.calls.length, 2);
  const rec = (await store.get("nikita"))!;
  assert.equal(rec.needsReconnect, false);
  assert.equal(JSON.stringify(rec).includes(LONG), false);
  assert.equal(JSON.stringify(rec).includes(SHORT), false);
  assert.equal(await decrypt(KEY, rec.ciphertext), LONG);
  assert.equal(rec.expiresAt, NOW + 1000 + 60 * DAY);
});

test("C5 falla del canje responde 502 sin filtrar detalle", async () => {
  const m = fakeMeta({ fail: true });
  const store = memoryStore();
  const state = await signState(env.STATE_SECRET, "nikita", NOW);
  const res = await route(get(`/oauth/meta/callback?code=${CODE}&state=${encodeURIComponent(state)}`), env, { fetch: m.f, store, now: () => NOW });
  assert.equal(res.status, 502);
  const all = await everything(res);
  for (const secret of [env.META_APP_SECRET, CODE, "error con"]) assert.equal(all.includes(secret), false);
  assert.equal((await store.list()).length, 0);
});

test("C6 refreshIfDue renueva solo los que vencen en menos de 10 días", async () => {
  const store = memoryStore();
  const mk = async (brand: string, expiresAt: number, needsReconnect = false) =>
    store.put({ brand, ciphertext: await encrypt(KEY, `old-${brand}`), expiresAt, needsReconnect });
  await mk("pronto", NOW + 9 * DAY);
  await mk("lejos", NOW + 11 * DAY);
  await mk("roto", NOW + 1 * DAY, true);
  const m = fakeMeta();
  const out = await refreshIfDue(store, NOW, { fetch: m.f, app: { appId: env.META_APP_ID, appSecret: env.META_APP_SECRET }, key: KEY });
  assert.deepEqual(out, { refreshed: ["pronto"], failed: [] });
  assert.equal(m.calls.length, 1);
  assert.equal(new URL(m.calls[0]).searchParams.get("fb_exchange_token"), "old-pronto");
  const pronto = (await store.get("pronto"))!;
  assert.equal(await decrypt(KEY, pronto.ciphertext), LONG);
  assert.equal(pronto.expiresAt, NOW + 60 * DAY);
  assert.equal((await store.get("lejos"))!.expiresAt, NOW + 11 * DAY);
  assert.equal(await decrypt(KEY, (await store.get("lejos"))!.ciphertext), "old-lejos");
});

test("C6 refreshIfDue marca needs_reconnect ante falla", async () => {
  const store = memoryStore();
  await store.put({ brand: "pronto", ciphertext: await encrypt(KEY, "old-pronto"), expiresAt: NOW + 2 * DAY, needsReconnect: false });
  const out = await refreshIfDue(store, NOW, { fetch: fakeMeta({ fail: true }).f, app: { appId: env.META_APP_ID, appSecret: env.META_APP_SECRET }, key: KEY });
  assert.deepEqual(out, { refreshed: [], failed: ["pronto"] });
  const rec = (await store.get("pronto"))!;
  assert.equal(rec.needsReconnect, true);
  assert.equal(await decrypt(KEY, rec.ciphertext), "old-pronto");
});

test("C7 los valores de prueba no aparecen en respuestas ni errores", async () => {
  const secrets = [env.META_APP_SECRET, env.STATE_SECRET, env.TOKEN_KEY, CODE, SHORT, LONG];
  const logs: string[] = [];
  const orig = { log: console.log, error: console.error, warn: console.warn };
  console.log = console.error = console.warn = (...a: unknown[]) => void logs.push(a.join(" "));
  try {
    const state = await signState(env.STATE_SECRET, "nikita", NOW);
    const q = `code=${CODE}&state=${encodeURIComponent(state)}`;
    const responses = [
      await route(get(`/oauth/meta/callback?${q}`), env, { fetch: fakeMeta().f, store: memoryStore(), now: () => NOW }),
      await route(get(`/oauth/meta/callback?${q}`), env, { fetch: fakeMeta({ fail: true }).f, store: memoryStore(), now: () => NOW }),
      await route(get(`/oauth/meta/callback?${q}`), env, { fetch: fakeMeta().f, store: memoryStore(), now: () => NOW + 11 * 60 * 1000 }),
      await route(get(`/oauth/meta/callback?code=${CODE}&state=x`), env, { fetch: fakeMeta().f, store: memoryStore(), now: () => NOW }),
      await route(get("/nada"), env, { fetch: fakeMeta().f, store: memoryStore(), now: () => NOW }),
    ];
    // Un store que falla al guardar tampoco filtra.
    const broken = { ...memoryStore(), put: async () => { throw new Error(`boom ${LONG} ${env.TOKEN_KEY}`); } };
    responses.push(await route(get(`/oauth/meta/callback?${q}`), env, { fetch: fakeMeta().f, store: broken, now: () => NOW }));
    assert.deepEqual(responses.map((r) => r.status), [200, 502, 400, 400, 404, 502]);
    for (const r of responses) {
      const all = await everything(r);
      for (const s of [...secrets, state]) assert.equal(all.includes(s), false);
    }
    // refreshIfDue solo devuelve marcas.
    const store = memoryStore();
    await store.put({ brand: "pronto", ciphertext: await encrypt(KEY, "old"), expiresAt: NOW, needsReconnect: false });
    const out = JSON.stringify(await refreshIfDue(store, NOW, { fetch: fakeMeta({ fail: true }).f, app: { appId: "1", appSecret: env.META_APP_SECRET }, key: KEY }));
    for (const s of secrets) assert.equal(out.includes(s), false);
  } finally {
    Object.assign(console, orig);
  }
  for (const l of logs) for (const s of secrets) assert.equal(l.includes(s), false);
});
