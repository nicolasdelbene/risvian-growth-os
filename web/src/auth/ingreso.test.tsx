// Spec 011 · ingreso por enlace al email en el panel. Sin red: fetch falso, almacenamiento en memoria y
// reloj fijo. Los tests de render (C7) usan renderToString, que no corre efectos.
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { App, initialView } from "../App.tsx";
import { INGRESO_MESSAGES, IngresoView, MarcasView } from "../screens/Ingreso.tsx";
import { cleanCallbackUrl, parseCallback } from "./callback.ts";
import { createAuthClient } from "./client.ts";
import { completeCallback, logout, requestLink, resume, type FlowDeps } from "./flow.ts";
import { challengeFor } from "./pkce.ts";
import { BRAND_KEY, INACTIVITY_MS, loadSession, SESSION_KEY, touchSession, VERIFIER_KEY } from "./session.ts";

const NOW = Date.parse("2026-12-08T15:00:00Z");
const API = "https://api.ejemplo.test";
const A = { id: "00000000-0000-4000-8000-00000000000a", name: "Marca A sintética", role: "member" };
const B = { id: "00000000-0000-4000-8000-00000000000b", name: "Marca B sintética", role: "member" };

function memoryStorage(initial: Record<string, string> = {}) {
  const m = new Map(Object.entries(initial));
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    dump: () => Object.fromEntries(m),
  };
}

const session = (lastActivity: number, accessToken = "a.b.c") =>
  JSON.stringify({ accessToken, refreshToken: "rt-sintetico", expiresAt: NOW / 1000 + 3600, email: "a@ejemplo.test", lastActivity });

function fakeFetch(respond: (url: string, init?: RequestInit) => Response | Promise<Response>) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const f = (async (url: string, init?: RequestInit) => {
    calls.push({ url: String(url), init });
    return respond(String(url), init);
  }) as unknown as typeof fetch;
  return { f, calls };
}

const jsonRes = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const deps = (f: typeof fetch, storage = memoryStorage()): FlowDeps & { storage: ReturnType<typeof memoryStorage> } => ({
  client: createAuthClient({ baseUrl: API, fetch: f }),
  storage,
  now: () => NOW,
});

describe("C7 pantalla de ingreso", () => {
  it("inicial: pide el email, sin aviso, con el código de la marca como respaldo", () => {
    const html = renderToString(<IngresoView state="inicial" onSubmit={() => {}} onUseToken={() => {}} />);
    expect(html).toContain("Entrá al panel de tu marca");
    expect(html).toContain('type="email"');
    expect(html).toContain("Mandame el enlace");
    expect(html).toContain("Entrar con el código");
    expect(html).not.toContain('role="alert"');
  });

  it("enviado: \"Revisá tu correo\" con un texto que no confirma que el email exista", () => {
    const html = renderToString(<IngresoView state="enviado" email="a@ejemplo.test" onSubmit={() => {}} />);
    expect(html).toContain("Revisá tu correo");
    expect(html).toContain("Si <strong");
    expect(html).toContain("a@ejemplo.test");
    expect(html).toContain("Usar otro email");
    expect(html).not.toContain('type="email"');
  });

  it("error: sin conexión y falla del servidor muestran su aviso con el formulario", () => {
    for (const state of ["sin-conexion", "error"] as const) {
      const html = renderToString(<IngresoView state={state} onSubmit={() => {}} />);
      expect(html).toContain('role="alert"');
      expect(html).toContain(INGRESO_MESSAGES[state]);
      expect(html).toContain("Mandame el enlace");
    }
  });

  it("enlace vencido: avisa y deja pedir uno nuevo; también desde la URL de la vuelta", () => {
    const html = renderToString(<IngresoView state="vencido" onSubmit={() => {}} />);
    expect(html).toContain("El enlace venció");
    expect(html).toContain("Mandame el enlace");
    const href = `${API}/?error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired#/prioridad`;
    const app = renderToString(<App config={{ apiUrl: API, storage: memoryStorage(), persistent: memoryStorage(), href, now: () => NOW }} />);
    expect(app).toContain("El enlace venció");
  });

  it("la sesión vencida por 7 días sin uso devuelve al ingreso y se borra", () => {
    vi.stubGlobal("window", { location: { hash: "#/prioridad" } });
    const persistent = memoryStorage({ [SESSION_KEY]: session(NOW - INACTIVITY_MS - 1), [BRAND_KEY]: A.id });
    const html = renderToString(<App config={{ apiUrl: API, storage: memoryStorage(), persistent, now: () => NOW }} />);
    expect(html).toContain("Tu sesión venció");
    expect(html).not.toContain("Prioridad de la semana");
    expect(persistent.dump()).toEqual({});
    // Con uso reciente la sesión sigue: la pantalla es "Entrando…" mientras se leen las marcas.
    const fresh = memoryStorage({ [SESSION_KEY]: session(NOW - INACTIVITY_MS + 60_000) });
    expect(renderToString(<App config={{ apiUrl: API, storage: memoryStorage(), persistent: fresh, now: () => NOW }} />)).toContain("Entrando");
    vi.unstubAllGlobals();
  });

  it("selector de marca: una opción por marca y cerrar sesión", () => {
    const html = renderToString(<MarcasView brands={[A, B]} onPick={() => {}} onLogout={() => {}} />);
    expect(html).toContain("Marca A sintética");
    expect(html).toContain("Marca B sintética");
    expect(html).toContain("Cerrar sesión");
  });
});

