// Spec 013. Datos sintéticos. Ninguna llamada sale a la red: un único `fetch` falso atiende Tiendanube, Meta,
// Telegram y Resend; la IA es un `LlmClient` falso. Los nombres de test empiezan con `W<n>`, el criterio que prueban.
import { test } from "node:test";
import assert from "node:assert/strict";
import { memoryRepository } from "../../../src/repo/memory.ts";
import type { LlmClient } from "../../../src/llm/client.ts";
import { templateReport } from "../../../src/report/template.ts";
import { encryptCredential } from "../../../src/crypto/credentials.ts";
import { memoryDirectory, type ActiveBrand, type CredentialRow } from "./directory.ts";
import { previousWeek, runWeeklyForAllBrands, type WeeklyDeps } from "./weekly.ts";
import { DAILY_CRON, WEEKLY_CRON, pickJob, runScheduled, type Env } from "./index.ts";

const KEY = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))));
const BOT = "bot-sintetico-canary-311";
const RESEND = "resend-sintetico-canary-322";
const LLM_KEY = "llm-key-sintetica-canary-333";
const CHANNELS = { TELEGRAM_BOT_TOKEN: BOT, RESEND_API_KEY: RESEND, EMAIL_FROM: "informes@ejemplo.test" };

const ids = ["00000000-0000-0000-0000-0000000000b1", "00000000-0000-0000-0000-0000000000b2", "00000000-0000-0000-0000-0000000000b3"];
const tnToken = (i: number) => `tn-token-canary-w${i}`;
const metaToken = (i: number) => `meta-token-canary-w${i}`;
const chat = (i: number) => `chat-canary-w${i}`;
const mail = (i: number) => `duena-w${i}@ejemplo.test`;

// Lunes 16/3/2026 11:00 UTC: la semana informada es del lunes 9/3 al domingo 15/3.
const MONDAY = "2026-03-16T11:00:00Z";
const NEXT_MONDAY = "2026-03-23T11:00:00Z";

/** "ok": ventas y gasto en la semana. "empty": ni ventas ni gasto. Un número: la fuente responde con ese estado. */
type Behavior = "ok" | "empty" | 500;

interface World {
  tn: Behavior[];
  meta: Behavior[];
  telegramDown?: boolean;
  sent: { channel: string; dest: string; text: string }[];
}

function fakeFetch(w: World): typeof fetch {
  return (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    let m = url.match(/api\.tiendanube\.com\/v1\/store-w(\d)\//);
    if (m) {
      const b = w.tn[Number(m[1])];
      if (typeof b === "number") return new Response(`eco ${tnToken(Number(m[1]))}`, { status: b });
      if (b === "empty") return Response.json([]);
      return Response.json([
        { id: 1, created_at: "2026-03-10T10:00:00Z", payment_status: "paid", total: "60000", currency: "ARS" },
        { id: 2, created_at: "2026-03-14T10:00:00Z", payment_status: "paid", total: "40000", currency: "ARS" },
        // Semana siguiente (16/3 al 22/3), para la corrida del lunes 23/3.
        { id: 3, created_at: "2026-03-18T10:00:00Z", payment_status: "paid", total: "30000", currency: "ARS" },
      ]);
    }
    m = url.match(/graph\.facebook\.com\/v21\.0\/act_w(\d)\/insights/);
    if (m) {
      const b = w.meta[Number(m[1])];
      if (typeof b === "number") return new Response(`eco ${metaToken(Number(m[1]))}`, { status: b });
      if (b === "empty") return Response.json({ data: [] });
      return Response.json({
        data: [
          { date_start: "2026-03-11", campaign_id: "c1", campaign_name: "Campaña A", spend: "15000", account_currency: "ARS", actions: [{ action_type: "purchase", value: "2" }] },
          { date_start: "2026-03-12", campaign_id: "c2", campaign_name: "Campaña B", spend: "5000", account_currency: "ARS", actions: [] },
          { date_start: "2026-03-18", campaign_id: "c1", campaign_name: "Campaña A", spend: "8000", account_currency: "ARS", actions: [{ action_type: "purchase", value: "1" }] },
        ],
      });
    }
    if (url.startsWith("https://api.telegram.org/")) {
      if (w.telegramDown) throw new Error(`fetch failed ${url}`);
      const body = JSON.parse(String(init?.body));
      w.sent.push({ channel: "telegram", dest: body.chat_id, text: body.text });
      return Response.json({ ok: true });
    }
    if (url.startsWith("https://api.resend.com/")) {
      const body = JSON.parse(String(init?.body));
      w.sent.push({ channel: "email", dest: body.to, text: body.text });
      return Response.json({ id: "x" });
    }
    throw new Error("red real no permitida en tests");
  }) as typeof fetch;
}

