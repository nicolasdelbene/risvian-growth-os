// Spec 010 · C5, con la regla de la spec 021: en modo API nada viene marcado `source: "example"`, así que
// ninguna pantalla muestra el rótulo "Ejemplo"; lo que no se mide va vacío y lo no implementado es catálogo
// "Próximamente". Los datos salen del propio Worker (workers/api) sobre un repositorio en memoria sintético.
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { memoryRepository } from "../../../src/repo/memory.ts";
import { buildDashboard } from "../../../workers/api/src/dashboard.ts";
import { memoryApiRepository } from "../../../workers/api/src/repo.ts";
import { Screen } from "../App.tsx";
import type { DashboardData } from "../data/contract.ts";
import { fixtureData } from "../data/fixture.ts";
import type { Route } from "../lib/routes.ts";

const BRAND = "00000000-0000-4000-8000-00000000000a";

async function workerData(): Promise<DashboardData> {
  const core = memoryRepository();
  await core.upsertOrders(BRAND, [{ id: "o1", createdAt: "2026-12-03T10:00:00-03:00", status: "paid", total: 81234, currency: "ARS" }]);
  await core.upsertAdDays(BRAND, [
    { date: "2026-12-03", campaignId: "c1", campaignName: "Campaña real sintética", spend: 9000, purchases: 0, currency: "ARS" },
  ]);
  await core.saveAlerts(BRAND, [
    { id: "n1", kind: "spend-without-purchases", body: "Aviso real sintético\nDetalle", createdAt: "2026-12-03T11:00:00Z" },
  ]);
  const repo = memoryApiRepository(core, { [BRAND]: "Marca sintética" });
  const data = await buildDashboard(repo, BRAND, { from: "2026-12-02", to: "2026-12-08" });
  return JSON.parse(JSON.stringify(data)) as DashboardData; // lo que viaja por la red
}

const html = (route: Route, data: DashboardData) => renderToString(<Screen route={route} state={{ status: "ready", data }} />);
const MARK = 'data-example="true"';

const exampleRoutes: Route[] = [
  { name: "prioridad" },
  { name: "informes" },
  { name: "modulo", id: "paid-growth" },
  { name: "modulo", id: "store-conversion" },
  { name: "agentes" },
  { name: "agente", id: "analista-ads" },
  { name: "bandeja" },
];
const realRoutes: Route[] = [{ name: "resumen" }, { name: "alertas" }, { name: "historial" }];

describe("rótulo de ejemplo", () => {
  it("en modo API ninguna pantalla lleva el rótulo de ejemplo", async () => {
    const data = await workerData();
    for (const r of [...exampleRoutes, ...realRoutes]) {
      const out = html(r, data);
      expect(out, JSON.stringify(r)).not.toContain(MARK);
      expect(out, JSON.stringify(r)).not.toContain(">Ejemplo<");
    }
  });

  it("las pantallas de datos reales muestran los datos reales", async () => {
    const data = await workerData();
    expect(data.kpis.every((k) => !("source" in k))).toBe(true);
    expect(html({ name: "resumen" }, data).replace(/\s|&nbsp;/g, "")).toContain("$81.234");
    expect(html({ name: "alertas" }, data)).toContain("Campaña real sintética");
    expect(html({ name: "historial" }, data)).toContain("Aviso real sintético");
    expect(html({ name: "modulo", id: "paid-growth" }, data)).toContain("Campaña real sintética");
  });

  it("lo no implementado es catálogo Próximamente, sin corridas ni cifras", async () => {
    const data = await workerData();
    expect(html({ name: "modulo", id: "retention" }, data)).toContain("Próximamente");
    const agente = html({ name: "agente", id: "estratega" }, data);
    expect(agente).toContain("Este agente todavía no trabaja en tu marca");
    expect(agente).not.toContain("Última corrida");
  });

  it("el fixture sin marcas no muestra el rótulo en ninguna pantalla", () => {
    for (const r of [...exampleRoutes, ...realRoutes]) expect(html(r, fixtureData), JSON.stringify(r)).not.toContain(MARK);
  });
});
