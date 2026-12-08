import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { formatMoney, formatNumber, formatPct, formatRatio, previousRange, weeklyFacts } from "./facts.ts";

const CASES = fileURLToPath(new URL("../../evals/cases/weekly/", import.meta.url));
const files = readdirSync(CASES).filter((f) => f.endsWith(".json")).sort();

test("hay exactamente 6 casos sintéticos", () => {
  assert.equal(files.length, 6);
});

for (const file of files) {
  test(`caso ${file}: weeklyFacts da los valores exactos`, () => {
    const c = JSON.parse(readFileSync(CASES + file, "utf8"));
    assert.equal(c.synthetic, true);
    assert.deepEqual(weeklyFacts(c.input.orders, c.input.adDays, c.input.range), c.expected);
  });
}

test("la semana previa es el rango de igual largo inmediatamente anterior", () => {
  assert.deepEqual(previousRange({ from: "2026-12-01", to: "2026-12-07" }), { from: "2026-11-24", to: "2026-11-30" });
  assert.deepEqual(previousRange({ from: "2026-01-01", to: "2026-01-07" }), { from: "2025-12-25", to: "2025-12-31" });
});

test("formato local: miles con punto, decimales con coma", () => {
  assert.equal(formatNumber(1234567), "1.234.567");
  assert.equal(formatNumber(999), "999");
  assert.equal(formatNumber(1000), "1.000");
  assert.equal(formatRatio(3.8), "3,80");
  assert.equal(formatMoney(125430.5), "$ 125.431");
  assert.equal(formatPct(-42.3), "-42%");
  assert.equal(formatPct(18), "+18%");
  assert.equal(formatPct(0), "0%");
});
