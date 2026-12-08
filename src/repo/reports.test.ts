// Spec 013: `saveReport` / `listReports`. Datos sintéticos, sin red.
import { test } from "node:test";
import assert from "node:assert/strict";
import { memoryRepository } from "./memory.ts";
import { supabaseRepository } from "./supabase.ts";
import type { ReportRecord } from "./repository.ts";
import { weeklyFacts } from "../report/facts.ts";

const A = "00000000-0000-0000-0000-0000000000c1";
const B = "00000000-0000-0000-0000-0000000000c2";
const KEY = "clave-sintetica-no-real-456";
const URL_ = "https://proyecto-sintetico.supabase.test";

const facts = weeklyFacts([], [], { from: "2026-03-09", to: "2026-03-15" });
const report = (weekStart: string, extra: Partial<ReportRecord> = {}): ReportRecord => ({
  weekStart,
  status: "generated",
  body: "Texto sintético.\nAcción prioritaria: nada.",
  source: "template",
  facts,
  createdAt: "2026-03-16T11:00:00.000Z",
  sentAt: null,
  ...extra,
});

test("R1 memoria: guardar dos veces la misma semana deja una fila y la segunda la actualiza", async () => {
  const repo = memoryRepository();
  await repo.saveReport(A, report("2026-03-09"));
  await repo.saveReport(A, report("2026-03-09", { sentAt: "2026-03-16T11:00:01.000Z" }));
  await repo.saveReport(A, report("2026-03-02"));
  const rows = await repo.listReports(A);
  assert.deepEqual(rows.map((r) => r.weekStart), ["2026-03-02", "2026-03-09"]);
  assert.equal(rows[1].sentAt, "2026-03-16T11:00:01.000Z");
});

test("R1 memoria: una marca nunca lee los informes de otra", async () => {
  const repo = memoryRepository();
  await repo.saveReport(A, report("2026-03-09"));
  assert.deepEqual(await repo.listReports(B), []);
});

test("R1 Supabase: upsert sobre (brand_id, week_start) y lectura filtrada por brand_id; errores sin la clave", async () => {
  const calls: { url: string; init: RequestInit }[] = [];
  const row = { brand_id: A, week_start: "2026-03-09", status: "skipped", body: null, source: null, facts, created_at: "2026-03-16T11:00:00+00:00", sent_at: null };
  const f = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return init.method === "GET" ? Response.json([row]) : new Response(null, { status: 201 });
  }) as unknown as typeof fetch;
  const repo = supabaseRepository({ url: URL_, key: KEY, fetch: f });
  await repo.saveReport(A, report("2026-03-09", { sentAt: "2026-03-16T11:00:01.000Z" }));
  assert.equal(calls[0].url, `${URL_}/rest/v1/reports?on_conflict=brand_id,week_start`);
  assert.match((calls[0].init.headers as Record<string, string>).Prefer, /resolution=merge-duplicates/);
  const sent = JSON.parse(calls[0].init.body as string)[0];
  assert.equal(sent.brand_id, A);
  assert.equal(sent.week_start, "2026-03-09");
  assert.equal(sent.source, "template");
  assert.equal(sent.sent_at, "2026-03-16T11:00:01.000Z");
  assert.deepEqual(sent.facts, facts);

  const [read] = await repo.listReports(A);
  assert.match(calls[1].url, new RegExp(`reports\\?brand_id=eq\\.${A}&`));
  assert.deepEqual(read, { weekStart: "2026-03-09", status: "skipped", body: null, source: null, facts, createdAt: "2026-03-16T11:00:00+00:00", sentAt: null });

  const down = supabaseRepository({ url: URL_, key: KEY, fetch: (async () => new Response(KEY, { status: 500 })) as unknown as typeof fetch });
  await assert.rejects(down.listReports(A), (e: Error) => /Supabase respondió 500 \(reports\)/.test(e.message) && !e.message.includes(KEY));
});
