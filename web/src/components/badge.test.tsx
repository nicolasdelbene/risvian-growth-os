// Spec 018: el contador "Aprobar N" y la insignia de la bandeja cuentan solo acciones reales.
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { fixtureData } from "../data/fixture.ts";
import { pendingBadge } from "../lib/queue.ts";
import { Sidebar, Topbar } from "./Layout.tsx";

const side = (n: number | null) =>
  renderToString(<Sidebar route={{ name: "resumen" }} brandName="Marca" modules={null} pendingCount={n} activeAlerts={0} demo={false} />);
const top = (n: number | null) =>
  renderToString(<Topbar brandName="Marca" section="Resumen" periodLabel="Esta semana" pendingCount={n} onMenu={() => {}} />);

describe("contador de pendientes", () => {
  it("el fixture cuenta las propuestas; el modo API no cuenta nada", () => {
    const real = fixtureData.actions.filter((a) => a.status === "propuesto").length;
    expect(real).toBeGreaterThan(0);
    expect(pendingBadge(true, fixtureData.actions)).toBe(real);
    expect(pendingBadge(false, fixtureData.actions)).toBeNull();
  });

  it("con contador se ve el número; sin él, el botón Aprobar queda solo", () => {
    expect(top(3)).toContain('aria-label="3 pendientes"');
    expect(side(3)).toContain('aria-label="3 pendientes"');
    expect(top(null)).not.toContain("btn-count");
    expect(top(null)).toContain("Aprobar");
    expect(side(null)).not.toContain("pendientes");
  });
});
