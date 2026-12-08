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
