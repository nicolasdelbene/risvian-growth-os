// Spec 021: Paid Growth y Store Conversion con datos reales, y en modo API nada de ejemplo mostrado como de
// la marca. Los datos salen del propio Worker (workers/api) sobre un repositorio en memoria sintético; se
// renderiza como lo recibe el panel por la red. Sin red.
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { memoryRepository } from "../../../src/repo/memory.ts";
import type { RecommendationRecord } from "../../../src/repo/repository.ts";
import type { AdDay, Order } from "../../../src/types.ts";
import { buildDashboard } from "../../../workers/api/src/dashboard.ts";
import { memoryApiRepository } from "../../../workers/api/src/repo.ts";
import { decideOnApi, Screen } from "../App.tsx";
import type { DashboardData, DateRange } from "../data/contract.ts";
import { exampleStrings } from "../data/exampleStrings.test-helpers.ts";
import { toAgentRec } from "../data/recommendations.ts";
import { applyRecStatuses } from "../lib/queue.ts";
import type { Route } from "../lib/routes.ts";
import { EMPTY_PAID, EMPTY_STORE, NO_FUNNEL } from "./Modulo.tsx";
import type { RecsPanel } from "./Prioridad.tsx";

const A = "00000000-0000-4000-8000-0000000021e1";
const EMPTY = "00000000-0000-4000-8000-0000000021e2";
const RANGE: DateRange = { from: "2026-12-01", to: "2026-12-07" };
const MARK = 'data-example="true"';

const ad = (date: string, id: string, name: string, spend: number, purchases: number, value?: number): AdDay => ({
  date,
  campaignId: id,
  campaignName: name,
  spend,
  purchases,
  ...(value === undefined ? {} : { purchaseValue: value }),
  currency: "ARS",
});
const order = (id: string, day: string, status: Order["status"], total: number): Order => ({ id, createdAt: `${day}T12:00:00-03:00`, status, total, currency: "ARS" });

const REC: RecommendationRecord = {
  id: "spend-without-purchases:2026-11-08:c3",
  agent: "ads-analyst",
  rule: "spend-without-purchases",
  subject: "c3",
  title: "Pausá «Gamma sintética»",
  body: "Gastó sin una sola compra.",
  priority: 1,
  status: "proposed",
  evidence: [{ label: "Gasto sin compras", value: 1000, unit: "ARS", source: "meta", window: { from: "2026-11-08", to: "2026-12-07" } }],
  windowStart: "2026-11-08",
  windowEnd: "2026-12-07",
  createdAt: "2026-12-08T11:00:00.000Z",
};

async function load(brand: string, range = RANGE): Promise<DashboardData> {
  const core = memoryRepository();
  await core.upsertAdDays(A, [
    ad("2026-12-02", "c1", "Alfa sintética", 1500, 5, 7500),
    ad("2026-12-03", "c2", "Beta sintética", 2000, 2, 1600),
    ad("2026-12-04", "c3", "Gamma sintética", 1000, 0),
  ]);
  await core.upsertOrders(A, [order("o1", "2026-12-02", "paid", 4000), order("o2", "2026-12-03", "pending", 1000)]);
  await core.saveRecommendations(A, [REC]);
  const repo = memoryApiRepository(core, { [A]: "Marca sintética 021", [EMPTY]: "Marca vacía 021" });
  return JSON.parse(JSON.stringify(await buildDashboard(repo, brand, range))) as DashboardData;
}

const html = (route: Route, data: DashboardData, recs?: RecsPanel) =>
  renderToString(<Screen route={route} state={{ status: "ready", data }} recs={recs} live />);
const emptyRecs: RecsPanel = { state: { status: "ready", data: [] }, busy: null, error: null, onDecide: () => {} };

