import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileStore } from "./store.ts";

test("fileStore recuerda el texto del día y no el de otro día", () => {
  const path = join(mkdtempSync(join(tmpdir(), "sent-")), "data", "sent.json");
  const s = fileStore(path);
  assert.equal(s.has("2026-01-01", "a"), false);
  s.add("2026-01-01", "a");
  assert.equal(fileStore(path).has("2026-01-01", "a"), true);
  assert.equal(fileStore(path).has("2026-01-02", "a"), false);
});
