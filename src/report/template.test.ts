import { test } from "node:test";
import assert from "node:assert/strict";
import { formatFacts, weeklyFacts } from "./facts.ts";
import { templateReport } from "./template.ts";
import { ACTION_PREFIX, endsWithOneAction, MAX_WORDS, verify, wordCount } from "./verify.ts";
import { loadCases } from "./fixtures.test-helpers.ts";

for (const c of loadCases()) {
  test(`plantilla ${c.name}: hasta 180 palabras y termina con una sola acción`, () => {
    const facts = weeklyFacts(c.input.orders, c.input.adDays, c.input.range);
    const text = templateReport(facts);
    assert.ok(wordCount(text) <= MAX_WORDS, `${wordCount(text)} palabras`);
    assert.ok(endsWithOneAction(text), text);
    assert.ok(text.trim().split("\n").at(-1)!.startsWith(ACTION_PREFIX));
    assert.deepEqual(verify(text, formatFacts(facts)).problems, [], "la plantilla pasa su propia verificación");
  });
}
