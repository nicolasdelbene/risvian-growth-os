// Spec 021: ad_days.purchase_value por PostgREST falso, sin red. Aparte de supabase.test.ts, que cuenta S005-C4.
import { test } from "node:test";
import assert from "node:assert/strict";
import { supabaseRepository } from "./supabase.ts";

test("S021 ad_days guarda purchase_value (null si no se midió) y al leer un null queda ausente", async () => {
  const bodies: string[] = [];
  const f = (async (_input: string | URL | Request, init?: RequestInit) => {
    if (init?.method === "POST") {
      bodies.push(String(init.body));
      return new Response(null, { status: 201 });
    }
    return Response.json([
      { date: "2026-01-01", campaign_id: "c1", campaign_name: "C", spend: "10", purchases: 1, purchase_value: "25.5", currency: "ARS" },
      { date: "2026-01-02", campaign_id: "c1", campaign_name: "C", spend: "10", purchases: 1, purchase_value: null, currency: "ARS" },
    ]);
  }) as typeof fetch;
  const repo = supabaseRepository({ url: "https://base.ejemplo.test", key: "clave-sintetica", fetch: f });
  await repo.upsertAdDays("b", [
    { date: "2026-01-01", campaignId: "c1", campaignName: "C", spend: 10, purchases: 1, purchaseValue: 25.5, currency: "ARS" },
    { date: "2026-01-02", campaignId: "c1", campaignName: "C", spend: 10, purchases: 1, currency: "ARS" },
  ]);
  assert.deepEqual((JSON.parse(bodies[0]) as { purchase_value: number | null }[]).map((r) => r.purchase_value), [25.5, null]);
  const read = await repo.listAdDays("b");
  assert.equal(read[0].purchaseValue, 25.5);
  assert.ok(!("purchaseValue" in read[1]));
});
