// Spec 020 · paso de agentes del proceso diario. Datos sintéticos; un único `fetch` falso atiende
// Tiendanube, Meta y Telegram, y cualquier otra URL hace fallar el test (sin red real ni API de Anthropic).
import { test } from "node:test";
import assert from "node:assert/strict";
import { memoryRepository } from "../../../src/repo/memory.ts";
import { encryptCredential } from "../../../src/crypto/credentials.ts";
import { analyzeStore } from "../../../src/agents/store-analyst/index.ts";
import { memoryDirectory } from "./directory.ts";
import { memorySentStores } from "./store.ts";
import { runAllBrands, type RunDeps } from "./run.ts";
import { agentWindow, DEFAULT_ANALYSTS } from "./agents.ts";

const KEY = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))));
const BRAND = "00000000-0000-0000-0000-0000000020a1";
const RUN_AT = "2026-03-10T11:00:00Z";

type Sent = { url: string; text: string };

// Campaña que gasta sin comprar (alerta y regla 1 del Analista de Ads) y pedidos pendientes viejos
// (regla 4 del Analista de tienda) dentro de la ventana 2026-02-08 a 2026-03-09.
function fakeFetch(sent: Sent[], calls: string[]): typeof fetch {
  return (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    calls.push(url);
    if (/api\.tiendanube\.com\/v1\/store-1\//.test(url)) {
      return Response.json([
        { id: 901, created_at: "2026-03-01T10:00:00Z", payment_status: "pending", total: "1500", currency: "ARS" },
        { id: 902, created_at: "2026-03-02T10:00:00Z", payment_status: "pending", total: "2500", currency: "ARS" },
        { id: 903, created_at: "2026-03-05T10:00:00Z", payment_status: "paid", total: "1000", currency: "ARS" },
      ]);
    }
    if (/graph\.facebook\.com\/v[\d.]+\/act_1\/insights/.test(url)) {
      const data = [];
      for (let d = 2; d <= 9; d++) {
        data.push({ date_start: `2026-03-0${d}`, campaign_id: "c1", campaign_name: "Campaña sintética", spend: "20", account_currency: "ARS", actions: [] });
      }
      return Response.json({ data });
    }
    if (url.startsWith("https://api.telegram.org/")) {
      sent.push({ url, text: JSON.parse(String(init?.body)).text });
      return Response.json({ ok: true });
    }
    throw new Error("red real no permitida en tests");
  }) as typeof fetch;
}

async function setup() {
  const directory = memoryDirectory({
    brands: [{ brandId: BRAND, name: "Marca sintética", notify: { telegram: { chatId: "chat-sintetico" } } }],
    credentials: {
      [BRAND]: [
        { source: "tiendanube", ciphertext: await encryptCredential("tn-token-sintetico", KEY), storeOrAccountId: "store-1", status: "ok" },
        { source: "meta", ciphertext: await encryptCredential("meta-token-sintetico", KEY), storeOrAccountId: "act_1", status: "ok" },
      ],
    },
  });
  const repo = memoryRepository();
  const stores = memorySentStores();
  const sent: Sent[] = [];
  const calls: string[] = [];
  const logs: string[] = [];
  const deps = (over: Partial<RunDeps> = {}, iso = RUN_AT): RunDeps => ({
    directory,
    repo,
    sentStore: (b) => stores.for(b),
    key: KEY,
    channels: { TELEGRAM_BOT_TOKEN: "bot-sintetico" },
    fetch: fakeFetch(sent, calls),
    now: () => new Date(iso),
    log: (l) => logs.push(l),
    days: 40,
    ...over,
  });
  return { repo, sent, calls, logs, deps };
}

test("C1 la ventana de los agentes son los 30 días completos hasta el día anterior", () => {
  assert.deepEqual(agentWindow("2026-03-10"), { from: "2026-02-08", to: "2026-03-09" });
});

