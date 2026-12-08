// S008-C6: el filtro de período cambia los datos mostrados.
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Screen } from "../App.tsx";
import { formatValue } from "../lib/format.ts";
import { isValidRange, PERIODS } from "./periods.ts";
import { fixtureProvider } from "./provider.ts";

describe("período", () => {
  it("el proveedor devuelve datos distintos para cada período", async () => {
    const semana = await fixtureProvider.load("casa-norte", PERIODS.semana.range);
    const mes = await fixtureProvider.load("casa-norte", PERIODS.mes.range);
    const elegido = await fixtureProvider.load("casa-norte", { from: "2026-10-01", to: "2026-10-14" });
    expect(semana.daily).toHaveLength(7);
    expect(mes.daily).toHaveLength(30);
    expect(elegido.daily).toHaveLength(14);
    expect(elegido.range).toEqual({ from: "2026-10-01", to: "2026-10-14" });
    for (const [a, b] of [[semana, mes], [mes, elegido], [semana, elegido]]) {
      expect(a.kpis[0].value).not.toBe(b.kpis[0].value);
      expect(a.paidGrowth.campaigns[0].spend).not.toBe(b.paidGrowth.campaigns[0].spend);
      expect(a.storeConversion.funnel[0].count).not.toBe(b.storeConversion.funnel[0].count);
    }
  });

  it("cada pantalla con números muestra los del período elegido", async () => {
    const semana = await fixtureProvider.load("casa-norte", PERIODS.semana.range);
    const mes = await fixtureProvider.load("casa-norte", PERIODS.mes.range);
    for (const route of [
      { name: "prioridad" as const },
      { name: "resumen" as const },
      { name: "modulo" as const, id: "paid-growth" as const },
      { name: "modulo" as const, id: "store-conversion" as const },
    ]) {
      const a = renderToString(<Screen route={route} state={{ status: "ready", data: semana }} />);
      const b = renderToString(<Screen route={route} state={{ status: "ready", data: mes }} />);
      expect(a, route.name).not.toBe(b);
    }
    const sales = (d: typeof semana) => formatValue(d.kpis[0].value ?? 0, "currency").replace(" ", "&nbsp;");
    const html = renderToString(<Screen route={{ name: "prioridad" }} state={{ status: "ready", data: semana }} />);
    expect(html.replace(/ /g, "&nbsp;")).toContain(sales(semana));
    expect(html.replace(/ /g, "&nbsp;")).not.toContain(sales(mes));
  });

  it("el rango elegido se valida contra los datos disponibles", () => {
    expect(isValidRange({ from: "2026-10-01", to: "2026-10-14" })).toBe(true);
    expect(isValidRange({ from: "2026-10-14", to: "2026-10-01" })).toBe(false);
    expect(isValidRange({ from: "2025-01-01", to: "2026-10-01" })).toBe(false);
    expect(isValidRange({ from: "2026-12-01", to: "2026-12-31" })).toBe(false);
  });
});
