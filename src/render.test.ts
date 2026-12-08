import { test } from "node:test";
import assert from "node:assert/strict";
import { renderAlert } from "./render.ts";

test("incluye campaña, gasto y días de los hallazgos", () => {
  const text = renderAlert([
    { campaignId: "c1", campaignName: "Verano Sintético", spend: 123.45, currency: "ARS", days: 7 },
  ]);
  assert.ok(text);
  assert.match(text, /Verano Sintético/);
  assert.match(text, /123\.45 ARS/);
  assert.match(text, /7 días/);
});

test("sin hallazgos devuelve null", () => {
  assert.equal(renderAlert([]), null);
});