test("C1 el proceso diario guarda las recomendaciones de los dos agentes de la marca, todas propuestas", async () => {
  const { repo, sent, calls, deps } = await setup();
  const [r] = await runAllBrands(deps());
  assert.equal(r.sync, "ok");
  assert.equal(r.alert, "enviado");
  const recs = await repo.listRecommendations(BRAND);
  const agents = new Set(recs.map((x) => x.agent));
  assert.deepEqual([...agents].sort(), ["ads-analyst", "store-analyst"]);
  assert.ok(recs.every((x) => x.status === "proposed" && x.windowStart === "2026-02-08" && x.windowEnd === "2026-03-09"));
  assert.ok(recs.some((x) => x.rule === "spend-without-purchases" && x.subject === "c1"));
  assert.ok(recs.some((x) => x.rule === "stale-pending-orders"));
  assert.equal(r.agents.ads, recs.filter((x) => x.agent === "ads-analyst").length);
  assert.equal(r.agents.store, recs.filter((x) => x.agent === "store-analyst").length);
  assert.equal(sent.length, 1);
  // Sin IA configurada: ningún pedido a la API de Anthropic.
  assert.ok(!calls.some((u) => u.includes("anthropic")));
});

test("C1 con el Analista de Ads fallando, igual guarda las de tienda, envía el aviso y registra el error sin datos sensibles", async () => {
  const { repo, sent, logs, deps } = await setup();
  const [r] = await runAllBrands(
    deps({
      analysts: {
        ...DEFAULT_ANALYSTS,
        ads: async () => {
          throw new Error("falla sintética con meta-token-sintetico");
        },
      },
    }),
  );
  assert.equal(r.agents.ads, "error");
  assert.ok(typeof r.agents.store === "number" && r.agents.store > 0);
  assert.equal(r.alert, "enviado");
  assert.equal(sent.length, 1);
  const recs = await repo.listRecommendations(BRAND);
  assert.ok(recs.length > 0 && recs.every((x) => x.agent === "store-analyst"));
  assert.match(r.error ?? "", /analista de ads/);
  for (const text of [r.error ?? "", ...logs]) assert.ok(!text.includes("meta-token-sintetico"), "el token no aparece");
});

test("C1 con el Analista de tienda fallando, igual guarda las de Ads", async () => {
  const { repo, deps } = await setup();
  const [r] = await runAllBrands(
    deps({
      analysts: {
        ...DEFAULT_ANALYSTS,
        store: async () => {
          throw new Error("falla sintética");
        },
      },
    }),
  );
  assert.equal(r.agents.store, "error");
  const recs = await repo.listRecommendations(BRAND);
  assert.ok(recs.length > 0 && recs.every((x) => x.agent === "ads-analyst"));
});

test("C1 con IA configurada la redacción pasa por el LlmClient inyectado (falso, sin red)", async () => {
  const { repo, deps } = await setup();
  let prompts = 0;
  const llm = {
    async complete() {
      prompts++;
      return "no es JSON"; // la respuesta se rechaza y queda la plantilla
    },
  };
  await runAllBrands(deps({ llm }));
  assert.ok(prompts > 0);
  assert.ok((await repo.listRecommendations(BRAND)).length > 0);
});

test("C2 correr dos veces el mismo día no duplica recomendaciones ni pisa una decisión", async () => {
  const { repo, deps } = await setup();
  await runAllBrands(deps());
  const first = await repo.listRecommendations(BRAND);
  assert.ok(first.length >= 2);
  const decided = await repo.decideRecommendation(BRAND, first[0].id, "approved");
  assert.equal(decided.result, "ok");
  await runAllBrands(deps({}, "2026-03-10T18:30:00Z"));
  const second = await repo.listRecommendations(BRAND);
  assert.equal(second.length, first.length);
  assert.deepEqual(second.map((x) => x.id).sort(), first.map((x) => x.id).sort());
  assert.equal(second.find((x) => x.id === first[0].id)?.status, "approved");
});

test("C2 el analista es determinístico para la misma ventana: mismos ids", async () => {
  const orders = [{ id: "1", createdAt: "2026-03-01T10:00:00Z", status: "pending", total: 10, currency: "ARS" }];
  const range = agentWindow("2026-03-10");
  const a = await analyzeStore({ orders, params: { range }, now: "2026-03-10T11:00:00Z" });
  const b = await analyzeStore({ orders, params: { range }, now: "2026-03-10T18:00:00Z" });
  assert.deepEqual(a.recommendations.map((r) => r.id), b.recommendations.map((r) => r.id));
});