async function setup(n: number) {
  const brands: ActiveBrand[] = [];
  const credentials: Record<string, CredentialRow[]> = {};
  for (let i = 0; i < n; i++) {
    brands.push({ brandId: ids[i], name: `Marca ${i}`, notify: { telegram: { chatId: chat(i) }, email: { to: mail(i) } } });
    credentials[ids[i]] = [
      { source: "tiendanube", ciphertext: await encryptCredential(tnToken(i), KEY), storeOrAccountId: `store-w${i}`, status: "ok" },
      { source: "meta", ciphertext: await encryptCredential(metaToken(i), KEY), storeOrAccountId: `act_w${i}`, status: "ok" },
    ];
  }
  const directory = memoryDirectory({ brands, credentials });
  const repo = memoryRepository();
  const logs: string[] = [];
  const deps = (w: World, iso: string, llm: LlmClient | null = null): WeeklyDeps => ({
    directory,
    repo,
    key: KEY,
    channels: CHANNELS,
    fetch: fakeFetch(w),
    llm,
    secrets: [LLM_KEY],
    now: () => new Date(iso),
    log: (l) => logs.push(l),
    days: 21,
  });
  return { repo, logs, deps };
}

const world = (tn: Behavior[], meta: Behavior[]): World => ({ tn, meta, sent: [] });

/** IA falsa: guarda los prompts y devuelve siempre el mismo texto. */
function fakeLlm(text: string | (() => never)) {
  const prompts: string[] = [];
  const llm: LlmClient = {
    async complete(prompt) {
      prompts.push(prompt);
      return typeof text === "string" ? text : text();
    },
  };
  return { llm, prompts };
}

test("W1 previousWeek: lunes a domingo anterior completos en UTC, sea cual sea el día de la corrida", () => {
  assert.deepEqual(previousWeek(new Date(MONDAY)), { from: "2026-03-09", to: "2026-03-15" });
  assert.deepEqual(previousWeek(new Date("2026-03-16T00:00:00Z")), { from: "2026-03-09", to: "2026-03-15" });
  assert.deepEqual(previousWeek(new Date("2026-03-22T23:59:59Z")), { from: "2026-03-09", to: "2026-03-15" }, "domingo: la semana en curso no está completa");
  assert.deepEqual(previousWeek(new Date(NEXT_MONDAY)), { from: "2026-03-16", to: "2026-03-22" });
  assert.deepEqual(previousWeek(new Date("2027-01-04T11:00:00Z")), { from: "2026-12-28", to: "2027-01-03" }, "cruza el año");
});

test("W2 tres marcas, una con Meta caído: las otras dos generan, guardan y envían; la fallida queda registrada", async () => {
  const { repo, logs, deps } = await setup(3);
  const w = world(["ok", "ok", "ok"], ["ok", 500, "ok"]);
  const results = await runWeeklyForAllBrands(deps(w, MONDAY));
  assert.deepEqual(results.map((r) => r.outcome), ["enviado", "error", "enviado"]);
  for (const i of [0, 2]) {
    const reports = await repo.listReports(ids[i]);
    assert.equal(reports.length, 1);
    assert.equal(reports[0].weekStart, "2026-03-09");
    assert.equal(reports[0].status, "generated");
    assert.ok(reports[0].sentAt, "queda marcado como enviado");
    assert.equal(reports[0].facts.sales, 100000);
    assert.equal(reports[0].facts.spend, 20000);
    assert.ok(w.sent.some((s) => s.dest === chat(i) && s.text === reports[0].body));
  }
  assert.equal((await repo.listReports(ids[1])).length, 0);
  assert.ok(!w.sent.some((s) => s.dest === chat(1) || s.dest === mail(1)));
  assert.match(results[1].error ?? "", /Meta/);
  const runs = await repo.listSyncRuns(ids[1]);
  assert.equal(runs.at(-1)?.status, "error", "la falla queda en sync_runs");
  assert.ok(logs.some((l) => l.includes(ids[1]) && l.includes("error")), "y en el log de la corrida");
});

