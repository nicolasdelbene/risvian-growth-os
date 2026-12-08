import { test } from "node:test";
import assert from "node:assert/strict";
import { emailNotifier } from "./email.ts";

test("email hace el POST correcto a Resend", async () => {
  const calls: { url: string; init: RequestInit }[] = [];
  const f = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response("{}", { status: 200 });
  }) as unknown as typeof fetch;
  await emailNotifier({ apiKey: "key-sintetica-1", from: "a@ejemplo.test", to: "b@ejemplo.test", fetch: f }).send("hola");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://api.resend.com/emails");
  assert.equal(calls[0].init.method, "POST");
  assert.equal((calls[0].init.headers as Record<string, string>).Authorization, "Bearer key-sintetica-1");
  const body = JSON.parse(calls[0].init.body as string);
  assert.equal(body.from, "a@ejemplo.test");
  assert.equal(body.to, "b@ejemplo.test");
  assert.equal(typeof body.subject, "string");
  assert.ok(body.subject.length > 0);
  assert.equal(body.text, "hola");
});

test("email lanza error ante respuesta no exitosa", async () => {
  const f = (async () => new Response("{}", { status: 403 })) as unknown as typeof fetch;
  await assert.rejects(
    emailNotifier({ apiKey: "key-sintetica-1", from: "a@ejemplo.test", to: "b@ejemplo.test", fetch: f }).send("hola"),
  );
});
