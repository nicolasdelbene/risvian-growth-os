// Spec 021 · C11: el paso de agentes no vuelve a proponer una (regla, sujeto) que una persona aprobó o
// rechazó en los últimos RECENT_DECISION_DAYS días. Repositorio en memoria y analistas falsos, sin red.
import { test } from "node:test";
import assert from "node:assert/strict";
import { memoryRepository } from "../../../src/repo/memory.ts";
import type { RecommendationRecord, Repository } from "../../../src/repo/repository.ts";
import { RECENT_DECISION_DAYS, runAgents, withoutRecentlyDecided, type Analysts } from "./agents.ts";

const BRAND = "00000000-0000-4000-8000-0000000021d1";

// Cada corrida propone lo mismo sobre su ventana: dos hallazgos de Ads y uno de tienda.
const proposal = (agent: string, rule: string, subject: string, range: { from: string; to: string }, now: string): RecommendationRecord => ({
  id: `${rule}:${range.from}:${subject}`,
  agent,
  rule,
  subject,
  title: `${rule} ${subject}`,
  body: "Texto sintético.",
  priority: 1,
  status: "proposed",
  evidence: [{ label: "Dato sintético", value: 1, unit: "ARS", source: "meta", window: range }],
  windowStart: range.from,
  windowEnd: range.to,
  createdAt: now,
});

const analysts = {
  ads: async ({ params, now }: { params: { range: { from: string; to: string } }; now: string }) => ({
    recommendations: [
      proposal("ads-analyst", "spend-without-purchases", "c1", params.range, now),
      proposal("ads-analyst", "spend-without-purchases", "c2", params.range, now),
    ],
  }),
  store: async ({ params, now }: { params: { range: { from: string; to: string } }; now: string }) => ({
    recommendations: [proposal("store-analyst", "pending-rate", "store", params.range, now)],
  }),
} as unknown as Analysts;

const day = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

async function run(repo: Repository, today: string) {
  return runAgents({ brandId: BRAND, repo, today, nowIso: `${today}T11:00:00.000Z`, run: { ads: true, store: true }, analysts });
}

const proposedFor = async (repo: Repository, rule: string, subject: string, windowFrom: string) =>
  (await repo.listRecommendations(BRAND)).filter((r) => r.rule === rule && r.subject === subject && r.windowStart === windowFrom && r.status === "proposed");

test("C11 la ventana de no repetir es de 14 días", () => {
  assert.equal(RECENT_DECISION_DAYS, 14);
});

test("C11 una decidida no se vuelve a proponer al día siguiente con la ventana corrida, y sí pasados 14 días", async () => {
  const repo = memoryRepository();
  const D = "2026-03-10";
  await run(repo, D);
  const recs = await repo.listRecommendations(BRAND);
  assert.equal(recs.length, 3);
  const c1 = recs.find((r) => r.subject === "c1")!;
  const store = recs.find((r) => r.subject === "store")!;
  assert.equal((await repo.decideRecommendation(BRAND, c1.id, "approved", `${D}T15:00:00.000Z`)).result, "ok");
  assert.equal((await repo.decideRecommendation(BRAND, store.id, "rejected", `${D}T15:05:00.000Z`)).result, "ok");

  // Día siguiente: la ventana empieza un día después; c1 y store no vuelven, c2 (sin decidir) sí.
  const next = await run(repo, day(D, 1));
  assert.deepEqual(next.outcomes, { ads: 1, store: 0 });
  const from1 = day("2026-02-08", 1);
  assert.deepEqual(await proposedFor(repo, "spend-without-purchases", "c1", from1), []);
  assert.deepEqual(await proposedFor(repo, "pending-rate", "store", from1), []);
  assert.equal((await proposedFor(repo, "spend-without-purchases", "c2", from1)).length, 1);

  // Último día bloqueado: D + 13.
  await run(repo, day(D, RECENT_DECISION_DAYS - 1));
  assert.deepEqual(await proposedFor(repo, "spend-without-purchases", "c1", day("2026-02-08", RECENT_DECISION_DAYS - 1)), []);

  // D + 14: vuelve a proponerse, como una fila nueva `proposed`; la decidida conserva su estado.
  const back = await run(repo, day(D, RECENT_DECISION_DAYS));
  assert.deepEqual(back.outcomes, { ads: 2, store: 1 });
  assert.equal((await proposedFor(repo, "spend-without-purchases", "c1", day("2026-02-08", RECENT_DECISION_DAYS))).length, 1);
  assert.equal((await proposedFor(repo, "pending-rate", "store", day("2026-02-08", RECENT_DECISION_DAYS))).length, 1);
  assert.equal((await repo.listRecommendations(BRAND)).find((r) => r.id === c1.id)!.status, "approved");
});

test("C11 una decidida antes de la migración 0007 (sin fecha de decisión) cuenta desde su creación", () => {
  const range = { from: "2026-02-08", to: "2026-03-09" };
  const old = { ...proposal("ads-analyst", "spend-without-purchases", "c1", range, "2026-03-10T11:00:00.000Z"), status: "approved" as const };
  const fresh = [proposal("ads-analyst", "spend-without-purchases", "c1", { from: "2026-02-20", to: "2026-03-21" }, "x")];
  assert.deepEqual(withoutRecentlyDecided(fresh, [old], "2026-03-23"), []);
  assert.equal(withoutRecentlyDecided(fresh, [old], "2026-03-24").length, 1);
  // Una que sigue propuesta no bloquea nada.
  assert.equal(withoutRecentlyDecided(fresh, [{ ...old, status: "proposed" }], "2026-03-11").length, 1);
});
