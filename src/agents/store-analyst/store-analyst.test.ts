import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { CompleteOptions, LlmClient } from "../../llm/client.ts";
import { numbersIn } from "../../report/verify.ts";
import { memoryRepository } from "../../repo/memory.ts";
import { supabaseRepository } from "../../repo/supabase.ts";
import { analyze, analyzeStore, recommendationId } from "./index.ts";
import { allowedNumbers, formatValue } from "./evidence.ts";
import { buildPrompt } from "./prompt.ts";
import { templateDraft } from "./template.ts";

const CASES = fileURLToPath(new URL("../../../evals/cases/store-analyst/", import.meta.url));
const files = readdirSync(CASES).filter((f) => f.endsWith(".json")).sort();
const load = (name: string) => JSON.parse(readFileSync(`${CASES}${name}.json`, "utf8"));
const cases = files.map((f) => ({ name: f.replace(/\.json$/, ""), ...JSON.parse(readFileSync(CASES + f, "utf8")) }));
const NOW = "2026-11-30T12:00:00.000Z";
const BRAND = "00000000-0000-0000-0000-00000000000a";

/** LlmClient fake: responde en orden y guarda cada prompt. */
function fakeLlm(replies: (string | Error)[]) {
  const prompts: { prompt: string; opts?: CompleteOptions }[] = [];
  const llm: LlmClient = {
    async complete(prompt, opts) {
      prompts.push({ prompt, opts });
      const r = replies[Math.min(prompts.length - 1, replies.length - 1)];
      if (r instanceof Error) throw r;
      return r;
    },
  };
  return { llm, prompts };
}

const run = (c: { input: { orders: unknown[]; range: { from: string; to: string } } }, llm?: LlmClient | null) =>
  analyzeStore({ orders: c.input.orders, params: { range: c.input.range }, llm, now: NOW });

// ---- C2 · los 8 casos sintéticos ----

test("C2 hay exactamente 8 casos sintéticos", () => {
  assert.equal(files.length, 8);
});

for (const c of cases) {
  test(`C2 caso ${c.name}: hallazgos y evidencia exactos`, () => {
    assert.equal(c.synthetic, true);
    const a = analyze(c.input.orders, { range: c.input.range });
    assert.deepEqual(a.findings, c.expected.findings);
    assert.deepEqual(a.ignored, c.expected.ignored);
  });
}

// ---- C3 · evidencia no vacía y todo número del texto en la evidencia ----

test("C3 en las 8 salidas cada recomendación es store-analyst, proposed, con evidencia y sus números están en ella", async () => {
  let total = 0;
  for (const c of cases) {
    const out = await run(c, null);
    assert.equal(out.recommendations.length, c.expected.findings.length, c.name);
    for (const r of out.recommendations) {
      total++;
      assert.equal(r.agent, "store-analyst");
      assert.equal(r.status, "proposed");
      assert.ok(r.evidence.length > 0, `${c.name}: ${r.id} sin evidencia`);
      const allowed = allowedNumbers(r.evidence);
      for (const n of numbersIn(`${r.title}\n${r.body}`)) assert.ok(allowed.has(n), `${c.name}: ${r.id} usa ${n}, que no está en la evidencia`);
    }
  }
  assert.equal(total, 7);
});

// ---- C4 · IA que inventa → plantilla; IA correcta → texto de la IA ----

const caseR1 = load("regla-1-tasa-pendientes");
const reply = (body: string) =>
  JSON.stringify({ recomendaciones: [{ id: "r1", titulo: "Probá cada medio de pago", cuerpo: body, prioridad: 1 }] });
const VALID = reply("Del 23/11 al 29/11 quedaron 4 de 12 pedidos pendientes (33%), por $ 44.000. Probá una compra con cada medio de pago.");
const INVENTED = reply("Del 23/11 al 29/11 quedaron 4 de 12 pedidos pendientes, por $ 47.500. Probá una compra con cada medio de pago.");

