// Spec 021 · Paid Growth y Store Conversion con datos reales, y nada de ejemplo en modo API. Datos
// sintéticos, repositorio en memoria, sin red. Cada test empieza con su criterio; los valores esperados
// están calculados a mano en los comentarios.
import assert from "node:assert/strict";
import { test } from "node:test";
import { adReturn, cpa } from "../../../src/metrics.ts";
import { memoryRepository } from "../../../src/repo/memory.ts";
import { weeklyFacts } from "../../../src/report/facts.ts";
import type { AdDay, Order } from "../../../src/types.ts";
import { exampleStrings } from "../../../web/src/data/exampleStrings.test-helpers.ts";
import { memoryAccessStore } from "./auth.ts";
import { buildDashboard } from "./dashboard.ts";
import { handle, type Deps } from "./index.ts";
import { campaignRows, paidGrowthFor, storeConversionFor } from "./modules.ts";
import { memoryApiRepository } from "./repo.ts";

const A = "00000000-0000-4000-8000-0000000021aa";
const B = "00000000-0000-4000-8000-0000000021bb";
const EMPTY = "00000000-0000-4000-8000-0000000021cc";
const TOKEN_A = "token-sintetico-021-marca-a";
const TOKEN_B = "token-sintetico-021-marca-b";
const ORIGIN = "https://panel.ejemplo.test";
const RANGE = { from: "2026-12-01", to: "2026-12-07" };

const ad = (date: string, campaignId: string, campaignName: string, spend: number, purchases: number, purchaseValue?: number): AdDay => ({
  date,
  campaignId,
  campaignName,
  spend,
  purchases,
  ...(purchaseValue === undefined ? {} : { purchaseValue }),
  currency: "ARS",
});
const order = (id: string, day: string, status: Order["status"], total: number): Order => ({
  id,
  createdAt: `${day}T12:00:00-03:00`,
  status,
  total,
  currency: "ARS",
});

// Alfa: gasto 1500, 5 compras, valor 7500 → retorno 5, costo por compra 300.
// Beta: gasto 2000, 2 compras, valor 1600 → retorno 0,8 (bajo), costo por compra 1000.
// Gamma: gasto 1000, 0 compras → retorno 0, costo por compra null, sin compras.
const AD_ROWS: AdDay[] = [
  ad("2026-12-02", "c3", "Campaña Gamma sintética", 700, 0),
  ad("2026-12-02", "c1", "Campaña Alfa sintética", 1000, 4, 6000),
  ad("2026-12-03", "c1", "Campaña Alfa sintética", 500, 1, 1500),
  ad("2026-12-03", "c2", "Campaña Beta sintética", 2000, 2, 1600),
  ad("2026-12-04", "c3", "Campaña Gamma sintética", 300, 0),
  // Período anterior (24 al 30/11): gasto 1000, 2 compras, valor 3000.
  ad("2026-11-26", "c1", "Campaña Alfa sintética", 1000, 2, 3000),
];

// Rango: 3 cobrados (6000; ticket 2000), 1 pendiente, 1 cancelado → pendientes 1/5 = 20 %.
// Anterior: 2 cobrados (5000; ticket 2500), 2 pendientes → 2/4 = 50 %.
const ORDERS: Order[] = [
  order("o1", "2026-12-01", "paid", 1000),
  order("o2", "2026-12-03", "paid", 3000),
  order("o3", "2026-12-05", "paid", 2000),
  order("o4", "2026-12-06", "pending", 500),
  order("o5", "2026-12-07", "cancelled", 800),
  order("p1", "2026-11-25", "paid", 4000),
  order("p2", "2026-11-27", "paid", 1000),
  order("p3", "2026-11-28", "pending", 700),
  order("p4", "2026-11-29", "pending", 300),
];

test("C1 tabla de campañas: gasto, compras, retorno y costo por compra exactos, de más a menos retorno", () => {
  const rows = campaignRows(AD_ROWS, RANGE);
  assert.deepEqual(rows, [
    { id: "c1", name: "Campaña Alfa sintética", spend: 1500, purchases: 5, purchaseValue: 7500, efficiency: 5, cpa: 300 },
    { id: "c2", name: "Campaña Beta sintética", spend: 2000, purchases: 2, purchaseValue: 1600, efficiency: 0.8, cpa: 1000, flag: "retorno-bajo" },
    { id: "c3", name: "Campaña Gamma sintética", spend: 1000, purchases: 0, purchaseValue: 0, efficiency: 0, cpa: null, flag: "sin-compras" },
  ]);
});

test("C1 una campaña con compras y sin valor informado por Meta queda sin retorno, al final y sin marca", () => {
  const rows = campaignRows([...AD_ROWS, ad("2026-12-05", "c4", "Campaña Delta sintética", 400, 2)], RANGE);
  assert.deepEqual(rows.map((r) => r.id), ["c1", "c2", "c3", "c4"]);
  assert.deepEqual(rows[3], { id: "c4", name: "Campaña Delta sintética", spend: 400, purchases: 2, purchaseValue: null, efficiency: null, cpa: 200 });
});

