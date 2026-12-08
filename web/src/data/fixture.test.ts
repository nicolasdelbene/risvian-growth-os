import { describe, expect, it } from "vitest";
import type { DashboardData } from "./contract.ts";
import { fixtureData } from "./fixture.ts";
import { fixtureProvider } from "./provider.ts";

describe("fixture", () => {
  it("cumple DashboardData", () => {
    const d: DashboardData = fixtureData;
    expect(d.kpis.map((k) => k.id)).toEqual(["sales", "adSpend", "efficiency", "cpa"]);
    expect(d.daily).toHaveLength(30);
    expect(d.daily.every((p) => p.sales > 0 && p.spend > 0)).toBe(true);
    expect(d.alerts.length).toBeGreaterThan(0);
    expect(d.notices.length).toBeGreaterThan(0);
  });
  it("el proveedor devuelve el fixture", async () => {
    const d = await fixtureProvider.load("casa-norte", fixtureData.range);
    expect(d.brand.id).toBe("casa-norte");
  });
});
