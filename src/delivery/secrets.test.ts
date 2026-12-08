import { test } from "node:test";
import assert from "node:assert/strict";
import { telegramNotifier } from "./telegram.ts";
import { emailNotifier } from "./email.ts";

const TOKEN = "tok-secreto-sintetico-777";
const KEY = "key-secreta-sintetica-888";
const CHAT = "chat-sintetico-999";
const TO = "destino-sintetico@ejemplo.test";

// Un fetch que falla de las tres formas y cuyo error mismo contiene el secreto, como hacen algunos runtimes con la URL.
const failures: [string, typeof fetch][] = [
  ["red", (async (url: string) => {
    throw new Error(`fetch failed ${url} ${TOKEN} ${KEY}`);
  }) as unknown as typeof fetch],
  ["http", (async () => new Response(`eco ${TOKEN} ${KEY}`, { status: 500 })) as unknown as typeof fetch],
  ["ok-false", (async () => new Response(JSON.stringify({ ok: false, description: `${TOKEN} ${KEY}` }), { status: 400 })) as unknown as typeof fetch],
];

for (const [label, f] of failures) {
  test(`los errores no filtran tokens ni destinos (${label})`, async () => {
    const channels = [
      telegramNotifier({ token: TOKEN, chatId: CHAT, fetch: f }),
      emailNotifier({ apiKey: KEY, from: "a@ejemplo.test", to: TO, fetch: f }),
    ];
    for (const c of channels) {
      let seen = "";
      try {
        await c.send("hola");
      } catch (e) {
        seen = `${(e as Error).message}\n${(e as Error).stack}`;
      }
      assert.notEqual(seen, "", `${c.name} debía fallar`);
      for (const secret of [TOKEN, KEY, CHAT, TO]) assert.ok(!seen.includes(secret), `${c.name} filtró ${secret}`);
    }
  });
}