const ALL_ROUTES: Route[] = [
  { name: "prioridad" },
  { name: "resumen" },
  { name: "informes" },
  { name: "alertas" },
  { name: "historial" },
  { name: "bandeja" },
  { name: "agentes" },
  { name: "agente", id: "analista-ads" },
  { name: "agente", id: "analista-tienda" },
  { name: "agente", id: "orquestador" },
  { name: "modulo", id: "paid-growth" },
  { name: "modulo", id: "store-conversion" },
  { name: "modulo", id: "retention" },
];

describe("C6 Paid Growth y Store Conversion reales", () => {
  it("sin rótulo de ejemplo, con las campañas, sus marcas y el estado vacío del embudo", async () => {
    const data = await load(A);
    expect(data.paidGrowth.source).toBeUndefined();
    expect(data.storeConversion.source).toBeUndefined();
    const paid = html({ name: "modulo", id: "paid-growth" }, data);
    const store = html({ name: "modulo", id: "store-conversion" }, data);
    for (const out of [paid, store]) {
      expect(out).not.toContain(MARK);
      expect(out).not.toContain(">Ejemplo<");
    }
    expect(paid.indexOf("Alfa sintética")).toBeLessThan(paid.indexOf("Beta sintética"));
    expect(paid.indexOf("Beta sintética")).toBeLessThan(paid.indexOf("Gamma sintética"));
    expect(paid).toContain('data-flag="retorno-bajo"');
    expect(paid).toContain('data-flag="sin-compras"');
    expect(paid).toContain("Retorno sobre el gasto");
    expect(store).toContain(NO_FUNNEL);
    expect(store).toContain("Pedidos pendientes");
    expect(store).not.toContain("funnel-step");
  });
});

describe("C5 rango sin filas", () => {
  it("las dos pantallas muestran su estado vacío y ningún indicador", async () => {
    const data = await load(A, { from: "2027-03-01", to: "2027-03-07" });
    const paid = html({ name: "modulo", id: "paid-growth" }, data);
    const store = html({ name: "modulo", id: "store-conversion" }, data);
    expect(paid).toContain(EMPTY_PAID.title);
    expect(store).toContain(EMPTY_STORE.title);
    for (const out of [paid, store]) expect(out).not.toContain('class="card kpi');
  });
});

describe("C9 en modo API nada de ejemplo se muestra como de la marca", () => {
  it("una marca sin datos: ninguna pantalla muestra textos de ejemplo ni el rótulo", async () => {
    const data = await load(EMPTY);
    const strings = exampleStrings();
    for (const r of ALL_ROUTES) {
      const out = html(r, data, emptyRecs);
      expect(out, JSON.stringify(r)).not.toContain(MARK);
      expect(strings.filter((s) => out.includes(s)), JSON.stringify(r)).toEqual([]);
    }
    expect(html({ name: "agentes" }, data, emptyRecs)).toContain("Próximamente");
  });
});

describe("C10 bandeja real", () => {
  it("muestra las recomendaciones reales, decidir va al API y el estado guardado reemplaza al cargado", async () => {
    const data = await load(A);
    const out = html({ name: "bandeja" }, data);
    expect(out).toContain("Pausá «Gamma sintética»");
    expect(out).toContain("Gastó sin una sola compra.");
    expect(out).not.toContain(MARK);

    const calls: [string, string][] = [];
    const panel: RecsPanel = { ...emptyRecs, onDecide: (id, d) => calls.push([id, d]) };
    decideOnApi(panel, REC.id, "aprobado");
    decideOnApi(panel, REC.id, "rechazado");
    expect(calls).toEqual([
      [REC.id, "approved"],
      [REC.id, "rejected"],
    ]);

    const decided = { ...data, actions: applyRecStatuses(data.actions, [{ ...REC, status: "approved" }]) };
    const after = html({ name: "bandeja" }, decided);
    expect(after).toContain('Pendientes<span class="filter-count">0</span>');
    expect(after).toContain('Decididas<span class="filter-count">1</span>');
    expect(after).not.toContain("Deshacer");
    expect(toAgentRec({ ...REC, status: "approved" }).status).toBe("aprobado");
  });
});
