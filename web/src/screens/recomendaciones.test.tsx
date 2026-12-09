// S020-C5: en modo API la Prioridad muestra la recomendación principal y la cola reales, el estado vacío sin
// datos, y los botones piden la decisión al API y la pantalla muestra el estado que devolvió. Datos sintéticos;
// el API es un fetch falso.
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Screen } from "../App.tsx";
import { createRecommendationsClient } from "../data/apiProvider.ts";
import { fixtureData } from "../data/fixture.ts";
import {
  EMPTY_TITLE,
  mainRecommendation,
  replaceRecommendation,
  toAgentRec,
  type ApiRecommendation,
} from "../data/recommendations.ts";
import type { RecsPanel } from "./Prioridad.tsx";

const ready = { status: "ready" as const, data: { ...fixtureData, priority: { ...fixtureData.priority, source: "example" as const } } };
const W = { from: "2026-11-09", to: "2026-12-08" };

const rec = (over: Partial<ApiRecommendation>): ApiRecommendation => ({
  id: "spend-without-purchases:2026-11-09:c1",
  agent: "ads-analyst",
  rule: "spend-without-purchases",
  subject: "c1",
  title: "Pausá «Campaña sintética»",
  body: "Gastó $ 160 sin ninguna compra en la ventana.",
  priority: 1,
  status: "proposed",
  evidence: [
    { label: "Gasto de «Campaña sintética»", value: 160, unit: "ARS", source: "meta", window: W },
    { label: "Compras de «Campaña sintética»", value: 0, unit: "compras", source: "meta", window: W },
  ],
  windowStart: W.from,
  windowEnd: W.to,
  createdAt: "2026-12-09T11:00:00.000Z",
  ...over,
});

const LIST: ApiRecommendation[] = [
  rec({}),
  rec({
    id: "stale-pending-orders:2026-11-09:store",
    agent: "store-analyst",
    rule: "stale-pending-orders",
    subject: "store",
    title: "Seguí los 2 pedidos pendientes viejos",
    body: "Hay 2 pedidos sin cobrar.",
    evidence: [{ label: "Pedidos pendientes viejos", value: 2, unit: "pedidos", source: "tiendanube", window: W }],
  }),
  rec({ id: "cpa-above-account:2026-11-09:c2", rule: "cpa-above-account", subject: "c2", title: "Revisá «Campaña cara»", priority: 2, status: "rejected" }),
];

const panel = (list: ApiRecommendation[] | null, over: Partial<RecsPanel> = {}): RecsPanel => ({
  state: list ? { status: "ready", data: list.map(toAgentRec) } : { status: "loading" },
  busy: null,
  error: null,
  onDecide: () => {},
  ...over,
});

const render = (recs?: RecsPanel) => renderToString(<Screen route={{ name: "prioridad" }} state={ready} recs={recs} />);
const doFirst = (html: string) => html.slice(html.indexOf('class="do-first"'), html.indexOf('class="card queue"'));
const queue = (html: string) => html.slice(html.indexOf('class="card queue"'));

