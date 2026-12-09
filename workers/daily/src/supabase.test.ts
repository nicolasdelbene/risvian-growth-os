// PostgREST simulado con un `fetch` falso: forma de las peticiones y errores sin secretos. Datos sintéticos.
import { test } from "node:test";
import assert from "node:assert/strict";
import { supabaseSentStore, textHash } from "./store.ts";
import { supabaseDirectory } from "./directory.ts";
import { parseEnv, seedBrandCredentials } from "./seed.ts";
import { decryptCredential } from "../../../src/crypto/credentials.ts";

const URL_ = "https://proyecto-sintetico.ejemplo.test";
const SERVICE = "service-key-canary-333";
const BRAND = "00000000-0000-0000-0000-0000000000b1";

type Call = { url: string; method: string; headers: Record<string, string>; body?: string };
function recorder(reply: (c: Call) => Response) {
  const calls: Call[] = [];
  const f = (async (input: string, init: RequestInit) => {
    const c = { url: String(input), method: String(init.method), headers: init.headers as Record<string, string>, body: init.body as string | undefined };
    calls.push(c);
    return reply(c);
  }) as unknown as typeof fetch;
  return { calls, f };
}

test("supabaseSentStore consulta y guarda (brand_id, day, hash) sin el texto", async () => {
  const rows = new Set<string>();
  const { calls, f } = recorder((c) => {
    if (c.method === "POST") {
      for (const r of JSON.parse(c.body!)) rows.add(`${r.brand_id}|${r.day}|${r.hash}`);
      return new Response(null, { status: 201 });
    }
    const u = new URL(c.url);
    const key = `${u.searchParams.get("brand_id")!.slice(3)}|${u.searchParams.get("day")!.slice(3)}|${u.searchParams.get("hash")!.slice(3)}`;
    return Response.json(rows.has(key) ? [{ hash: "x" }] : []);
  });
  const store = supabaseSentStore({ url: URL_, key: SERVICE, fetch: f, brandId: BRAND });
  assert.equal(await store.has("2026-03-10", "aviso"), false);
  await store.add("2026-03-10", "aviso");
  assert.equal(await store.has("2026-03-10", "aviso"), true);
  assert.equal(await store.has("2026-03-11", "aviso"), false);
  const post = calls.find((c) => c.method === "POST")!;
  assert.match(post.url, /\/rest\/v1\/sent_alerts\?on_conflict=brand_id,day,hash$/);
  assert.match(post.headers.Prefer, /ignore-duplicates/);
  assert.deepEqual(JSON.parse(post.body!), [{ brand_id: BRAND, day: "2026-03-10", hash: await textHash("aviso") }]);
  assert.ok(calls.every((c) => !c.url.includes("aviso") && !(c.body ?? "").includes("aviso")));
});

test("supabaseDirectory lee marcas activas, credenciales y cambia el estado; errores sin secretos", async () => {
  const { calls, f } = recorder((c) => {
    if (c.url.includes("/brands?")) return Response.json([{ brand_id: BRAND, name: "Marca B", notify: { telegram: { chatId: "c-1" }, email: {} } }]);
    if (c.method === "GET") return Response.json([{ source: "meta", ciphertext: "x", store_or_account_id: "act_1", status: "ok" }]);
    return new Response(null, { status: 204 });
  });
  const dir = supabaseDirectory({ url: URL_, key: SERVICE, fetch: f });
  assert.deepEqual(await dir.listActiveBrands(), [{ brandId: BRAND, name: "Marca B", notify: { telegram: { chatId: "c-1" } } }]);
  assert.match(calls[0].url, /brands\?active=is\.true/);
  assert.deepEqual(await dir.listCredentials(BRAND), [{ source: "meta", ciphertext: "x", storeOrAccountId: "act_1", status: "ok" }]);
  await dir.setCredentialStatus(BRAND, "meta", "needs_reconnect", "2026-03-10T11:00:00.000Z");
  const patch = calls.at(-1)!;
  assert.equal(patch.method, "PATCH");
  assert.match(patch.url, /brand_credentials\?brand_id=eq\.[0-9a-f-]+&source=eq\.meta$/);
  assert.deepEqual(JSON.parse(patch.body!), { status: "needs_reconnect", updated_at: "2026-03-10T11:00:00.000Z" });

  const down = supabaseDirectory({ url: URL_, key: SERVICE, fetch: (async () => new Response(`eco ${SERVICE}`, { status: 500 })) as unknown as typeof fetch });
  await assert.rejects(down.listActiveBrands(), (e: Error) => !e.message.includes(SERVICE) && /Supabase respondió 500/.test(e.message));
});

test("seedBrandCredentials guarda cifrado, nunca el token en claro, y reporta solo nombres", async () => {
  const key = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))));
  const env = parseEnv(
    [
      `SUPABASE_URL=${URL_}`,
      `SUPABASE_SERVICE_KEY="${SERVICE}"`,
      `CRED_ENC_KEY=${key}`,
      "TN_STORE_ID=store-9",
      "TN_ACCESS_TOKEN=tn-seed-canary-444",
      "META_AD_ACCOUNT_ID=act_9",
      "META_ACCESS_TOKEN=meta-seed-canary-555",
      "# comentario",
    ].join("\n"),
  );
  assert.equal(env.SUPABASE_SERVICE_KEY, SERVICE);
  const { calls, f } = recorder(() => new Response(null, { status: 201 }));
  const r = await seedBrandCredentials({ env, brandId: BRAND, fetch: f });
  assert.deepEqual(r, { missing: [], loaded: ["tiendanube", "meta"] });
  assert.equal(calls.length, 1);
  assert.ok(!calls[0].body!.includes("canary"));
  const rows = JSON.parse(calls[0].body!);
  assert.equal(await decryptCredential(rows[1].ciphertext, key), "meta-seed-canary-555");
  assert.equal(rows[0].store_or_account_id, "store-9");
  assert.ok(!JSON.stringify(r).includes("canary"));

  const partial = await seedBrandCredentials({ env: { ...env, META_ACCESS_TOKEN: "" }, brandId: BRAND, fetch: f });
  assert.deepEqual(partial.missing, ["META_ACCESS_TOKEN"]);
});
