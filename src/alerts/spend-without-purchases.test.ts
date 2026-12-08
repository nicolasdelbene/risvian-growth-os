import { test } from "node:test";
import assert from "node:assert/strict";
import { detect } from "./spend-without-purchases.ts";
import type { AdDay } from "../types.ts";

const row = (date: string, campaignId: string, spend: number, purchases: number): AdDay => ({
  date,
  campaignId,
  campaignName: `Camp ${campaignId}`,
  spend,
  purchases,
  currency: "ARS",
});

const days = ["2026-01-01", "2026-01-02", "2026-01-03"];
const data = [
  ...days.map((d) => row(d, "gasta", 40, 0)),
  ...days.map((d, i) => row(d, "vende", 40, i === 1 ? 1 : 0)),
  ...days.map((d) => row(d, "barata", 1, 0)),
];

test("marca la campaña con gasto alto y cero compras", () => {
  const findings = detect(data, { minSpend: 100, windowDays: 3 });
  assert.equal(findings.length, 1);
  assert.equal(findings[0].campaignId, "gasta");
  assert.equal(findings[0].spend, 120);
  assert.equal(findings[0].days, 3);
});

test("no marca la que tiene compras ni la de gasto bajo", () => {
  const ids = detect(data, { minSpend: 100, windowDays: 3 }).map((f) => f.campaignId);
  assert.ok(!ids.includes("vende"));
  assert.ok(!ids.includes("barata"));
});

test("la ventana recorta a los últimos días", () => {
  const findings = detect(data, { minSpend: 100, windowDays: 2 });
  assert.equal(findings.length, 0); // 2 días de gasto = 80 < 100
});