test("C4 con IA que inventa un número dos veces el texto es de plantilla", async () => {
  const { llm, prompts } = fakeLlm([INVENTED, INVENTED]);
  const out = await run(caseR1, llm);
  assert.equal(prompts.length, 2);
  assert.equal(out.source, "plantilla");
  const expected = templateDraft(analyze(caseR1.input.orders, { range: caseR1.input.range }).findings[0]);
  assert.equal(out.recommendations[0].title, expected.title);
  assert.equal(out.recommendations[0].body, expected.body);
  assert.match(prompts[1].prompt, /47\.500/, "el reintento dice qué número se rechazó");
});

test("C4 con IA correcta el texto es el de la IA", async () => {
  const { llm, prompts } = fakeLlm([VALID]);
  const out = await run(caseR1, llm);
  assert.equal(prompts.length, 1);
  assert.equal(out.source, "ia");
  assert.equal(out.recommendations[0].title, "Probá cada medio de pago");
  assert.match(out.recommendations[0].body, /\$ 44\.000/);
});

// ---- C5 · el prompt lleva la evidencia y ningún dato crudo ----

test("C5 prompt: contiene la evidencia y ningún dato crudo de API ni la lista de pedidos", async () => {
  const c = load("una-sola-semana");
  const { llm, prompts } = fakeLlm([new Error("LLM: no se pudo conectar")]);
  const out = await run(c, llm);
  assert.ok(prompts.length >= 1);
  assert.ok(out.analysis.findings.some((f) => (f.followUp ?? []).length > 0), "el caso trae una lista de pedidos a seguir");
  const p = prompts[0].prompt + (prompts[0].opts?.system ?? "");
  for (const r of out.recommendations) for (const e of r.evidence) {
    assert.ok(p.includes(formatValue(e)), `falta el valor ${formatValue(e)}`);
    assert.ok(p.includes(e.label), `falta la etiqueta ${e.label}`);
  }
  for (const o of c.input.orders) {
    assert.ok(!p.includes(o.id), `el prompt trae el id de pedido ${o.id}`);
    assert.ok(!p.includes(o.createdAt), `el prompt trae la fecha cruda ${o.createdAt}`);
    assert.ok(!p.includes(o.createdAt.slice(0, 10)), `el prompt trae el día crudo ${o.createdAt.slice(0, 10)}`);
  }
  // `"id"` sí aparece: es el id local `rN` del hallazgo; los ids de pedido se chequean arriba.
  for (const k of ["createdAt", "status", "total", "currency", "orderId", "ageDays", "followUp"]) {
    assert.ok(!p.includes(`"${k}"`), `el prompt trae el campo crudo ${k}`);
  }
  for (const rule of ["pending-rate", "ticket-drop", "paid-orders-drop", "stale-pending-orders"]) assert.ok(!p.includes(rule));
});

// ---- C6 · guardar dos veces no duplica filas ----

test("C6 memoria: guardar dos veces las recomendaciones del agente no duplica filas", async () => {
  const repo = memoryRepository();
  const out = await run(load("una-sola-semana"), null);
  assert.equal(out.recommendations.length, 2);
  await repo.saveRecommendations(BRAND, out.recommendations);
  const again = await run(load("una-sola-semana"), fakeLlm([new Error("sin IA")]).llm);
  await repo.saveRecommendations(BRAND, again.recommendations);
  const rows = await repo.listRecommendations(BRAND);
  assert.equal(rows.length, 2);
  assert.deepEqual(new Set(rows.map((r) => r.id)), new Set(out.recommendations.map((r) => r.id)));
});

test("C6 supabase: el guardado pide ignorar duplicados por (brand_id, rule, window_start, subject)", async () => {
  const stored = new Map<string, unknown>();
  const urls: string[] = [];
  const f = (async (url: string, init: RequestInit) => {
    urls.push(url);
    assert.match((init.headers as Record<string, string>).Prefer, /resolution=ignore-duplicates/);
    for (const r of JSON.parse(init.body as string)) {
      const k = [r.brand_id, r.rule, r.window_start, r.subject].join("|");
      if (!stored.has(k)) stored.set(k, r);
    }
    return new Response(null, { status: 201 });
  }) as unknown as typeof fetch;
  const repo = supabaseRepository({ url: "https://proyecto-sintetico.supabase.test", key: "clave-sintetica-no-real-123", fetch: f });
  const out = await run(load("una-sola-semana"), null);
  await repo.saveRecommendations(BRAND, out.recommendations);
  await repo.saveRecommendations(BRAND, out.recommendations);
  assert.equal(stored.size, 2);
  for (const u of urls) assert.match(u, /on_conflict=brand_id,rule,window_start,subject$/);
});

