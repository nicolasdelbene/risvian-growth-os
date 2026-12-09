import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeAdDays } from "./meta.ts";

const raw = [
  {
    date_start: "2026-01-02",
    campaign_id: "c1",
    campaign_name: "Campaña A",
    spend: "120.50",
    account_currency: "ARS",
    actions: [
      { action_type: "link_click", value: "40" },
      { action_type: "purchase", value: "3" },
    ],
  },
  { date_start: "2026-01-02", campaign_id: "c2", campaign_name: "Campaña B", spend: "50", account_currency: "ARS" },
];

test("extrae compras de actions", () => {
  const [a] = normalizeAdDays(raw);
  assert.equal(a.purchases, 3);
  assert.equal(a.spend, 120.5);
  assert.equal(a.campaignName, "Campaña A");
  assert.equal(a.currency, "ARS");
});

test("tolera filas sin actions", () => {
  const rows = normalizeAdDays(raw);
  assert.equal(rows[1].purchases, 0);
  assert.equal(rows[1].spend, 50);
});

test("S021 valor de compras: de action_values; sin compras 0; con compras y sin valor, ausente (no medido)", () => {
  const rows = normalizeAdDays([
    { date_start: "2026-01-02", campaign_id: "c1", campaign_name: "A", spend: "100", actions: [{ action_type: "purchase", value: "2" }], action_values: [{ action_type: "purchase", value: "450.5" }] },
    { date_start: "2026-01-02", campaign_id: "c2", campaign_name: "B", spend: "50" },
    { date_start: "2026-01-02", campaign_id: "c3", campaign_name: "C", spend: "70", actions: [{ action_type: "purchase", value: "1" }] },
  ]);
  assert.deepEqual(rows.map((r) => r.purchaseValue), [450.5, 0, undefined]);
  assert.ok(!("purchaseValue" in rows[2]));
});
