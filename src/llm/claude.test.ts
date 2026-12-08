import { test } from "node:test";
import assert from "node:assert/strict";
import { claudeClient, claudeFromEnv } from "./claude.ts";

const KEY = "clave-sintetica-de-prueba-4242";
const MODEL = "modelo-sintetico-desde-config";

function fakeFetch(respond: () => Response | Promise<Response>) {
  const calls: { url: string; init: RequestInit }[] = [];
  const f = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return respond();
  }) as unknown as typeof fetch;
  return { f, calls };
}

const okBody = () => new Response(JSON.stringify({ content: [{ type: "text", text: "hola" }] }), { status: 200 });

test("claude arma la petición correcta: URL, cabeceras y modelo desde configuración", async () => {
  const { f, calls } = fakeFetch(okBody);
  const llm = claudeFromEnv({ ANTHROPIC_API_KEY: KEY, LLM_MODEL: MODEL }, f);
  const out = await llm.complete("el prompt", { system: "la voz", maxTokens: 300 });
  assert.equal(out, "hola");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://api.anthropic.com/v1/messages");
  assert.equal(calls[0].init.method, "POST");
  const h = calls[0].init.headers as Record<string, string>;
  assert.equal(h["x-api-key"], KEY);
  assert.equal(h["anthropic-version"], "2023-06-01");
  assert.equal(h["content-type"], "application/json");
  const body = JSON.parse(String(calls[0].init.body));
  assert.equal(body.model, MODEL);
  assert.equal(body.max_tokens, 300);
  assert.equal(body.system, "la voz");
  assert.deepEqual(body.messages, [{ role: "user", content: "el prompt" }]);
});

test("claude sin LLM_MODEL falla nombrando la variable, sin valores", () => {
  assert.throws(() => claudeFromEnv({ ANTHROPIC_API_KEY: KEY }, fakeFetch(okBody).f), (e: Error) => {
    assert.match(e.message, /LLM_MODEL/);
    assert.ok(!e.message.includes(KEY));
    return true;
  });
});

const failures: [string, () => Response | Promise<Response>][] = [
  ["red", () => Promise.reject(new Error(`fetch failed x-api-key=${KEY}`))],
  ["http", () => new Response(`{"error":"invalid x-api-key ${KEY}"}`, { status: 401 })],
  ["sin texto", () => new Response(JSON.stringify({ content: [], echo: KEY }), { status: 200 })],
];

for (const [label, respond] of failures) {
  test(`claude lanza error genérico sin filtrar la clave (${label})`, async () => {
    const llm = claudeClient({ apiKey: KEY, model: MODEL, fetch: fakeFetch(respond).f });
    let seen = "";
    try {
      await llm.complete("x");
    } catch (e) {
      seen = `${(e as Error).message}\n${(e as Error).stack}`;
    }
    assert.notEqual(seen, "", "debía fallar");
    assert.match(seen, /^LLM: /);
    assert.ok(!seen.includes(KEY), "filtró la clave");
  });
}
