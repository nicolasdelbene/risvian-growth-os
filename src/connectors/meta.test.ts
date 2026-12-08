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