test("W3 segunda corrida de la misma semana no duplica ni reenvía; la semana siguiente genera otro", async () => {
  const { repo, deps } = await setup(2);
  const w = world(["ok", "ok"], ["ok", "ok"]);
  await runWeeklyForAllBrands(deps(w, MONDAY));
  const sentFirst = w.sent.length;
  const rowsFirst = JSON.stringify([await repo.listReports(ids[0]), await repo.listReports(ids[1])]);
  assert.equal(sentFirst, 2);
  const again = await runWeeklyForAllBrands(deps(w, "2026-03-16T15:00:00Z"));
  assert.deepEqual(again.map((r) => r.outcome), ["ya-enviado", "ya-enviado"]);
  assert.equal(w.sent.length, sentFirst, "no reenvía");
  assert.equal(JSON.stringify([await repo.listReports(ids[0]), await repo.listReports(ids[1])]), rowsFirst, "no cambia filas");

  await runWeeklyForAllBrands(deps(w, NEXT_MONDAY));
  const reports = await repo.listReports(ids[0]);
  assert.deepEqual(reports.map((r) => r.weekStart), ["2026-03-09", "2026-03-16"]);
  assert.equal(w.sent.length, sentFirst + 2);
});

test("W3 un informe guardado cuyo envío falló se reenvía en la corrida siguiente con el mismo texto", async () => {
  const { repo, deps } = await setup(1);
  const down: World = { ...world(["ok"], ["ok"]), telegramDown: true };
  // Telegram caído y sin clave de Resend: ningún canal acepta.
  const first = await runWeeklyForAllBrands({ ...deps(down, MONDAY), channels: { TELEGRAM_BOT_TOKEN: BOT } });
  assert.equal(first[0].outcome, "error");
  const saved = await repo.listReports(ids[0]);
  assert.equal(saved.length, 1);
  assert.equal(saved[0].sentAt, null);
  const up = world(["ok"], ["ok"]);
  const second = await runWeeklyForAllBrands(deps(up, "2026-03-16T12:00:00Z"));
  assert.equal(second[0].outcome, "enviado");
  assert.equal(up.sent.length, 1);
  assert.equal(up.sent[0].text, saved[0].body);
  const after = await repo.listReports(ids[0]);
  assert.equal(after.length, 1);
  assert.ok(after[0].sentAt);
});

test("W4 sin credenciales del modelo el informe es de plantilla y source = template", async () => {
  const { repo, deps } = await setup(1);
  const w = world(["ok"], ["ok"]);
  const [r] = await runWeeklyForAllBrands(deps(w, MONDAY, null));
  assert.equal(r.outcome, "enviado");
  assert.equal(r.source, "template");
  const [saved] = await repo.listReports(ids[0]);
  assert.equal(saved.source, "template");
  assert.equal(saved.body, templateReport(saved.facts));
});

test("W5 IA que inventa un número: se guarda la plantilla; IA correcta: source = ai", async () => {
  const bad = await setup(1);
  const liar = fakeLlm("Vendiste $ 999.999 esta semana.\nAcción prioritaria: seguí así.");
  await runWeeklyForAllBrands(bad.deps(world(["ok"], ["ok"]), MONDAY, liar.llm));
  const [lie] = await bad.repo.listReports(ids[0]);
  assert.equal(liar.prompts.length, 2, "un reintento y después plantilla");
  assert.equal(lie.source, "template");
  assert.equal(lie.body, templateReport(lie.facts));
  assert.ok(!lie.body!.includes("999.999"));

  const good = await setup(1);
  const text = "Vendiste $ 100.000 en 2 pedidos y gastaste $ 20.000 en anuncios.\nAcción prioritaria: pausá «Campaña B».";
  const honest = fakeLlm(text);
  const w = world(["ok"], ["ok"]);
  const [r] = await runWeeklyForAllBrands(good.deps(w, MONDAY, honest.llm));
  assert.equal(r.source, "ai");
  const [saved] = await good.repo.listReports(ids[0]);
  assert.equal(saved.source, "ai");
  assert.equal(saved.body, text);
  assert.equal(w.sent[0].text, saved.body);
  assert.ok(!honest.prompts[0].includes("store-w0") && !honest.prompts[0].includes(tnToken(0)), "al modelo no llegan ids ni tokens");
});

