import { test } from "node:test";
import assert from "node:assert/strict";
import { syncBrand, type Brand } from "./sync.ts";
import { memoryRepository } from "./repo/memory.ts";
import type { AdDay, Order } from "./types.ts";

const brand: Brand = {
  brandId: "00000000-0000-0000-0000-00000000000a",
  tiendanube: { storeId: "1", token: "tn-sintetico" },
  meta: { accountId: "act_1", token: "meta-sintetico" },
};
const orders: Order[] = [{ id: "1", createdAt: "2026-01-01T00:00:00Z", status: "paid", total: 10, currency: "ARS" }];
const adDays: AdDay[] = [{ date: "2026-01-01", campaignId: "c1", campaignName: "C", spend: 5, purchases: 0, currency: "ARS" }];
const now = () => new Date("2026-01-10T12:00:00Z");

test("syncBrand guarda pedidos y anuncios y registra la corrida ok", async () => {
  const repo = memoryRepository();
  const seen: unknown[] = [];
  const run = await syncBrand(brand, {
    repo,
    now,
    days: 7,
    fetchOrders: async (a) => (seen.push(a), orders),
    fetchAdDays: async () => adDays,
  });
  assert.equal((await repo.listOrders(brand.brandId)).length, 1);
  assert.equal((await repo.listAdDays(brand.brandId)).length, 1);
  assert.deepEqual(seen[0], { storeId: "1", token: "tn-sintetico", from: "2026-01-03", to: "2026-01-10" });
  const runs = await repo.listSyncRuns(brand.brandId);
  assert.equal(runs.length, 1);
  assert.equal(runs[0].status, "ok");
  assert.equal(run.orders, 1);
  assert.equal(run.adDays, 1);
});

test("syncBrand con un conector caído registra error, guarda lo otro y no filtra el mensaje", async () => {
  const repo = memoryRepository();
  const run = await syncBrand(brand, {
    repo,
    now,
    fetchOrders: async () => {
      throw new Error("boom tn-sintetico");
    },
    fetchAdDays: async () => adDays,
  });
  assert.equal(run.status, "error");
  assert.equal((await repo.listOrders(brand.brandId)).length, 0);
  assert.equal((await repo.listAdDays(brand.brandId)).length, 1);
  const [saved] = await repo.listSyncRuns(brand.brandId);
  assert.equal(saved.status, "error");
  assert.match(saved.error ?? "", /Tiendanube/);
  assert.ok(!(saved.error ?? "").includes("tn-sintetico"));
});

test("syncBrand dos veces no duplica filas", async () => {
  const repo = memoryRepository();
  const deps = { repo, fetchOrders: async () => orders, fetchAdDays: async () => adDays };
  await syncBrand(brand, { ...deps, now });
  await syncBrand(brand, { ...deps, now: () => new Date("2026-01-10T13:00:00Z") });
  assert.equal((await repo.listOrders(brand.brandId)).length, 1);
  assert.equal((await repo.listAdDays(brand.brandId)).length, 1);
  assert.equal((await repo.listSyncRuns(brand.brandId)).length, 2);
});
