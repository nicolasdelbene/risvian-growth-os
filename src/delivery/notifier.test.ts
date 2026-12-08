import { test } from "node:test";
import assert from "node:assert/strict";
import { deliver, type Notifier } from "./notifier.ts";
import type { SentStore } from "./store.ts";

const memStore = (): SentStore & { writes: number } => {
  const set = new Set<string>();
  const s = {
    writes: 0,
    has: (d: string, t: string) => set.has(`${d}|${t}`),
    add: (d: string, t: string) => {
      s.writes++;
      set.add(`${d}|${t}`);
    },
  };
  return s;
};
const ok = (name: string, sent: string[] = []): Notifier => ({ name, send: async (t) => void sent.push(t) });
const bad = (name: string): Notifier => ({
  name,
  send: async () => {
    throw new Error("falla");
  },
});

test("usa el respaldo cuando el principal falla", async () => {
  const sent: string[] = [];
  const r = await deliver("aviso", [bad("telegram"), ok("email", sent)], memStore(), { today: "2026-01-01" });
  assert.equal(r.via, "email");
  assert.deepEqual(r.failed, ["telegram"]);
  assert.deepEqual(sent, ["aviso"]);
});

test("lanza error cuando fallan todos y no marca como enviado", async () => {
  const store = memStore();
  await assert.rejects(deliver("aviso", [bad("telegram"), bad("email")], store, { today: "2026-01-01" }));
  assert.equal(store.writes, 0);
});

test("no reenvía el mismo texto el mismo día y sí al día siguiente", async () => {
  const sent: string[] = [];
  const store = memStore();
  const n = [ok("telegram", sent)];
  await deliver("aviso", n, store, { today: "2026-01-01" });
  const again = await deliver("aviso", n, store, { today: "2026-01-01" });
  assert.equal(again.skipped, "ya-enviado");
  assert.equal(sent.length, 1);
  await deliver("aviso", n, store, { today: "2026-01-02" });
  assert.equal(sent.length, 2);
});

test("si el registro de enviado falla, el error sube y no prueba otro canal", async () => {
  const sent: string[] = [];
  const store: SentStore = {
    has: async () => false,
    add: async () => {
      throw new Error("base caída");
    },
  };
  await assert.rejects(deliver("aviso", [ok("telegram", sent), ok("email", sent)], store, { today: "2026-01-01" }), /base caída/);
  assert.deepEqual(sent, ["aviso"]);
});

test("con texto null no envía y no escribe en el store", async () => {
  const sent: string[] = [];
  const store = memStore();
  const r = await deliver(null, [ok("telegram", sent)], store, { today: "2026-01-01" });
  assert.equal(r.sent, false);
  assert.equal(sent.length, 0);
  assert.equal(store.writes, 0);
});