test("W6 semana sin ventas ni gasto: no se envía y queda skipped; la segunda corrida tampoco envía", async () => {
  const { repo, deps } = await setup(1);
  const w = world(["empty"], ["empty"]);
  const llm = fakeLlm("no debería llamarse\nAcción prioritaria: nada.");
  const [r] = await runWeeklyForAllBrands(deps(w, MONDAY, llm.llm));
  assert.equal(r.outcome, "skipped");
  assert.equal(w.sent.length, 0);
  assert.equal(llm.prompts.length, 0);
  const [saved] = await repo.listReports(ids[0]);
  assert.equal(saved.status, "skipped");
  assert.equal(saved.body, null);
  assert.equal(saved.source, null);
  assert.equal(saved.sentAt, null);
  const [again] = await runWeeklyForAllBrands(deps(w, "2026-03-16T13:00:00Z"));
  assert.equal(again.outcome, "skipped");
  assert.equal(w.sent.length, 0);
  assert.equal((await repo.listReports(ids[0])).length, 1);
});

test("W7 el despacho por event.cron elige diario o semanal", async () => {
  assert.equal(pickJob(DAILY_CRON), "daily");
  assert.equal(pickJob(WEEKLY_CRON), "weekly");
  assert.equal(pickJob("0 12 * * *"), null);
  assert.equal(pickJob(undefined), null);
  const env: Env = { SUPABASE_URL: "https://proyecto-sintetico.supabase.test", SUPABASE_SERVICE_KEY: "svc-canary", CRED_ENC_KEY: KEY };
  const calls: string[] = [];
  const run = {
    daily: async () => (calls.push("daily"), []),
    weekly: async (d: WeeklyDeps) => (calls.push(`weekly llm=${d.llm ? "si" : "no"}`), []),
  };
  const noNet = (() => Promise.reject(new Error("red real no permitida"))) as unknown as typeof fetch;
  const logs: string[] = [];
  assert.equal(await runScheduled(DAILY_CRON, env, noNet, (l) => logs.push(l), run), "daily");
  assert.equal(await runScheduled(WEEKLY_CRON, env, noNet, (l) => logs.push(l), run), "weekly");
  assert.equal(await runScheduled(WEEKLY_CRON, { ...env, ANTHROPIC_API_KEY: LLM_KEY, LLM_MODEL: "modelo-sintetico" }, noNet, (l) => logs.push(l), run), "weekly");
  assert.equal(await runScheduled("* * * * *", env, noNet, (l) => logs.push(l), run), null);
  assert.deepEqual(calls, ["daily", "weekly llm=no", "weekly llm=si"]);
  assert.ok(logs.some((l) => l.includes("cron sin corrida asignada")));
});

test("W9 ningún token, clave ni destino aparece en logs, resultados ni filas, aunque las fallas los arrastren", async () => {
  const { repo, logs, deps } = await setup(3);
  const w: World = { ...world(["ok", 500, "ok"], [500, "ok", "ok"]), telegramDown: true };
  const llmDown = fakeLlm(() => {
    throw new Error(`LLM: la API respondió 401 ${LLM_KEY}`);
  });
  // Marcas 0 y 1: un conector responde con el token en el cuerpo. Marca 2: Telegram cae y sale por email.
  // La IA falla con la clave en el mensaje.
  const results = await runWeeklyForAllBrands(deps(w, MONDAY, llmDown.llm));
  const rows = JSON.stringify(await Promise.all(ids.map((id) => repo.listReports(id))));
  const runs = JSON.stringify(await Promise.all(ids.map((id) => repo.listSyncRuns(id))));
  const out = [JSON.stringify(results), logs.join("\n"), rows, runs].join("\n");
  const canaries = [KEY, BOT, RESEND, LLM_KEY, ...[0, 1, 2].flatMap((i) => [tnToken(i), metaToken(i), chat(i), mail(i)])];
  for (const c of canaries) assert.ok(!out.includes(c), `aparece un valor de prueba: ${c.slice(0, 6)}…`);
  assert.deepEqual(results.map((r) => r.outcome), ["error", "error", "enviado"]);
});
