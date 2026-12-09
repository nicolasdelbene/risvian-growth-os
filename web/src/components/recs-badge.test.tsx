// S020-C6: en modo API el contador "Aprobar N" cuenta solo recomendaciones reales propuestas; en el fixture
// sigue contando las acciones propuestas. La insignia de la bandeja (de ejemplo en modo API) no lleva número.
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { fixtureData } from "../data/fixture.ts";
import { pendingBadge } from "../lib/queue.ts";
import { Topbar } from "./Layout.tsx";

const real = [{ status: "proposed" }, { status: "approved" }, { status: "proposed" }, { status: "rejected" }];

describe("contador Aprobar N con recomendaciones reales", () => {
  it("modo API: cuenta solo las propuestas reales, nunca las acciones de ejemplo", () => {
    expect(pendingBadge(false, fixtureData.actions, real)).toBe(2);
    expect(pendingBadge(false, fixtureData.actions, [])).toBe(0);
    expect(pendingBadge(false, fixtureData.actions, real.map(() => ({ status: "approved" })))).toBe(0);
    // Antes de que lleguen las recomendaciones no hay número.
    expect(pendingBadge(false, fixtureData.actions, null)).toBeNull();
    expect(pendingBadge(false, fixtureData.actions)).toBeNull();
  });

  it("fixture: igual que antes, cuenta las acciones propuestas y no mira recomendaciones", () => {
    const n = fixtureData.actions.filter((a) => a.status === "propuesto").length;
    expect(pendingBadge(true, fixtureData.actions)).toBe(n);
    expect(pendingBadge(true, fixtureData.actions, real)).toBe(n);
  });

  it("en modo API el botón muestra el número real y lleva a la Prioridad; en fixture, a la bandeja", () => {
    const api = renderToString(
      <Topbar brandName="Marca" section="Prioridad" periodLabel="Esta semana" pendingCount={pendingBadge(false, [], real)} approveHref="#/prioridad" onMenu={() => {}} />,
    );
    expect(api).toContain('aria-label="2 pendientes"');
    expect(api).toContain('href="#/prioridad"');
    const fx = renderToString(<Topbar brandName="Marca" section="Resumen" periodLabel="Esta semana" pendingCount={3} onMenu={() => {}} />);
    expect(fx).toContain('href="#/bandeja"');
  });
});
