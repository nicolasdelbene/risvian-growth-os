import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { CompleteOptions, LlmClient } from "../../llm/client.ts";
import { numbersIn } from "../../report/verify.ts";
import { analyze, analyzeAds, parseReply, recommendationId } from "./index.ts";
import { allowedNumbers, formatValue } from "./evidence.ts";
import { buildPrompt } from "./prompt.ts";
import { templateDraft } from "./template.ts";

const CASES = fileURLToPath(new URL("../../../evals/cases/ads-analyst/", import.meta.url));
const files = readdirSync(CASES).filter((f) => f.endsWith(".json")).sort();
const load = (name: string) => JSON.parse(readFileSync(`${CASES}${name}.json`, "utf8"));
const cases = files.map((f) => ({ name: f.replace(/\.json$/, ""), ...JSON.parse(readFileSync(CASES + f, "utf8")) }));
const NOW = "2026-11-30T12:00:00.000Z";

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

const run = (c: { input: { adDays: unknown[]; orders: unknown[]; range: { from: string; to: string } } }, llm?: LlmClient | null) =>
  analyzeAds({ adDays: c.input.adDays, orders: c.input.orders, params: { range: c.input.range }, llm, now: NOW });

// ---- C2 · los 8 casos sintéticos ----

test("C2 hay exactamente 8 casos sintéticos", () => {
  assert.equal(files.length, 8);
});

for (const c of cases) {
  test(`C2 caso ${c.name}: hallazgos y evidencia exactos`, () => {
    assert.equal(c.synthetic, true);
    const a = analyze(c.input.adDays, c.input.orders, { range: c.input.range });
    assert.deepEqual(a.findings, c.expected.findings);
    assert.deepEqual(a.ignored, c.expected.ignored);
  });
}

// ---- C3 · evidencia no vacía y todo número del texto en la evidencia ----

test("C3 en las 8 salidas cada recomendación tiene evidencia y sus números están en ella", async () => {
  let total = 0;
  for (const c of cases) {
    const out = await run(c, null);
    assert.equal(out.recommendations.length, c.expected.findings.length, c.name);
    for (const r of out.recommendations) {
      total++;
      assert.ok(r.evidence.length > 0, `${c.name}: ${r.id} sin evidencia`);
      const allowed = allowedNumbers(r.evidence);
      for (const n of numbersIn(`${r.title}\n${r.body}`)) assert.ok(allowed.has(n), `${c.name}: ${r.id} usa ${n}, que no está en la evidencia`);
      assert.equal(r.status, "proposed");
    }
  }
  assert.equal(total, 6);
});

// ---- C4 · IA que inventa → plantilla; IA correcta → texto de la IA ----

const caseR1 = load("regla-1-gasto-sin-compras");
const goodReply = (body: string) =>
  JSON.stringify({ recomendaciones: [{ id: "r1", titulo: "Pausá «Prospección frío»", cuerpo: body, prioridad: 1 }] });
const VALID = goodReply("Del 23/11 al 29/11 gastó $ 6.000 sin una sola compra, cuando en la cuenta una compra cuesta $ 3.750. Pausala hoy.");
const INVENTED = goodReply("Del 23/11 al 29/11 gastó $ 6.400 sin una sola compra. Pausala hoy.");

test("C4 con IA que inventa un número dos veces el texto es de plantilla", async () => {
  const { llm, prompts } = fakeLlm([INVENTED, INVENTED]);
  const out = await run(caseR1, llm);
  assert.equal(prompts.length, 2);
  assert.equal(out.source, "plantilla");
  const expected = templateDraft(analyze(caseR1.input.adDays, [], { range: caseR1.input.range }).findings[0]);
  assert.equal(out.recommendations[0].title, expected.title);
  assert.equal(out.recommendations[0].body, expected.body);
  assert.match(prompts[1].prompt, /6\.400/, "el reintento dice qué número se rechazó");
});

test("C4 con IA correcta el texto es el de la IA", async () => {
  const { llm, prompts } = fakeLlm([VALID]);
  const out = await run(caseR1, llm);
  assert.equal(prompts.length, 1);
  assert.equal(out.source, "ia");
  assert.equal(out.recommendations[0].title, "Pausá «Prospección frío»");
  assert.match(out.recommendations[0].body, /\$ 6\.000/);
});

// ---- C5 · el prompt lleva la evidencia y ningún dato crudo ----

test("C5 prompt: contiene la evidencia y ningún dato crudo de API", async () => {
  const c = load("regla-4-caida-de-compras");
  const { llm, prompts } = fakeLlm([new Error("LLM: no se pudo conectar")]);
  const out = await run(c, llm);
  assert.ok(prompts.length >= 1);
  const p = prompts[0].prompt + (prompts[0].opts?.system ?? "");
  for (const r of out.recommendations) for (const e of r.evidence) {
    assert.ok(p.includes(formatValue(e)), `falta el valor ${formatValue(e)}`);
    assert.ok(p.includes(e.label), `falta la etiqueta ${e.label}`);
  }
  for (const o of c.input.orders) assert.ok(!p.includes(o.id), `el prompt trae el id de pedido ${o.id}`);
  for (const d of c.input.adDays) {
    assert.ok(!p.includes(d.campaignId), `el prompt trae el id de campaña ${d.campaignId}`);
    assert.ok(!p.includes(d.date), `el prompt trae la fecha cruda ${d.date}`);
  }
  for (const k of ["campaignId", "campaignName", "spend", "purchases", "createdAt", "total", "status", "purchases-drop"]) {
    assert.ok(!p.includes(k), `el prompt trae el campo crudo ${k}`);
  }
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
  const a = analyze(caseR1.input.adDays, [], { range: caseR1.input.range, thresholds: { minSpend: 7000 } });
  assert.equal(a.findings.length, 0);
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
  assert.equal(r.id, recommendationId("spend-without-purchases", "2026-11-23", "cmp-pro-102"));
  assert.equal(r.agent, "ads-analyst");
  assert.equal(r.windowStart, "2026-11-23");
  assert.equal(r.windowEnd, "2026-11-29");
  assert.equal(r.status, "proposed");
  assert.equal(r.createdAt, NOW);
  assert.equal(r.priority, 1);
});

test("la IA ordena por prioridad; prioridades repetidas o ids desconocidos se rechazan", async () => {
  const findings = analyze(caseR1.input.adDays, [], { range: caseR1.input.range }).findings;
  const two = [...findings, ...findings];
  const bad = JSON.stringify({
    recomendaciones: [
      { id: "r1", titulo: "a", cuerpo: "b", prioridad: 1 },
      { id: "r2", titulo: "a", cuerpo: "b", prioridad: 1 },
      { id: "r9", titulo: "a", cuerpo: "b", prioridad: 2 },
    ],
  });
  const r = parseReply(bad, two);
  assert.ok("problems" in r);
  assert.ok(r.problems.some((p) => p.includes("r9")));
  assert.ok(r.problems.some((p) => p.includes("prioridades")));
  assert.ok("problems" in parseReply("no es json", findings));
});

test("el prompt trae la evidencia escrita y el motivo del reintento", () => {
  const findings = analyze(caseR1.input.adDays, [], { range: caseR1.input.range }).findings;
  const p = buildPrompt(findings, ["r1: números que no están en su evidencia: 6.400"]);
  assert.match(p, /\$ 6\.000/);
  assert.match(p, /23\/11 al 29\/11/);
  assert.match(p, /6\.400/);
});
