import { describe, expect, it } from "vitest";
import { fixtureData } from "../data/fixture.ts";
import { countByStatus, filterAlerts, isEmpty } from "./alerts.ts";

describe("alertas", () => {
  it("filtra por estado", () => {
    expect(filterAlerts(fixtureData.alerts, "activa").every((a) => a.status === "activa")).toBe(true);
    expect(filterAlerts(fixtureData.alerts, "resuelta")).toHaveLength(2);
    expect(filterAlerts(fixtureData.alerts, "todas")).toHaveLength(fixtureData.alerts.length);
  });
  it("cuenta por estado", () => {
    const c = countByStatus(fixtureData.alerts);
    expect(c.activa + c.resuelta + c.ignorada).toBe(c.todas);
  });
  it("estado vacío: sin alertas activas o sin avisos", () => {
    expect(isEmpty(fixtureData, "alerts")).toBe(false);
    expect(isEmpty({ ...fixtureData, alerts: [] }, "alerts")).toBe(true);
    expect(isEmpty({ ...fixtureData, alerts: fixtureData.alerts.filter((a) => a.status !== "activa") }, "alerts")).toBe(true);
    expect(isEmpty({ ...fixtureData, notices: [] }, "notices")).toBe(true);
  });
});
