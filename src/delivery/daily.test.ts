import { test } from "node:test";
import assert from "node:assert/strict";
import { runDaily } from "./daily.ts";
import type { SentStore } from "./store.ts";
import type { AdDay } from "../types.ts";

const TOKEN = "tok-secreto-sintetico-777";
const CHAT = "123456789";
const EMAIL_TO = "destino-sintetico@ejemplo.test";
const env = {
  TELEGRAM_BOT_TOKEN: TOKEN,
  TELEGRAM_CHAT_ID: CHAT,
  RESEND_API_KEY: "key-secreta-sintetica-888",
  EMAIL_FROM: "origen@ejemplo.test",
  EMAIL_TO,
};
const days = (n: number, purchases: number): AdDay[] =>
  Array.from({ length: n }, (_, i) => ({
    date: `2026-01-0${i + 1}`,
    campaignId: "c1",
    campaignName: "Campaña sintética",
    spend: 10,
    purchases,
    currency: "ARS",
  }));
const store = (): SentStore => ({ has: () => false, add: () => {} });

function harness(argv: string[], ads: AdDay[], f?: typeof fetch) {
  const calls: string[] = [];
  const lines: string[] = [];
  const fake = f ?? ((async (url: string) => {
    calls.push(url);
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  }) as unknown as typeof fetch);
  const run = () =>
    runDaily({ argv, env, loadAdDays: async () => ads, fetch: fake, store: store(), today: "2026-01-08", log: (l) => lines.push(l) });
  return { calls, lines, run };
}

test("sin --send no llama a ningún canal y no imprime token ni destino completo", async () => {
  const h = harness([], days(3, 0));
  assert.equal(await h.run(), 0);
  assert.equal(h.calls.length, 0);
  const out = h.lines.join("\n");
  assert.ok(out.includes("Campaña sintética"));
  assert.ok(out.includes("Sin --send"));
  for (const secret of [TOKEN, CHAT, EMAIL_TO, env.RESEND_API_KEY]) assert.ok(!out.includes(secret));
});

test("con --send entrega por Telegram, el primer canal", async () => {
  const h = harness(["--send"], days(3, 0));
  assert.equal(await h.run(), 0);
  assert.equal(h.calls.length, 1);
  assert.ok(h.calls[0].startsWith("https://api.telegram.org/"));
});

test("con --send y todos los canales caídos sale con código distinto de 0 sin filtrar secretos", async () => {
  const f = (async () => new Response("{}", { status: 500 })) as unknown as typeof fetch;
  const h = harness(["--send"], days(3, 0), f);
  assert.notEqual(await h.run(), 0);
  const out = h.lines.join("\n");
  for (const secret of [TOKEN, CHAT, EMAIL_TO, env.RESEND_API_KEY]) assert.ok(!out.includes(secret));
});

test("con --send y sin hallazgos no envía nada", async () => {
  const h = harness(["--send"], days(3, 2));
  assert.equal(await h.run(), 0);
  assert.equal(h.calls.length, 0);
});
