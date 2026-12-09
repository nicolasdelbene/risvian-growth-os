// Barra lateral fija que la persona oculta o muestra; la elección se recuerda entre visitas.
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { App, readSidebarHidden, saveSidebarHidden, SIDEBAR_KEY } from "../App.tsx";
import { Sidebar, Topbar } from "./Layout.tsx";

function prefs(initial: Record<string, string> = {}) {
  const m = new Map(Object.entries(initial));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
}
const session = { getItem: () => null, setItem: () => {}, removeItem: () => {} };

describe("barra lateral", () => {
  it("la preferencia de oculto se guarda y se lee; sin almacenamiento queda visible", () => {
    const p = prefs();
    expect(readSidebarHidden(p)).toBe(false);
    saveSidebarHidden(p, true);
    expect(p.m.get(SIDEBAR_KEY)).toBe("oculto");
    expect(readSidebarHidden(p)).toBe(true);
    saveSidebarHidden(p, false);
    expect(readSidebarHidden(p)).toBe(false);
    expect(readSidebarHidden(null)).toBe(false);
    const broken = { getItem: () => { throw new Error("bloqueado"); }, setItem: () => { throw new Error("bloqueado"); } };
    expect(readSidebarHidden(broken)).toBe(false);
    expect(() => saveSidebarHidden(broken, true)).not.toThrow();
  });

  it("el panel arranca con la barra como la dejó la persona", () => {
    vi.stubGlobal("window", { location: { hash: "#/resumen" } });
    const hidden = renderToString(<App config={{ storage: session, prefs: prefs({ [SIDEBAR_KEY]: "oculto" }) }} />);
    expect(hidden).toContain('data-sidebar="oculto"');
    expect(hidden).toContain('aria-label="Mostrar menú"');
    const shown = renderToString(<App config={{ storage: session, prefs: prefs() }} />);
    expect(shown).toContain('data-sidebar="visible"');
    expect(shown).toContain('aria-label="Ocultar menú"');
    expect(shown).not.toContain('aria-label="Mostrar menú"');
    vi.unstubAllGlobals();
  });

  it("la barra ofrece ocultarse y el encabezado, mostrarla", () => {
    const side = renderToString(
      <Sidebar route={{ name: "resumen" }} brandName="Marca" modules={null} pendingCount={0} activeAlerts={0} onHide={() => {}} />,
    );
    expect(side).toContain('aria-label="Ocultar menú"');
    const top = renderToString(
      <Topbar brandName="Marca" section="Resumen" periodLabel="Esta semana" pendingCount={0} onMenu={() => {}} sidebarHidden onShowSidebar={() => {}} />,
    );
    expect(top).toContain('aria-label="Mostrar menú"');
  });

  it("la nota de datos de ejemplo solo aparece con el fixture", () => {
    const props = { route: { name: "resumen" } as const, brandName: "Marca", modules: null, pendingCount: 0, activeAlerts: 0 };
    expect(renderToString(<Sidebar {...props} />)).toContain("Datos de ejemplo");
    expect(renderToString(<Sidebar {...props} demo={false} />)).not.toContain("Datos de ejemplo");
  });
});
