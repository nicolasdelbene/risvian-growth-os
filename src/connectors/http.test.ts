import { test } from "node:test";
import assert from "node:assert/strict";
import { HttpError, isAuthError } from "./http.ts";
import { fetchAdDays } from "./meta.ts";
import { fetchOrders } from "./tiendanube.ts";

const reply = (status: number) => (async () => new Response("eco tok-sintetico", { status })) as unknown as typeof fetch;
const args = { from: "2026-01-01", to: "2026-01-02", token: "tok-sintetico" };

test("401 y 403 de los conectores son error de autorización; 500 no", async () => {
  for (const [status, auth] of [[401, true], [403, true], [500, false]] as const) {
    let meta: unknown;
    let tn: unknown;
    try {
      await fetchAdDays({ ...args, accountId: "1", fetch: reply(status) });
    } catch (e) {
      meta = e;
    }
    try {
      await fetchOrders({ ...args, storeId: "1", fetch: reply(status) });
    } catch (e) {
      tn = e;
    }
    for (const e of [meta, tn]) {
      assert.ok(e instanceof HttpError);
      assert.equal((e as HttpError).status, status);
      assert.equal(isAuthError(e), auth);
      assert.ok(!(e as Error).message.includes("tok-sintetico"));
    }
  }
  assert.equal(isAuthError(new Error("Meta respondió 401")), false);
});

const metaError = (status: number, error: object) =>
  (async () => new Response(JSON.stringify({ error: { message: "tok-sintetico", ...error } }), { status })) as unknown as typeof fetch;

test("C2 Meta 400 con código 190 es credencial rechazada; un 400 sin ese código, no", async () => {
  const caught = async (status: number, error: object) => {
    try {
      await fetchAdDays({ ...args, accountId: "1", fetch: metaError(status, error) });
    } catch (e) {
      return e;
    }
  };
  for (const subcode of [undefined, 458, 460, 463, 467]) {
    const e = await caught(400, { type: "OAuthException", code: 190, error_subcode: subcode });
    assert.ok(e instanceof HttpError);
    assert.equal(e.code, 190);
    assert.equal(e.subcode, subcode);
    assert.equal(isAuthError(e), true);
    assert.ok(!e.message.includes("tok-sintetico"));
  }
  assert.equal(isAuthError(await caught(400, { type: "OAuthException", code: 100 })), false);
  assert.equal(isAuthError(await caught(400, {})), false);
  assert.equal(isAuthError(await caught(500, { code: 190 })), false);
  assert.equal(isAuthError(await caught(401, {})), true);
});
