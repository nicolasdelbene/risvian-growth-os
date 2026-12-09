import { test } from "node:test";
import assert from "node:assert/strict";
import { supabaseRepository } from "./supabase.ts";

const URL_ = "https://proyecto-sintetico.supabase.test";
const KEY = "clave-sintetica-no-real-123";
const BRAND = "00000000-0000-0000-0000-00000000000a";

interface Call {
  url: string;
  init: RequestInit;
}

function fake(respond: (c: Call) => Response | Promise<Response>) {
  const calls: Call[] = [];
  const f = (async (url: string, init: RequestInit) => {
    const c = { url, init };
    calls.push(c);
    return respond(c);
  }) as unknown as typeof fetch;
  return { calls, f };
}

test("el upsert arma URL, cabeceras y cuerpo con brand_id", async () => {
  const { calls, f } = fake(() => new Response(null, { status: 201 }));
  const repo = supabaseRepository({ url: `${URL_}/`, key: KEY, fetch: f });
  await repo.upsertOrders(BRAND, [{ id: "1", createdAt: "2026-01-01T00:00:00Z", status: "paid", total: 10, currency: "ARS" }]);
  await repo.upsertAdDays(BRAND, [{ date: "2026-01-01", campaignId: "c1", campaignName: "C", spend: 1, purchases: 0, currency: "ARS" }]);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, `${URL_}/rest/v1/orders?on_conflict=brand_id,id`);
  assert.equal(calls[1].url, `${URL_}/rest/v1/ad_days?on_conflict=brand_id,date,campaign_id`);
  for (const c of calls) {
    const h = c.init.headers as Record<string, string>;
    assert.equal(c.init.method, "POST");
    assert.equal(h.apikey, KEY);
    assert.equal(h.Authorization, `Bearer ${KEY}`);
    assert.match(h.Prefer, /resolution=merge-duplicates/);
    assert.equal(JSON.parse(c.init.body as string)[0].brand_id, BRAND);
  }
});

test("la lectura filtra por brand_id y mapea a los tipos normalizados", async () => {
  const { calls, f } = fake(
    () =>
      new Response(
        JSON.stringify([{ brand_id: BRAND, id: "1", created_at: "2026-01-01T00:00:00Z", status: "paid", total: "10.5", currency: "ARS" }]),
        { status: 200 },
      ),
  );
  const repo = supabaseRepository({ url: URL_, key: KEY, fetch: f });
  const rows = await repo.listOrders(BRAND);
  assert.deepEqual(rows, [{ id: "1", createdAt: "2026-01-01T00:00:00Z", status: "paid", total: 10.5, currency: "ARS" }]);
  assert.match(calls[0].url, new RegExp(`^${URL_}/rest/v1/orders\\?brand_id=eq\\.${BRAND}&`));
  assert.equal(calls[0].init.method, "GET");
});

const failures: [string, typeof fetch][] = [
  ["red", (async (url: string) => {
    throw new Error(`fetch failed ${url} ${KEY}`);
  }) as unknown as typeof fetch],
  ["http", (async () => new Response(`eco ${KEY}`, { status: 500 })) as unknown as typeof fetch],
];

for (const [label, f] of failures) {
  test(`el error ante falla es genérico y no filtra la clave (${label})`, async () => {
    const repo = supabaseRepository({ url: URL_, key: KEY, fetch: f });
    for (const op of [
      () => repo.upsertOrders(BRAND, [{ id: "1", createdAt: "x", status: "paid", total: 1, currency: "ARS" }]),
      () => repo.listAlerts(BRAND),
    ]) {
      await assert.rejects(op, (e: Error) => {
        assert.ok(!e.message.includes(KEY));
        assert.ok(!e.message.includes(URL_));
        return true;
      });
    }
  });
}
