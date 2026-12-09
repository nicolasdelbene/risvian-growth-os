// Spec 010 · C8: apiProvider contra un fetch falso (sin red), estados de error y fallback al fixture.
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { App, isUnauthorized } from "../App.tsx";
import { ErrorState } from "../components/StateViews.tsx";
import { toLoadError } from "../lib/useDashboard.ts";
import { AccesoView, ACCESS_MESSAGES } from "../screens/Acceso.tsx";
import { ResumenView } from "../screens/Resumen.tsx";
import { ApiError, chooseProvider, clearToken, createApiProvider, readToken, saveToken, TOKEN_KEY } from "./apiProvider.ts";
import { fixtureData } from "./fixture.ts";
import { fixtureProvider } from "./provider.ts";

const RANGE = { from: "2026-12-02", to: "2026-12-08" };
const TOKEN = "token-sintetico-del-test-0001";

function memoryStorage(initial: Record<string, string> = {}) {
  const m = new Map(Object.entries(initial));
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    dump: () => Object.fromEntries(m),
  };
}

function fakeFetch(respond: (url: string, init?: RequestInit) => Response | Promise<Response>) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const f = (async (url: string, init?: RequestInit) => {
    calls.push({ url: String(url), init });
    return respond(String(url), init);
  }) as unknown as typeof fetch;
  return { f, calls };
}

async function failure(p: Promise<unknown>): Promise<ApiError> {
  try {
    await p;
  } catch (e) {
    if (e instanceof ApiError) return e;
    throw e;
  }
  throw new Error("se esperaba un error");
}

describe("apiProvider", () => {
  it("carga un DashboardData válido con el token en Authorization y el período en la URL", async () => {
    const { f, calls } = fakeFetch(() => new Response(JSON.stringify(fixtureData), { status: 200 }));
    const provider = createApiProvider({ baseUrl: "https://api.ejemplo.test/", getToken: () => TOKEN, fetch: f });
    const data = await provider.load("ignorado", RANGE);
    expect(data.brand).toEqual(fixtureData.brand);
    expect(data.kpis).toHaveLength(4);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("https://api.ejemplo.test/api/dashboard?from=2026-12-02&to=2026-12-08");
    expect(new Headers(calls[0].init?.headers).get("Authorization")).toBe(`Bearer ${TOKEN}`);
  });

  it("401 da el error no-autorizado, que devuelve a la pantalla de acceso con el aviso", async () => {
    const { f } = fakeFetch(() => new Response(JSON.stringify({ error: "acceso inválido" }), { status: 401 }));
    const e = await failure(createApiProvider({ baseUrl: "https://api.ejemplo.test", getToken: () => TOKEN, fetch: f }).load("x", RANGE));
    expect(e.kind).toBe("no-autorizado");
    expect(isUnauthorized(toLoadError(e))).toBe(true);
    const html = renderToString(<AccesoView error="rechazado" onSubmit={() => {}} />);
    expect(html).toContain('role="alert"');
    expect(html).toContain(ACCESS_MESSAGES.rechazado.replace(":", ":"));
  });

  it("una falla de red muestra el estado de error con reintento y el motivo", async () => {
    const { f } = fakeFetch(() => {
      throw new TypeError("Failed to fetch");
    });
    const e = await failure(createApiProvider({ baseUrl: "https://api.ejemplo.test", getToken: () => TOKEN, fetch: f }).load("x", RANGE));
    expect(e.kind).toBe("red");
    const state = toLoadError(e);
    expect(isUnauthorized(state)).toBe(false);
    const html = renderToString(<ResumenView state={state} onRetry={() => {}} />);
    expect(html).toContain('role="alert"');
    expect(html).toContain("Reintentar");
    expect(html).toContain("No pudimos conectar con el servidor");
    expect(renderToString(<ErrorState message={e.message} />)).toContain("Revisá tu conexión");
  });

  it("rechaza respuestas con otra forma y errores del servidor, y no llama sin token", async () => {
    const bad = fakeFetch(() => new Response(JSON.stringify({ hola: 1 }), { status: 200 }));
    expect((await failure(createApiProvider({ baseUrl: "u", getToken: () => TOKEN, fetch: bad.f }).load("x", RANGE))).kind).toBe("invalido");
    const down = fakeFetch(() => new Response("", { status: 502 }));
    expect((await failure(createApiProvider({ baseUrl: "u", getToken: () => TOKEN, fetch: down.f }).load("x", RANGE))).kind).toBe("servidor");
    const none = fakeFetch(() => new Response("{}"));
    expect((await failure(createApiProvider({ baseUrl: "u", getToken: () => null, fetch: none.f }).load("x", RANGE))).kind).toBe("sin-token");
    expect(none.calls).toHaveLength(0);
  });

  it("sin VITE_API_URL usa el fixture", () => {
    expect(chooseProvider(undefined, { getToken: () => null }).provider).toBe(fixtureProvider);
    expect(chooseProvider("", { getToken: () => null }).mode).toBe("fixture");
    expect(chooseProvider("https://api.ejemplo.test", { getToken: () => null }).mode).toBe("api");
  });

  it("el token vive en sessionStorage: se guarda, se lee y se borra", () => {
    const s = memoryStorage();
    expect(readToken(s)).toBeNull();
    saveToken(s, TOKEN);
    expect(s.dump()).toEqual({ [TOKEN_KEY]: TOKEN });
    expect(readToken(s)).toBe(TOKEN);
    clearToken(s);
    expect(readToken(s)).toBeNull();
  });

  it("con API y sin token muestra el ingreso (con el código de la marca como respaldo); con token, el panel; sin API, el panel del fixture", () => {
    vi.stubGlobal("window", { location: { hash: "#/prioridad" } });
    const { f, calls } = fakeFetch(() => new Response("{}"));
    // Spec 011: la entrada principal es el ingreso por email; el código de la marca queda a un clic.
    const access = renderToString(<App config={{ apiUrl: "https://api.ejemplo.test", storage: memoryStorage(), fetch: f }} />);
    expect(access).toContain("Mandame el enlace");
    expect(access).toContain("Entrar con el código");
    expect(access).not.toContain("Prioridad de la semana");
    const panel = renderToString(
      <App config={{ apiUrl: "https://api.ejemplo.test", storage: memoryStorage({ [TOKEN_KEY]: TOKEN }), fetch: f }} />,
    );
    expect(panel).not.toContain("Código de acceso");
    expect(panel).toContain('role="status"');
    const fixture = renderToString(<App config={{ storage: memoryStorage() }} />);
    expect(fixture).not.toContain("Código de acceso");
    expect(calls).toHaveLength(0); // renderToString no corre efectos: nada sale a la red
    vi.unstubAllGlobals();
  });

  it("la pantalla de acceso sin error no muestra aviso", () => {
    const html = renderToString(<AccesoView onSubmit={() => {}} />);
    expect(html).not.toContain('role="alert"');
    expect(ACCESS_MESSAGES.vacio).toContain("Pegá el código");
  });
});
