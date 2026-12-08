import { test } from "node:test";
import assert from "node:assert/strict";
import { memoryRepository } from "./memory.ts";
import type { AdDay, Order } from "../types.ts";

const A = "00000000-0000-0000-0000-00000000000a";
const B = "00000000-0000-0000-0000-00000000000b";

const orders: Order[] = [
  { id: "1", createdAt: "2026-01-01T10:00:00Z", status: "paid", total: 100, currency: "ARS" },
  { id: "2", createdAt: "2026-01-02T10:00:00Z", status: "pending", total: 50, currency: "ARS" },
];
const adDays: AdDay[] = [
  { date: "2026-01-01", campaignId: "c1", campaignName: "Campaña 1", spend: 10, purchases: 0, currency: "ARS" },
  { date: "2026-01-02", campaignId: "c1", campaignName: "Campaña 1", spend: 20, purchases: 1, currency: "ARS" },
];

test("upsert dos veces con los mismos datos deja el mismo número de filas", async () => {
  const repo = memoryRepository();
  await repo.upsertOrders(A, orders);
  await repo.upsertAdDays(A, adDays);
  await repo.saveAlerts(A, [{ id: "x", kind: "k", body: "b", createdAt: "2026-01-02T00:00:00Z" }]);
  const before = [(await repo.listOrders(A)).length, (await repo.listAdDays(A)).length, (await repo.listAlerts(A)).length];
  await repo.upsertOrders(A, orders);
  await repo.upsertAdDays(A, adDays);
  await repo.saveAlerts(A, [{ id: "x", kind: "k", body: "b2", createdAt: "2026-01-02T00:00:00Z" }]);
  const after = [(await repo.listOrders(A)).length, (await repo.listAdDays(A)).length, (await repo.listAlerts(A)).length];
  assert.deepEqual(before, [2, 2, 1]);
  assert.deepEqual(after, before);
  assert.equal((await repo.listAlerts(A))[0].body, "b2");
});

test("una marca nunca lee filas de otra", async () => {
  const repo = memoryRepository();
  await repo.upsertOrders(A, orders);
  await repo.upsertOrders(B, [{ id: "1", createdAt: "2026-02-01T00:00:00Z", status: "paid", total: 999, currency: "USD" }]);
  await repo.upsertAdDays(B, adDays);
  await repo.saveAlerts(B, [{ id: "x", kind: "k", body: "de B", createdAt: "2026-02-01T00:00:00Z" }]);
  const a = await repo.listOrders(A);
  assert.equal(a.length, 2);
  assert.ok(a.every((o) => o.total !== 999));
  assert.equal((await repo.listOrders(B)).length, 1);
  assert.equal((await repo.listAdDays(A)).length, 0);
  assert.equal((await repo.listAlerts(A)).length, 0);
});
