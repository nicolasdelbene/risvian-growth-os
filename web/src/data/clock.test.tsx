// Spec 018: el reloj se inyecta; "Esta semana" y "Este mes" siguen a la fecha real en modo API.
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { App } from "../App.tsx";
import { argentinaToday, isValidRange, PERIODS, periodsFor, TODAY } from "./periods.ts";

const days = (r: { from: string; to: string }) => (Date.parse(r.to) - Date.parse(r.from)) / 86_400_000 + 1;

describe("fecha de hoy", () => {
  it("con un reloj inyectado, semana y mes cubren 7 y 30 días hasta ese día (dos fechas)", () => {
    for (const [iso, expected] of [
      ["2027-02-15T15:00:00Z", "2027-02-15"],
      ["2027-03-01T01:30:00Z", "2027-02-28"], // 22:30 del día anterior en Argentina
    ] as const) {
      const today = argentinaToday(() => new Date(iso));
      expect(today).toBe(expected);
      const p = periodsFor(today);
      expect(p.semana.range.to).toBe(today);
      expect(p.mes.range.to).toBe(today);
      expect(days(p.semana.range)).toBe(7);
      expect(days(p.mes.range)).toBe(30);
    }
  });

  it("el fixture conserva su fecha fija", () => {
    expect(TODAY).toBe("2026-12-08");
    expect(PERIODS.semana.range).toEqual(periodsFor("2026-12-08").semana.range);
    expect(PERIODS.semana.range.to).toBe("2026-12-08");
  });

  it("el rango elegible sigue a la fecha inyectada", () => {
    expect(isValidRange({ from: "2027-02-01", to: "2027-02-15" }, "2027-02-15", "2026-11-18")).toBe(true);
    expect(isValidRange({ from: "2027-02-01", to: "2027-02-16" }, "2027-02-15", "2026-11-18")).toBe(false);
    expect(isValidRange({ from: "2026-11-01", to: "2027-02-15" }, "2027-02-15", "2026-11-18")).toBe(false);
  });

  it("el panel en modo API arranca con el rango del reloj inyectado", () => {
    vi.stubGlobal("window", { location: { hash: "#/resumen" } });
    const storage = { getItem: () => "token", setItem: () => {}, removeItem: () => {} };
    const html = renderToString(
      <App config={{ apiUrl: "https://api.test", storage, prefs: null, clock: () => new Date("2027-02-15T15:00:00Z") }} />,
    );
    expect(html).toContain("9 feb");
    expect(html).not.toContain("Datos de ejemplo");
    vi.unstubAllGlobals();
  });
});
