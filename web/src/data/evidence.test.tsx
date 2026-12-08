// S008-C4: toda recomendación del fixture tiene evidencia no vacía, en los datos y en el render.
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AgenteView } from "../screens/Agentes.tsx";
import { BandejaView } from "../screens/Bandeja.tsx";
import { PrioridadView } from "../screens/Prioridad.tsx";
import type { Evidence } from "./contract.ts";
import { fixtureData } from "./fixture.ts";
import { campaignsFor, funnelFor } from "./series.ts";

const ready = { status: "ready" as const, data: fixtureData };
const count = (html: string, cls: string) => html.split(`class="${cls}"`).length - 1;

function wellFormed(e: Evidence) {
  expect(e.label.trim().length).toBeGreaterThan(0);
  expect(Number.isFinite(e.value)).toBe(true);
  expect(["tiendanube", "meta"]).toContain(e.source);
  expect(e.window.from <= e.window.to).toBe(true);
}

describe("evidencia en el fixture", () => {
  it("cada recomendación de cada agente trae al menos un dato", () => {
    const recs = fixtureData.agents.flatMap((a) => a.recommendations);
    expect(recs.length).toBeGreaterThan(0);
    for (const r of recs) {
      expect(r.evidence.length, r.id).toBeGreaterThan(0);
      r.evidence.forEach(wellFormed);
    }
  });

  it("cada acción de la bandeja, la prioridad y cada informe traen su dato", () => {
    for (const a of fixtureData.actions) {
      expect(a.evidence.length, a.id).toBeGreaterThan(0);
      a.evidence.forEach(wellFormed);
    }
    expect(fixtureData.priority.evidence.length).toBeGreaterThan(0);
    fixtureData.priority.evidence.forEach(wellFormed);
    for (const r of fixtureData.reports) r.highlights.forEach((h) => wellFormed(h.evidence));
  });

  it("la evidencia de la prioridad coincide con la tabla de campañas", () => {
    const last4 = campaignsFor({ from: "2026-12-05", to: "2026-12-08" });
    const week = campaignsFor({ from: "2026-12-02", to: "2026-12-08" });
    const remarketing = last4.find((c) => c.id === "cp-2")!;
    const best = week.find((c) => c.id === "cp-1")!;
    const [spend, purchases, ret] = fixtureData.priority.evidence;
    expect(spend.value).toBe(remarketing.spend);
    expect(purchases.value).toBe(remarketing.purchases);
    expect(ret.value).toBe(best.efficiency);
  });

  it("la evidencia de tienda coincide con el embudo y los anuncios no se atribuyen más compras que las que hubo", () => {
    const week = { from: "2026-12-02", to: "2026-12-08" };
    const funnel = funnelFor(week);
    const checkouts = funnel[2].count;
    const orders = funnel[3].count;
    const abandon = fixtureData.actions.find((a) => a.id === "ac-03")!.evidence;
    expect(abandon[0].value).toBe(Math.round(((checkouts - orders) / checkouts) * 1000) / 10);
    expect(abandon[1].value).toBeLessThanOrEqual(checkouts - orders);
    const lino = fixtureData.actions.find((a) => a.id === "ac-04")!.evidence[0];
    expect(lino.value).toBeLessThan(funnel[0].count);
    for (const r of [week, { from: "2026-11-09", to: "2026-12-08" }]) {
      const attributed = campaignsFor(r).reduce((n, c) => n + c.purchases, 0);
      expect(attributed).toBeLessThanOrEqual(funnelFor(r)[3].count);
    }
  });
});

describe("evidencia en el render", () => {
  it("cada recomendación de cada agente se muestra con su bloque de evidencia", () => {
    for (const a of fixtureData.agents) {
      const html = renderToString(<AgenteView id={a.id} state={ready} />);
      const recs = a.recommendations;
      expect(count(html, "card rec")).toBe(recs.length);
      expect(count(html, "evidence evidence-light")).toBe(recs.length);
      expect(count(html, "evidence-item")).toBe(recs.reduce((n, r) => n + r.evidence.length, 0));
    }
  });

  it("cada propuesta de la bandeja y la prioridad muestran su evidencia", () => {
    const bandeja = renderToString(<BandejaView state={ready} />);
    const pendientes = fixtureData.actions.filter((a) => a.status === "propuesto");
    expect(count(bandeja, "evidence evidence-light")).toBe(pendientes.length);
    const prioridad = renderToString(<PrioridadView state={ready} />);
    expect(count(prioridad, "evidence evidence-dark")).toBe(1);
    expect(count(prioridad, "evidence-item")).toBe(fixtureData.priority.evidence.length);
  });
});