test("C2 los KPIs de Paid Growth son la suma de las filas y coinciden con src/metrics.ts", () => {
  const pg = paidGrowthFor(AD_ROWS, RANGE, "ARS");
  const k = Object.fromEntries(pg.kpis.map((x) => [x.id, x]));
  const inRange = AD_ROWS.filter((d) => d.date >= RANGE.from && d.date <= RANGE.to);
  // Gasto 4500, 7 compras, valor 9100 → retorno 9100/4500 = 2,02; costo por compra 4500/7 = 642,86.
  assert.equal(k.adSpend.value, 4500);
  assert.equal(k.purchases.value, 7);
  assert.equal(k.purchaseValue.value, 9100);
  assert.equal(k.efficiency.value, 2.02);
  assert.equal(k.cpa.value, 642.86);
  assert.equal(k.efficiency.value, Math.round(adReturn(inRange)! * 100) / 100);
  assert.equal(k.cpa.value, Math.round(cpa(inRange)! * 100) / 100);
  const fromRows = pg.campaigns.reduce((s, c) => ({ spend: s.spend + c.spend, purchases: s.purchases + c.purchases }), { spend: 0, purchases: 0 });
  assert.deepEqual(fromRows, { spend: k.adSpend.value, purchases: k.purchases.value });
  // Contra el anterior (1000, 2 compras, 3000): gasto +350 %, compras +250 %.
  assert.equal(k.adSpend.deltaPct, 350);
  assert.equal(k.purchases.deltaPct, 250);
  assert.ok(!("source" in pg) && !("empty" in pg));
});

test("C3 gasto con cero compras: retorno 0 y costo por compra null, sin NaN ni Infinity", () => {
  const pg = paidGrowthFor([ad("2026-12-02", "z", "Sin ventas sintética", 900, 0)], RANGE, "ARS");
  assert.deepEqual(pg.campaigns, [{ id: "z", name: "Sin ventas sintética", spend: 900, purchases: 0, purchaseValue: 0, efficiency: 0, cpa: null, flag: "sin-compras" }]);
  const k = Object.fromEntries(pg.kpis.map((x) => [x.id, x]));
  assert.equal(k.cpa.value, null);
  assert.equal(k.efficiency.value, 0);
  const json = JSON.stringify(pg);
  assert.ok(!/NaN|Infinity/.test(json));
});

test("C4 Store Conversion: KPIs exactos sobre pedidos y variación contra el período anterior", () => {
  const sc = storeConversionFor(ORDERS, RANGE, "ARS");
  const k = Object.fromEntries(sc.kpis.map((x) => [x.id, [x.value, x.deltaPct]]));
  assert.deepEqual(k, {
    sales: [6000, 20],
    orders: [3, 50],
    avgTicket: [2000, -20],
    pendingRate: [20, -60],
  });
  assert.deepEqual(sc.funnel, []);
  assert.ok(!("source" in sc) && !("empty" in sc));
});

test("C4 con el período anterior sin pedidos la variación es null, no infinito", () => {
  const sc = storeConversionFor(ORDERS.filter((o) => !o.id.startsWith("p")), RANGE, "ARS");
  assert.ok(sc.kpis.length === 4 && sc.kpis.every((x) => x.deltaPct === null));
  assert.ok(!/NaN|Infinity/.test(JSON.stringify(sc)));
});

test("C5 rango sin filas: las dos secciones devuelven estado vacío, no ceros", () => {
  const far = { from: "2027-03-01", to: "2027-03-07" };
  assert.deepEqual(paidGrowthFor(AD_ROWS, far, "ARS"), { kpis: [], campaigns: [], empty: "sin-anuncios" });
  assert.deepEqual(storeConversionFor(ORDERS, far, "ARS"), { kpis: [], funnel: [], empty: "sin-pedidos" });
});

async function setup() {
  const core = memoryRepository();
  await core.upsertAdDays(A, AD_ROWS);
  await core.upsertOrders(A, ORDERS);
  await core.upsertAdDays(B, [ad("2026-12-02", "b1", "Campaña de la marca B", 5000, 1, 2000)]);
  await core.upsertOrders(B, [order("b-o1", "2026-12-02", "paid", 777777)]);
  const access = memoryAccessStore();
  await access.add(A, TOKEN_A);
  await access.add(B, TOKEN_B);
  const repo = memoryApiRepository(core, { [A]: "Marca A sintética", [B]: "Marca B sintética", [EMPTY]: "Marca vacía sintética" });
  const deps: Deps = { access, repo, allowedOrigin: ORIGIN };
  return { core, repo, deps };
}

const dashboard = async (deps: Deps, token: string) => {
  const res = await handle(
    new Request(`https://api.ejemplo.test/api/dashboard?from=${RANGE.from}&to=${RANGE.to}`, { headers: { Authorization: `Bearer ${token}`, Origin: ORIGIN } }),
    deps,
  );
  assert.equal(res.status, 200);
  return (await res.json()) as Awaited<ReturnType<typeof buildDashboard>> & object;
};