describe("flujo del ingreso", () => {
  it("pedir el enlace: guarda el verificador y manda solo su SHA-256 al Worker", async () => {
    const { f, calls } = fakeFetch(() => jsonRes(200, { ok: true }));
    const d = deps(f);
    expect(await requestLink(d, "  A@Ejemplo.test ")).toBe("enviado");
    const verifier = d.storage.getItem(VERIFIER_KEY) ?? "";
    expect(verifier).toMatch(/^[A-Za-z0-9_-]{86}$/);
    expect(calls[0].url).toBe(`${API}/auth/link`);
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({ email: "a@ejemplo.test", codeChallenge: await challengeFor(verifier) });
    expect(String(calls[0].init?.body)).not.toContain(verifier);
    expect(await requestLink(d, "no-es-un-email")).toBe("email-invalido");
    const offline = deps((async () => { throw new TypeError("Failed to fetch"); }) as unknown as typeof fetch);
    expect(await requestLink(offline, "a@ejemplo.test")).toBe("sin-conexion");
  });

  it("la vuelta del enlace: canjea el código, guarda la sesión y entra a la única marca o al selector", async () => {
    const one = fakeFetch((url) =>
      url.endsWith("/auth/session") ? jsonRes(200, { accessToken: "a.b.c", refreshToken: "r1", expiresAt: NOW / 1000 + 3600, email: "a@ejemplo.test" }) : jsonRes(200, { email: "a@ejemplo.test", brands: [A] }),
    );
    const d = deps(one.f, memoryStorage({ [VERIFIER_KEY]: "v".repeat(86) }));
    expect(await completeCallback(d, { kind: "code", code: "codigo" })).toEqual({ screen: "panel", brand: A, brands: [A] });
    expect(JSON.parse(String(one.calls[0].init?.body))).toEqual({ code: "codigo", verifier: "v".repeat(86) });
    expect(new Headers(one.calls[1].init?.headers).get("Authorization")).toBe("Bearer a.b.c");
    expect(loadSession(d.storage, NOW).status).toBe("active");
    expect(d.storage.getItem(VERIFIER_KEY)).toBeNull();

    const two = fakeFetch((url) => (url.endsWith("/auth/session") ? jsonRes(200, { accessToken: "a.b.c", refreshToken: "r1" }) : jsonRes(200, { brands: [A, B] })));
    expect(await completeCallback(deps(two.f, memoryStorage({ [VERIFIER_KEY]: "v".repeat(86) })), { kind: "code", code: "c" })).toEqual({ screen: "marcas", brands: [A, B] });

    const none = fakeFetch((url) => (url.endsWith("/auth/session") ? jsonRes(200, { accessToken: "a.b.c", refreshToken: "r1" }) : jsonRes(200, { brands: [] })));
    expect(await completeCallback(deps(none.f, memoryStorage({ [VERIFIER_KEY]: "v".repeat(86) })), { kind: "code", code: "c" })).toEqual({ screen: "ingreso", state: "sin-marcas" });
  });

  it("enlace vencido, otro navegador (sin verificador) o error en la URL terminan en \"vencido\"", async () => {
    const expired = fakeFetch(() => jsonRes(401, { error: "enlace-vencido" }));
    expect(await completeCallback(deps(expired.f, memoryStorage({ [VERIFIER_KEY]: "v".repeat(86) })), { kind: "code", code: "c" })).toEqual({ screen: "ingreso", state: "vencido" });
    const noCall = fakeFetch(() => jsonRes(200, {}));
    expect(await completeCallback(deps(noCall.f), { kind: "code", code: "c" })).toEqual({ screen: "ingreso", state: "vencido" });
    expect(noCall.calls).toHaveLength(0);
    expect(parseCallback(`${API}/#error=access_denied&error_code=otp_expired`)).toEqual({ kind: "error", code: "otp_expired" });
    expect(parseCallback(`${API}/?code=abc#/prioridad`)).toEqual({ kind: "code", code: "abc" });
    expect(parseCallback(`${API}/#/prioridad`)).toBeNull();
    expect(cleanCallbackUrl(`${API}/?code=abc#/prioridad`)).toBe(`${API}/#/prioridad`);
  });

  it("retomar: un 401 renueva la sesión una vez; si no se puede, vuelve al ingreso con la sesión borrada", async () => {
    let meCalls = 0;
    const ok = fakeFetch((url) => {
      if (url.endsWith("/auth/refresh")) return jsonRes(200, { accessToken: "x.y.z", refreshToken: "r2", expiresAt: NOW / 1000 + 3600 });
      meCalls++;
      return meCalls === 1 ? jsonRes(401, {}) : jsonRes(200, { brands: [A] });
    });
    const d = deps(ok.f, memoryStorage({ [SESSION_KEY]: session(NOW - 1000) }));
    expect((await resume(d)).screen).toBe("panel");
    const s = loadSession(d.storage, NOW);
    expect(s.status === "active" && s.session.accessToken).toBe("x.y.z");

    const dead = fakeFetch((url) => (url.endsWith("/auth/refresh") ? jsonRes(401, { error: "enlace-vencido" }) : jsonRes(401, {})));
    const d2 = deps(dead.f, memoryStorage({ [SESSION_KEY]: session(NOW - 1000) }));
    expect(await resume(d2)).toEqual({ screen: "ingreso", state: "sesion-vencida" });
    expect(d2.storage.dump()).toEqual({});

    const offline = deps((async () => { throw new TypeError("offline"); }) as unknown as typeof fetch, memoryStorage({ [SESSION_KEY]: session(NOW - 1000) }));
    expect(await resume(offline)).toEqual({ screen: "ingreso", state: "sin-conexion" });
    expect(loadSession(offline.storage, NOW).status).toBe("active"); // sin red no se pierde la sesión
  });

  it("cerrar sesión la borra de este navegador aunque el Worker no responda, y avisa al Worker", async () => {
    const { f, calls } = fakeFetch(() => { throw new TypeError("offline"); });
    const d = deps(f, memoryStorage({ [SESSION_KEY]: session(NOW - 1000), [BRAND_KEY]: A.id }));
    await logout(d);
    expect(d.storage.dump()).toEqual({});
    expect(calls[0].url).toBe(`${API}/auth/logout`);
    expect(new Headers(calls[0].init?.headers).get("Authorization")).toBe("Bearer a.b.c");
  });

  it("cada uso corre de nuevo el plazo de 7 días", () => {
    const s = memoryStorage({ [SESSION_KEY]: session(NOW - INACTIVITY_MS + 1000) });
    touchSession(s, NOW);
    expect(loadSession(s, NOW + INACTIVITY_MS - 1).status).toBe("active");
    expect(loadSession(s, NOW + INACTIVITY_MS + 1).status).toBe("expired");
  });

  it("vista inicial: token de 010 primero; sin API, el fixture", () => {
    expect(initialView({ storage: memoryStorage() })).toEqual({ kind: "fixture" });
    expect(initialView({ apiUrl: API, storage: memoryStorage({ "risvian.accessToken": "token-sintetico-0001" }) })).toEqual({ kind: "token" });
    expect(initialView({ apiUrl: API, storage: memoryStorage(), persistent: memoryStorage() })).toEqual({ kind: "ingreso", state: "inicial" });
  });
});