// ---- C7 · el agente nunca hace red ----

test("C7 el agente no llama a fetch en ninguno de los 8 casos", async () => {
  const original = globalThis.fetch;
  const calls: unknown[] = [];
  globalThis.fetch = (async (...a: unknown[]) => {
    calls.push(a);
    throw new Error("sin red");
  }) as typeof fetch;
  try {
    for (const c of cases) await run(c, fakeLlm([VALID]).llm);
  } finally {
    globalThis.fetch = original;
  }
  assert.equal(calls.length, 0);
});

// ---- Comportamiento adicional ----

test("los umbrales se cambian por parámetro", () => {
  const r = caseR1.input.range;
  assert.equal(analyze(caseR1.input.orders, { range: r, thresholds: { pendingRatePct: 40 } }).findings.length, 0);
  const stale = analyze(load("regla-4-pendientes-viejos").input.orders, { range: r, thresholds: { staleDays: 6 } }).findings[0];
  assert.deepEqual(stale.followUp!.map((f) => f.orderId), ["ord-s4-03"]);
});

test("divisor cero con umbrales en cero no rompe ni inventa hallazgos", () => {
  const c = load("divisor-cero");
  const a = analyze(c.input.orders, { range: c.input.range, thresholds: { minOrdersForRate: 0, minPaidOrders: 0 } });
  assert.deepEqual(a.findings, []);
});

test("la lista para seguimiento solo trae id, día, antigüedad y total", () => {
  const f = analyze(load("regla-4-pendientes-viejos").input.orders, { range: caseR1.input.range }).findings[0];
  for (const item of f.followUp!) assert.deepEqual(Object.keys(item).sort(), ["ageDays", "day", "orderId", "total"]);
});

test("sin hallazgos no se llama a la IA", async () => {
  const { llm, prompts } = fakeLlm([VALID]);
  const out = await run(load("sin-hallazgos"), llm);
  assert.equal(prompts.length, 0);
  assert.equal(out.source, "sin-hallazgos");
  assert.deepEqual(out.recommendations, []);
});

test("la IA que no responde deja la plantilla", async () => {
  const { llm } = fakeLlm([new Error("LLM: la API respondió 500")]);
  const out = await run(caseR1, llm);
  assert.equal(out.source, "plantilla");
  assert.equal(out.problems.length, 2);
});

test("la recomendación lleva id de idempotencia, ventana, estado y fecha", async () => {
  const out = await run(caseR1, null);
  const r = out.recommendations[0];
  assert.equal(r.id, recommendationId("pending-rate", "2026-11-23", "store"));
  assert.equal(r.windowStart, "2026-11-23");
  assert.equal(r.windowEnd, "2026-11-29");
  assert.equal(r.createdAt, NOW);
  assert.equal(r.priority, 1);
});

test("la plantilla ordena: caída de cobrados, tasa de pendientes, pendientes viejos, ticket", async () => {
  const out = await run(load("una-sola-semana"), null);
  assert.deepEqual(out.recommendations.map((r) => r.rule), ["pending-rate", "stale-pending-orders"]);
});

test("el prompt trae la evidencia escrita y el motivo del reintento", () => {
  const findings = analyze(caseR1.input.orders, { range: caseR1.input.range }).findings;
  const p = buildPrompt(findings, ["r1: números que no están en su evidencia: 47.500"]);
  assert.match(p, /\$ 44\.000/);
  assert.match(p, /23\/11 al 29\/11/);
  assert.match(p, /47\.500/);
});
