import { test } from "node:test";
import assert from "node:assert/strict";
import { cpa, marketingEfficiency, salesByDay } from "./metrics.ts";
import type { AdDay, Order } from "./types.ts";

const orders: Order[] = [
  { id: "1", createdAt: "2026-01-02T10:00:00Z", status: "paid", total: 1000, currency: "ARS" },
  { id: "2", createdAt: "2026-01-02T12:00:00Z", status: "paid", total: 500, currency: "ARS" },
  { id: "3", createdAt: "2026-01-03T10:00:00Z", status: "pending", total: 999, currency: "ARS" },
];
const adDays: AdDay[] = [
  { date: "2026-01-02", campaignId: "c1", campaignName: "A", spend: 300, purchases: 2, currency: "ARS" },
  { date: "2026-01-03", campaignId: "c1", campaignName: "A", spend: 200, purchases: 1, currency: "ARS" },
];

test("marketingEfficiency exacta: 1500 / 500 = 3", () => {
  assert.equal(marketingEfficiency(orders, adDays), 3);
});

test("cpa exacto: 500 / 3", () => {
  assert.equal(cpa(adDays), 500 / 3);
});

test("divisor cero devuelve null", () => {
  assert.equal(marketingEfficiency(orders, []), null);
  assert.equal(cpa([{ ...adDays[0], purchases: 0 }]), null);
});

test("salesByDay suma solo cobradas", () => {
  assert.deepEqual(salesByDay(orders), { "2026-01-02": 1500 });
});