describe("Prioridad con recomendaciones reales", () => {
  it("la principal es la primera propuesta, con su evidencia y su agente; la cola trae el resto con agente y estado", () => {
    const html = render(panel(LIST));
    const main = doFirst(html);
    expect(main).toContain("Pausá «Campaña sintética»");
    expect(main).toContain("Gasto de «Campaña sintética»");
    expect(main).toContain("$ 160");
    expect(main).toContain("Analista de Ads");
    expect(main).toContain('aria-label="Aprobar: Pausá «Campaña sintética»"');
    expect(main).toContain('aria-label="Rechazar: Pausá «Campaña sintética»"');
    const q = queue(html);
    expect(q).toContain("Seguí los 2 pedidos pendientes viejos");
    expect(q).toContain("Analista de tienda");
    expect(q).toContain("Revisá «Campaña cara»");
    expect(q).toContain("chip-action-rechazado");
    expect(q).toContain('aria-label="Aprobar: Seguí los 2 pedidos pendientes viejos"');
    expect(q).not.toContain('aria-label="Aprobar: Revisá «Campaña cara»"');
    expect(q).not.toContain("Pausá «Campaña sintética»");
  });

  it("sin el rótulo Ejemplo ni el contenido de muestra cuando hay datos reales", () => {
    const html = render(panel(LIST));
    expect(html).not.toContain('data-example="true"');
    expect(html).not.toContain(fixtureData.priority.headline);
    expect(html).not.toContain(fixtureData.priority.weekLabel);
    for (const a of fixtureData.actions) expect(html).not.toContain(`<span class="queue-title">${a.title}</span>`);
  });

  it("sin recomendaciones: estado vacío claro, sin nada inventado", () => {
    const html = render(panel([]));
    expect(html).toContain(EMPTY_TITLE);
    expect(html).not.toContain("Hacer primero");
    expect(html).not.toContain('data-example="true"');
    expect(html).not.toContain(fixtureData.priority.headline);
    expect(html).not.toContain("Cola de los agentes");
  });

  it("todo decidido: no hay principal ni botones, la cola muestra las decisiones", () => {
    const html = render(panel(LIST.map((r) => ({ ...r, status: "approved" as const }))));
    expect(html).toContain("No queda nada por revisar");
    expect(html).not.toContain("Aprobar:");
    expect(mainRecommendation(LIST.map((r) => toAgentRec({ ...r, status: "approved" })))).toBeNull();
  });

  it("cargando y error de las recomendaciones; el error de una decisión se avisa", () => {
    expect(render(panel(null))).toContain("Cargando las recomendaciones");
    expect(render(panel(null, { state: { status: "error", message: "El servidor respondió 502." }, onRetry: () => {} }))).toContain("Reintentar");
    expect(render(panel(LIST, { error: "No pudimos guardar tu decisión. Probá de nuevo." }))).toContain("No pudimos guardar tu decisión");
    expect(render(panel(LIST, { busy: LIST[0].id }))).toMatch(/disabled=""[^>]*aria-label="Aprobar: Pausá/);
  });

  it("el modo fixture queda como está: prioridad y cola de ejemplo", () => {
    const html = render(undefined);
    expect(html).toContain(fixtureData.priority.headline);
    expect(html).toContain('data-example="true"');
  });
});

describe("los botones llaman al API y la pantalla muestra lo que guardó", () => {
  function fakeApi() {
    const calls: { url: string; method: string; auth: string | null; body: string | null }[] = [];
    let rows = LIST.map((r) => ({ ...r }));
    const f = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input);
      const headers = new Headers(init?.headers);
      calls.push({ url, method: init?.method ?? "GET", auth: headers.get("Authorization"), body: init?.body ? String(init.body) : null });
      const path = new URL(url).pathname;
      if (path === "/api/recommendations") return Response.json({ recommendations: rows });
      const id = decodeURIComponent(path.replace("/api/recommendations/", ""));
      const row = rows.find((r) => r.id === id);
      if (!row) return Response.json({ error: "recomendación no encontrada" }, { status: 404 });
      if (row.status !== "proposed") return Response.json({ error: "ya no está propuesta", recommendation: row }, { status: 409 });
      const next = { ...row, status: JSON.parse(String(init?.body)).status };
      rows = rows.map((r) => (r.id === id ? next : r));
      return Response.json({ recommendation: next });
    }) as typeof fetch;
    return { calls, f };
  }

  it("Aprobar la principal hace POST con su id y la cola la muestra Aprobada; la siguiente pasa a principal", async () => {
    const { calls, f } = fakeApi();
    const client = createRecommendationsClient({ baseUrl: "https://api.ejemplo.test/", getToken: () => "token-sintetico-020", fetch: f });
    let list = await client.list();
    expect(calls[0]).toMatchObject({ url: "https://api.ejemplo.test/api/recommendations", method: "GET", auth: "Bearer token-sintetico-020" });

    const updated = await client.decide(list[0].id, "approved");
    expect(calls[1].method).toBe("POST");
    expect(calls[1].url).toBe(`https://api.ejemplo.test/api/recommendations/${encodeURIComponent(list[0].id)}`);
    expect(JSON.parse(calls[1].body ?? "")).toEqual({ status: "approved" });
    list = replaceRecommendation(list, updated);

    const html = render(panel(list));
    expect(doFirst(html)).toContain("Seguí los 2 pedidos pendientes viejos");
    const q = queue(html);
    const i = q.indexOf("Pausá «Campaña sintética»");
    expect(q.slice(i).match(/chip-action-([a-z]+)/)?.[1]).toBe("aprobado");
  });

  it("Rechazar cambia a Rechazado; una segunda decisión (409) muestra el estado que tiene la base", async () => {
    const { calls, f } = fakeApi();
    const client = createRecommendationsClient({ baseUrl: "https://api.ejemplo.test", getToken: () => "token-sintetico-020", fetch: f });
    const id = "stale-pending-orders:2026-11-09:store";
    const first = await client.decide(id, "rejected");
    expect(first.status).toBe("rejected");
    const again = await client.decide(id, "approved");
    expect(again.status).toBe("rejected");
    expect(calls.every((c) => c.url.startsWith("https://api.ejemplo.test/api/recommendations"))).toBe(true);
  });

  it("con sesión por email la marca elegida viaja en ?brand= y un 401 es no-autorizado", async () => {
    const { calls, f } = fakeApi();
    const client = createRecommendationsClient({ baseUrl: "https://api.ejemplo.test", getToken: () => "jwt.sintetico.x", getBrand: () => "marca-b", fetch: f });
    await client.list();
    expect(calls[0].url).toBe("https://api.ejemplo.test/api/recommendations?brand=marca-b");
    const denied = createRecommendationsClient({ baseUrl: "https://api.ejemplo.test", getToken: () => "t", fetch: (async () => new Response("", { status: 401 })) as typeof fetch });
    await expect(denied.list()).rejects.toMatchObject({ kind: "no-autorizado" });
  });

  it("las unidades del agente se formatean como el resto del panel", () => {
    const r = toAgentRec(rec({ evidence: [
      { label: "a", value: 160, unit: "ARS", source: "meta", window: W },
      { label: "b", value: 20, unit: "%", source: "tiendanube", window: W },
      { label: "c", value: 2.1, unit: "x", source: "meta", window: W },
      { label: "d", value: 5, unit: "días", source: "tiendanube", window: W },
      { label: "e", value: 3, unit: "pedidos", source: "tiendanube", window: W },
    ] }));
    expect(r.evidence.map((e) => e.unit)).toEqual(["currency", "percent", "ratio", "days", "count"]);
    expect(r.evidence[0].currency).toBe("ARS");
    expect(r.agentId).toBe("analista-ads");
    expect(r.status).toBe("propuesto");
  });
});
