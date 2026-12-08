// S008-C3: una vista por cada uno de los 7 agentes; el Creativo figura como "Después del curso".
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { fixtureData } from "../data/fixture.ts";
import { AGENT_IDS, parseRoute } from "../lib/routes.ts";
import { AgentesView, AgenteView } from "./Agentes.tsx";

const ready = { status: "ready" as const, data: fixtureData };
const NAMES = ["Orquestador", "Analista de Ads", "Analista de tienda", "Estratega", "Investigador", "Evaluador", "Creativo"];

describe("agentes", () => {
  it("el fixture trae los 7 agentes", () => {
    expect(fixtureData.agents.map((a) => a.name)).toEqual(NAMES);
    expect(fixtureData.agents.map((a) => a.id)).toEqual(AGENT_IDS);
  });

  it("la lista enlaza a la vista de cada agente", () => {
    const html = renderToString(<AgentesView state={ready} />);
    for (const id of AGENT_IDS) expect(html).toContain(`href="#/agentes/${id}"`);
  });

  it("cada agente tiene su ruta y su vista", () => {
    for (const a of fixtureData.agents) {
      expect(parseRoute(`#/agentes/${a.id}`)).toEqual({ name: "agente", id: a.id });
      const html = renderToString(<AgenteView id={a.id} state={ready} />);
      expect(html).toContain(a.name);
      if (a.status === "activo") {
        expect(html).toContain("Qué hizo");
        expect(html).toContain("Con qué datos");
        expect(html).toContain("Qué recomienda");
      }
    }
  });

  it("el Creativo figura como Después del curso, en la lista y en su vista", () => {
    const creativo = fixtureData.agents.find((a) => a.id === "creativo")!;
    expect(creativo.status).toBe("despues-del-curso");
    expect(fixtureData.agents.filter((a) => a.status === "activo")).toHaveLength(6);
    const list = renderToString(<AgentesView state={ready} />);
    const card = list.match(/<a[^>]*href="#\/agentes\/creativo"[^>]*>(.*?)<\/a>/)?.[1] ?? "";
    expect(card).toContain("Después del curso");
    const view = renderToString(<AgenteView id="creativo" state={ready} />);
    expect(view).toContain("Después del curso");
    expect(view).not.toContain("evidence-value");
  });
});
