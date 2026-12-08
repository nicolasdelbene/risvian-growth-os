// S008-C5: aprobar o rechazar en la bandeja cambia el estado y se ve en la cola de Prioridad, sin red.
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Screen, withDecisions } from "../App.tsx";
import { fixtureData } from "../data/fixture.ts";
import { fixtureProvider } from "../data/provider.ts";
import { applyDecisions, decide, pending, undo, type Decisions } from "../lib/queue.ts";
import { PERIODS } from "../data/periods.ts";

const ready = { status: "ready" as const, data: fixtureData };

/** El chip de estado de la acción en la cola de Prioridad. */
function queueStatus(html: string, title: string): string | undefined {
  const i = html.indexOf(`<span class="queue-title">${title}</span>`);
  if (i < 0) return undefined;
  return html.slice(i).match(/chip-action-([a-z]+)/)?.[1];
}

describe("bandeja de aprobaciones", () => {
  const fetchSpy = vi.fn();
  const xhrSpy = vi.fn();
  beforeEach(() => {
    vi.stubGlobal("fetch", fetchSpy);
    vi.stubGlobal("XMLHttpRequest", xhrSpy);
    vi.stubGlobal("WebSocket", xhrSpy);
    vi.stubGlobal("navigator", { sendBeacon: xhrSpy });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    fetchSpy.mockReset();
    xhrSpy.mockReset();
  });

  it("aprobar y rechazar cambian el estado y se reflejan en la cola de Prioridad", async () => {
    const data = await fixtureProvider.load("casa-norte", PERIODS.semana.range);
    const state = { status: "ready" as const, data };
    const [a1, a2] = pending(data.actions);
    let decisions: Decisions = {};

    let prioridad = renderToString(<Screen route={{ name: "prioridad" }} state={withDecisions(state, decisions)} />);
    expect(queueStatus(prioridad, a1.title)).toBe("propuesto");
    expect(queueStatus(prioridad, a2.title)).toBe("propuesto");

    decisions = decide(decisions, data.actions, a1.id, "aprobado");
    decisions = decide(decisions, data.actions, a2.id, "rechazado");
    const after = withDecisions(state, decisions);
    prioridad = renderToString(<Screen route={{ name: "prioridad" }} state={after} />);
    expect(queueStatus(prioridad, a1.title)).toBe("aprobado");
    expect(queueStatus(prioridad, a2.title)).toBe("rechazado");

    const bandeja = renderToString(<Screen route={{ name: "bandeja" }} state={after} decisions={decisions} />);
    expect(bandeja).not.toContain(`Aprobar: ${a1.title}`);
    expect(bandeja).not.toContain(`Rechazar: ${a2.title}`);
    const before = pending(data.actions).length;
    expect(bandeja).toContain(`Pendientes<span class="filter-count">${before - 2}</span>`);

    decisions = undo(decisions, a1.id);
    prioridad = renderToString(<Screen route={{ name: "prioridad" }} state={withDecisions(state, decisions)} />);
    expect(queueStatus(prioridad, a1.title)).toBe("propuesto");

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(xhrSpy).not.toHaveBeenCalled();
  });

  it("solo se decide lo propuesto: lo que está midiendo no cambia", () => {
    const midiendo = fixtureData.actions.find((a) => a.status === "midiendo")!;
    const d = decide({}, fixtureData.actions, midiendo.id, "rechazado");
    expect(d).toEqual({});
    expect(applyDecisions(fixtureData.actions, d)).toEqual(fixtureData.actions);
  });

  it("la bandeja dice que aprobar no publica ni gasta", () => {
    const html = renderToString(<Screen route={{ name: "bandeja" }} state={ready} />);
    expect(html).toContain("Aprobar no ejecuta nada todavía");
    expect(html).toContain("no gasta plata");
  });
});
