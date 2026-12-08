import { test } from "node:test";
import assert from "node:assert/strict";
import { memoryRepository } from "./memory.ts";
import { supabaseRepository } from "./supabase.ts";
import type { RecommendationRecord } from "./repository.ts";

const A = "00000000-0000-0000-0000-00000000000a";
const B = "00000000-0000-0000-0000-00000000000b";
const URL_ = "https://proyecto-sintetico.supabase.test";
const KEY = "clave-sintetica-no-real-123";

const rec = (over: Partial<RecommendationRecord> = {}): RecommendationRecord => ({
  id: "spend-without-purchases:2026-11-23:cmp-x-1",
  agent: "ads-analyst",
  rule: "spend-without-purchases",
  subject: "cmp-x-1",
  title: "Pausá «X»",
  body: "Gastó $ 6.000 sin compras.",
  priority: 1,
  status: "proposed",
  evidence: [{ label: "Gasto de «X»", value: 6000, unit: "ARS", source: "meta", window: { from: "2026-11-23", to: "2026-11-29" } }],
  windowStart: "2026-11-23",
  windowEnd: "2026-11-29",
  createdAt: "2026-11-30T12:00:00.000Z",
  ...over,
});

test("C6 memoria: guardar dos veces las mismas recomendaciones no duplica filas", async () => {
  const repo = memoryRepository();
  const list = [rec(), rec({ id: "purchases-drop:2026-11-23:account", rule: "purchases-drop", subject: "account", priority: 2 })];
  await repo.saveRecommendations(A, list);
  await repo.saveRecommendations(A, list);
  // Misma clave con otro texto (segunda corrida del agente): tampoco duplica y no pisa la primera.
  await repo.saveRecommendations(A, [rec({ body: "Otro texto.", createdAt: "2026-12-01T12:00:00.000Z" })]);
  const rows = await repo.listRecommendations(A);
  assert.equal(rows.length, 2);
  assert.deepEqual(rows.find((r) => r.subject === "cmp-x-1"), rec());
});

test("C6 supabase: el guardado ignora duplicados por (brand_id, rule, window_start, subject)", async () => {
  const calls: { url: string; init: RequestInit }[] = [];
  const stored = new Map<string, unknown>();
  const f = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    // Simula la restricción única de la migración 0006 con `resolution=ignore-duplicates`.
    for (const r of JSON.parse(init.body as string)) {
      const k = [r.brand_id, r.rule, r.window_start, r.subject].join("|");
      if (!stored.has(k)) stored.set(k, r);
    }
    return new Response(null, { status: 201 });
  }) as unknown as typeof fetch;
  const repo = supabaseRepository({ url: URL_, key: KEY, fetch: f });
  await repo.saveRecommendations(A, [rec()]);
  await repo.saveRecommendations(A, [rec()]);
  assert.equal(stored.size, 1);
  for (const c of calls) {
    assert.equal(c.url, `${URL_}/rest/v1/recommendations?on_conflict=brand_id,rule,window_start,subject`);
    assert.equal(c.init.method, "POST");
    assert.match((c.init.headers as Record<string, string>).Prefer, /resolution=ignore-duplicates/);
    const row = JSON.parse(c.init.body as string)[0];
    assert.equal(row.brand_id, A);
    assert.equal(row.status, "proposed");
    assert.deepEqual(row.evidence, rec().evidence);
  }
});

test("las recomendaciones de una marca no se leen desde otra", async () => {
  const repo = memoryRepository();
  await repo.saveRecommendations(A, [rec()]);
  assert.deepEqual(await repo.listRecommendations(B), []);
});

test("supabase: la lectura filtra por brand_id y mapea a RecommendationRecord", async () => {
  const calls: string[] = [];
  const r = rec();
  const row = {
    brand_id: A, id: r.id, agent: r.agent, rule: r.rule, subject: r.subject, title: r.title, body: r.body,
    priority: 1, status: "proposed", evidence: r.evidence, window_start: r.windowStart, window_end: r.windowEnd, created_at: r.createdAt,
  };
  const f = (async (url: string) => {
    calls.push(url);
    return new Response(JSON.stringify([row]), { status: 200 });
  }) as unknown as typeof fetch;
  const repo = supabaseRepository({ url: URL_, key: KEY, fetch: f });
  assert.deepEqual(await repo.listRecommendations(A), [r]);
  assert.match(calls[0], new RegExp(`^${URL_}/rest/v1/recommendations\\?brand_id=eq\\.${A}&`));
});
