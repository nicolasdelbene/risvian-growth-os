import { test } from "node:test";
import assert from "node:assert/strict";
import { telegramNotifier } from "./telegram.ts";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

test("telegram hace el POST correcto", async () => {
  const calls: { url: string; init: RequestInit }[] = [];
  const f = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return json({ ok: true });
  }) as unknown as typeof fetch;
  await telegramNotifier({ token: "tok-sintetico-1", chatId: "42", fetch: f }).send("hola");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://api.telegram.org/bottok-sintetico-1/sendMessage");
  assert.equal(calls[0].init.method, "POST");
  assert.deepEqual(JSON.parse(calls[0].init.body as string), { chat_id: "42", text: "hola" });
});

test("telegram lanza error ante ok: false", async () => {
  const f = (async () => json({ ok: false, description: "chat not found" })) as unknown as typeof fetch;
  await assert.rejects(telegramNotifier({ token: "tok-sintetico-1", chatId: "42", fetch: f }).send("hola"));
});
