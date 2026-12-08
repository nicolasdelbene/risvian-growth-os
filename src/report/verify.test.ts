import { test } from "node:test";
import assert from "node:assert/strict";
import { formatFacts, weeklyFacts } from "./facts.ts";
import { verify } from "./verify.ts";
import { loadCase } from "./fixtures.test-helpers.ts";

const c = loadCase("semana-buena").input;
const facts = formatFacts(weeklyFacts(c.orders, c.adDays, c.range));

const GOOD = [
  "Semana del 23/11 al 29/11: vendiste $ 60.000 cobrados en 3 pedidos, +50% contra la semana anterior.",
  "Gastaste $ 10.000 en anuncios con eficiencia 6,00 y un costo por compra de $ 1.429. «Retargeting» rindió mejor.",
  "Acción prioritaria: pasá presupuesto de «Remeras verano» a «Retargeting».",
].join("\n");

test("verify acepta un texto que usa solo números de los hechos", () => {
  const v = verify(GOOD, facts);
  assert.deepEqual(v.problems, []);
  assert.equal(v.ok, true);
});

test("verify rechaza un texto con un número inventado", () => {
  const v = verify(GOOD.replace("$ 60.000", "$ 61.000"), facts);
  assert.equal(v.ok, false);
  assert.deepEqual(v.invented, ["61.000"]);
});

test("verify rechaza un número de los hechos escrito sin formato local", () => {
  const v = verify(GOOD.replace("6,00", "6.00"), facts);
  assert.equal(v.ok, false);
  assert.deepEqual(v.invented, ["6.00"]);
});

test("verify rechaza un texto de más de 180 palabras o sin acción final", () => {
  const long = `${"palabra ".repeat(181)}\nAcción prioritaria: hacé algo.`;
  assert.equal(verify(long, facts).ok, false);
  assert.equal(verify(GOOD.split("\n").slice(0, 2).join("\n"), facts).ok, false);
  assert.equal(verify(`${GOOD}\nAcción prioritaria: otra más.`, facts).ok, false);
});
