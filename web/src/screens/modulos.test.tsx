// S008-C2: el menú lista los 8 módulos; los 6 no activos dicen "Próximamente" y su ruta muestra la
// pantalla de módulo no disponible, sin números.
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MODULE_NAMES, Sidebar } from "../components/Layout.tsx";
import { fixtureData } from "../data/fixture.ts";
import { MODULE_IDS, parseRoute } from "../lib/routes.ts";
import { ModuloView } from "./Modulo.tsx";

const ready = { status: "ready" as const, data: fixtureData };
const menu = renderToString(
  <Sidebar route={{ name: "prioridad" }} brandName="Casa Norte" modules={fixtureData.modules} pendingCount={4} activeAlerts={3} />,
);

describe("módulos en el menú", () => {
  it("lista los 8 módulos con su enlace", () => {
    expect(MODULE_IDS).toHaveLength(8);
    for (const id of MODULE_IDS) {
      expect(menu).toContain(`href="#/modulos/${id}"`);
      expect(menu).toContain(MODULE_NAMES[id].replace("&", "&amp;"));
    }
  });

  it("marca Próximamente exactamente los 6 no activos", () => {
    const inactive = fixtureData.modules.filter((m) => m.status === "proximamente").map((m) => m.id);
    expect(inactive).toHaveLength(6);
    expect(fixtureData.modules.filter((m) => m.status === "activo").map((m) => m.id)).toEqual(["paid-growth", "store-conversion"]);
    for (const id of MODULE_IDS) {
      const link = menu.match(new RegExp(`<a href="#/modulos/${id}"[^>]*>(.*?)</a>`))?.[1] ?? "";
      expect(link.includes("Próximamente"), id).toBe(inactive.includes(id));
    }
  });

  it("la ruta de cada módulo no activo muestra la pantalla no disponible, sin números", () => {
    for (const m of fixtureData.modules.filter((x) => x.status === "proximamente")) {
      const route = parseRoute(`#/modulos/${m.id}`);
      expect(route).toEqual({ name: "modulo", id: m.id });
      const html = renderToString(<ModuloView id={m.id} state={ready} />);
      expect(html).toContain('data-testid="modulo-no-disponible"');
      expect(html).toContain("Próximamente");
      expect(html).toContain("todavía no está disponible");
      expect(html).not.toMatch(/\$\s?\d|kpi-value|evidence-value|<table/);
    }
  });

  it("los módulos activos muestran sus datos, no la pantalla no disponible", () => {
    for (const id of ["paid-growth", "store-conversion"] as const) {
      const html = renderToString(<ModuloView id={id} state={ready} />);
      expect(html).not.toContain("modulo-no-disponible");
      expect(html).toContain("kpi-value");
    }
  });
});
