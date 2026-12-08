import { test } from "node:test";
import assert from "node:assert/strict";
import type { CompleteOptions, LlmClient } from "../llm/client.ts";
import { formatFacts, weeklyFacts } from "./facts.ts";
import { templateReport } from "./template.ts";
import { weeklyReport } from "./weekly.ts";
import { loadCase } from "./fixtures.test-helpers.ts";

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

const input = loadCase("semana-buena").input;

const VALID = [
  "Semana del 23/11 al 29/11: vendiste $ 60.000 cobrados, +50% contra la semana anterior.",
  "«Retargeting» trajo compras a $ 1.000 cada una; «Remeras verano» a $ 2.000.",
  "Acción prioritaria: pasá presupuesto de «Remeras verano» a «Retargeting».",
].join("\n");
const INVENTED = VALID.replace("$ 60.000", "$ 75.300");

test("weekly con IA que inventa un número dos veces devuelve la plantilla", async () => {
  const { llm, prompts } = fakeLlm([INVENTED, INVENTED]);
  const r = await weeklyReport({ ...input, llm });
  assert.equal(prompts.length, 2);
  assert.equal(r.source, "plantilla");
  assert.equal(r.text, templateReport(weeklyFacts(input.orders, input.adDays, input.range)));
  assert.match(prompts[1].prompt, /75\.300/, "el reintento dice qué número se rechazó");
});

test("weekly con IA correcta devuelve el texto de la IA", async () => {
  const { llm, prompts } = fakeLlm([VALID]);
  const r = await weeklyReport({ ...input, llm });
  assert.equal(prompts.length, 1);
  assert.equal(r.source, "ia");
  assert.equal(r.text, VALID);
});

test("weekly con IA que se corrige en el reintento devuelve el texto de la IA", async () => {
  const { llm, prompts } = fakeLlm([INVENTED, VALID]);
  const r = await weeklyReport({ ...input, llm });
  assert.equal(prompts.length, 2);
  assert.equal(r.source, "ia");
  assert.equal(r.attempts, 2);
});

test("weekly con IA que no responde devuelve la plantilla", async () => {
  const { llm } = fakeLlm([new Error("LLM: no se pudo conectar")]);
  const r = await weeklyReport({ ...input, llm });
  assert.equal(r.source, "plantilla");
});

test("prompt: contiene los hechos y ningún dato crudo de API", async () => {
  const { llm, prompts } = fakeLlm([VALID]);
  await weeklyReport({ ...input, llm });
  const { prompt, opts } = prompts[0];
  const facts = formatFacts(weeklyFacts(input.orders, input.adDays, input.range));
  assert.ok(prompt.includes(JSON.stringify(facts, null, 2)), "el prompt lleva los hechos formateados");
  for (const v of [facts.ventasCobradas, facts.gastoAnuncios, facts.eficiencia, facts.costoPorCompra]) assert.ok(prompt.includes(v));
  const sent = `${prompt}\n${opts?.system ?? ""}`;
  for (const o of input.orders) {
    assert.ok(!sent.includes(o.id), `filtró el id de pedido ${o.id}`);
    assert.ok(!sent.includes(o.createdAt), "filtró una fecha cruda de pedido");
  }
  for (const d of input.adDays) assert.ok(!sent.includes(`"${d.campaignId}"`), "filtró un id de campaña");
  for (const raw of ["9999", "7777", "55555", "44444", "payment_status", "campaignId", "createdAt", "date_start", "actions"]) {
    assert.ok(!sent.includes(raw), `filtró el dato crudo ${raw}`);
  }
});
