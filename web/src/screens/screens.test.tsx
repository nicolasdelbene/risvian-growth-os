import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { DashboardData } from "../data/contract.ts";
import { fixtureData } from "../data/fixture.ts";
import type { Load } from "../lib/useDashboard.ts";
import { AlertasView } from "./Alertas.tsx";
import { HistorialView } from "./Historial.tsx";
import { ResumenView } from "./Resumen.tsx";

const empty: DashboardData = { ...fixtureData, alerts: [], notices: [] };
const ready = (data: DashboardData): Load<DashboardData> => ({ status: "ready", data });
const loading: Load<DashboardData> = { status: "loading" };
const error: Load<DashboardData> = { status: "error", message: "boom" };

const screens = [
  { name: "Resumen", view: ResumenView, title: "Resumen", emptyText: "Sin alertas hoy" },
  { name: "Alertas", view: AlertasView, title: "Alertas", emptyText: "Sin alertas hoy" },
  { name: "Historial", view: HistorialView, title: "Historial", emptyText: "Todavía no te mandamos avisos" },
] as const;

describe.each(screens)("pantalla $name", ({ view: View, title, emptyText }) => {
  it("renderiza el estado cargando", () => {
    const html = renderToString(<View state={loading} />);
    expect(html).toContain(title);
    expect(html).toContain('role="status"');
  });
  it("renderiza el estado vacío", () => {
    expect(renderToString(<View state={ready(empty)} />)).toContain(emptyText);
  });
  it("renderiza el estado de error con reintento", () => {
    const html = renderToString(<View state={error} onRetry={() => {}} />);
    expect(html).toContain('role="alert"');
    expect(html).toContain("Reintentar");
  });
  it("renderiza datos", () => {
    const html = renderToString(<View state={ready(fixtureData)} />);
    expect(html).toContain(title);
    expect(html).not.toContain(emptyText);
  });
});