test("C7 con dos marcas, cada una ve solo sus campañas y sus pedidos", async () => {
  const { deps } = await setup();
  const a = await dashboard(deps, TOKEN_A);
  const b = await dashboard(deps, TOKEN_B);
  assert.deepEqual(a.paidGrowth.campaigns.map((c) => c.id), ["c1", "c2", "c3"]);
  assert.deepEqual(b.paidGrowth.campaigns.map((c) => c.id), ["b1"]);
  assert.equal(b.storeConversion.kpis.find((k) => k.id === "sales")?.value, 777777);
  assert.equal(a.storeConversion.kpis.find((k) => k.id === "sales")?.value, 6000);
  assert.ok(!JSON.stringify(a).includes("marca B") && !JSON.stringify(a).includes("777777"));
  assert.ok(!JSON.stringify(b).includes("Alfa"));
});

test("C9 una marca sin datos no recibe ninguna cadena del contenido de ejemplo ni rótulo example", async () => {
  const { repo } = await setup();
  const d = (await buildDashboard(repo, EMPTY, RANGE))!;
  const json = JSON.stringify(d);
  const strings = exampleStrings();
  assert.ok(strings.length > 40);
  const leaked = strings.filter((s) => json.includes(s));
  assert.deepEqual(leaked, []);
  assert.ok(!json.includes('"example"'));
  assert.deepEqual([d.actions, d.reports, d.priority], [[], [], null]);
  assert.equal(d.paidGrowth.empty, "sin-anuncios");
  assert.equal(d.storeConversion.empty, "sin-pedidos");
  for (const a of d.agents) assert.deepEqual([a.did, a.recommendations, a.lastRunAt], [[], [], undefined]);
});

test("C10 bandeja, agentes e informes salen de la base de la marca", async () => {
  const { core, repo } = await setup();
  await core.saveRecommendations(A, [
    {
      id: "spend-without-purchases:2026-11-08:c3",
      agent: "ads-analyst",
      rule: "spend-without-purchases",
      subject: "c3",
      title: "Pausá «Campaña Gamma sintética»",
      body: "Gastó 1000 sin una compra.",
      priority: 1,
      status: "approved",
      evidence: [{ label: "Gasto sin compras", value: 1000, unit: "ARS", source: "meta", window: { from: "2026-11-08", to: "2026-12-07" } }],
      windowStart: "2026-11-08",
      windowEnd: "2026-12-07",
      createdAt: "2026-12-08T11:00:00.000Z",
    },
  ]);
  await core.saveReport(A, {
    weekStart: "2026-11-30",
    status: "generated",
    body: "Titular sintético de la semana\nCuerpo sintético del informe.",
    source: "template",
    facts: weeklyFacts(ORDERS, AD_ROWS, { from: "2026-11-30", to: "2026-12-06" }),
    createdAt: "2026-12-07T12:00:00.000Z",
    sentAt: null,
  });
  await core.saveReport(A, { ...(await core.listReports(A))[0], weekStart: "2026-11-23", status: "skipped", body: null, source: null });
  const d = (await buildDashboard(repo, A, RANGE))!;
  assert.deepEqual(
    d.actions.map((x) => [x.id, x.status, x.moduleId, x.agentId, x.effect]),
    [["spend-without-purchases:2026-11-08:c3", "aprobado", "paid-growth", "analista-ads", "Gastó 1000 sin una compra."]],
  );
  const ads = d.agents.find((x) => x.id === "analista-ads")!;
  assert.equal(ads.lastRunAt, "2026-12-08T08:00");
  assert.deepEqual(ads.recommendations.map((r) => r.title), ["Pausá «Campaña Gamma sintética»"]);
  assert.equal(d.agents.find((x) => x.id === "analista-tienda")!.lastRunAt, undefined);
  assert.equal(d.reports.length, 1);
  assert.deepEqual([d.reports[0].headline, d.reports[0].body, d.reports[0].period], [
    "Titular sintético de la semana",
    "Cuerpo sintético del informe.",
    { from: "2026-11-30", to: "2026-12-06" },
  ]);
  assert.ok(!JSON.stringify(d).includes('"example"'));
});

test("C9 el API no importa las series ni las listas de ejemplo del panel", async () => {
  const { readFile } = await import("node:fs/promises");
  for (const f of ["dashboard.ts", "modules.ts", "brand-content.ts"]) {
    const src = await readFile(new URL(`./${f}`, import.meta.url), "utf8");
    assert.ok(!src.includes("data/series.ts"), `${f} importa series.ts`);
    assert.ok(!/import \{[^}]*\b(actions|priority|reports)\b[^}]*\} from "[^"]*content\.ts"/.test(src), `${f} importa contenido de ejemplo`);
  }
});
