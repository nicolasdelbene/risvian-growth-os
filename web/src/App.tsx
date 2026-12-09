import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { routeTitle, Sidebar, Topbar } from "./components/Layout.tsx";
import { PeriodFilter, periodLabel, type PeriodState } from "./components/PeriodFilter.tsx";
import type { DashboardData } from "./data/contract.ts";
import { argentinaToday, periodsFor, systemClock, TODAY, type Clock } from "./data/periods.ts";
import { ApiError, chooseProvider, clearToken, createApiProvider, createRecommendationsClient, readToken, saveToken } from "./data/apiProvider.ts";
import type { RecommendationsSource } from "./data/recommendations.ts";
import { useRecommendations } from "./lib/useRecommendations.ts";
import { cleanCallbackUrl, parseCallback } from "./auth/callback.ts";
import { createAuthClient, type MyBrand } from "./auth/client.ts";
import { completeCallback, logout, refreshSession, requestLink, resume, type FlowDeps, type IngresoState, type Landing } from "./auth/flow.ts";
import { clearSession, loadSession, readBrand, saveBrand, touchSession, type KV } from "./auth/session.ts";
import { IngresandoView, IngresoView, MarcasView } from "./screens/Ingreso.tsx";
import type { DataProvider } from "./data/provider.ts";
import { activeAlerts } from "./lib/alerts.ts";
import { applyDecisions, applyRecStatuses, decide, pendingBadge, undo, type Decision, type Decisions } from "./lib/queue.ts";
import { parseRoute, type Route } from "./lib/routes.ts";
import { useDashboard, type Load } from "./lib/useDashboard.ts";
import { AccesoView, type AccessError } from "./screens/Acceso.tsx";
import { AgentesView, AgenteView } from "./screens/Agentes.tsx";
import { AlertasView } from "./screens/Alertas.tsx";
import { BandejaView } from "./screens/Bandeja.tsx";
import { HistorialView } from "./screens/Historial.tsx";
import { InformesView } from "./screens/Informes.tsx";
import { ModuloView } from "./screens/Modulo.tsx";
import { PrioridadView, type RecsPanel } from "./screens/Prioridad.tsx";
import { ResumenView } from "./screens/Resumen.tsx";

const BRAND_ID = "casa-norte";

/** Aplica las decisiones de la bandeja sobre los datos cargados. No calcula números. */
export function withDecisions(state: Load<DashboardData>, decisions: Decisions): Load<DashboardData> {
  return state.status === "ready"
    ? { status: "ready", data: { ...state.data, actions: applyDecisions(state.data.actions, decisions) } }
    : state;
}

/** Spec 021, modo API: una decisión de la bandeja va al API como la de la Prioridad (spec 020). */
export function decideOnApi(panel: RecsPanel | undefined, id: string, d: Decision): void {
  panel?.onDecide(id, d === "aprobado" ? "approved" : "rejected");
}

export function Screen({
  route,
  state,
  onRetry,
  decisions,
  onDecide,
  onUndo,
  recs,
  live = false,
}: {
  route: Route;
  state: Load<DashboardData>;
  onRetry?: () => void;
  decisions?: Decisions;
  onDecide?: (id: string, d: Decision) => void;
  onUndo?: (id: string) => void;
  /** Spec 020, modo API: recomendaciones reales para la Prioridad. Sin esto, la Prioridad del fixture. */
  recs?: RecsPanel;
  /** Spec 021, modo API: la bandeja guarda en la base y no ofrece deshacer. */
  live?: boolean;
}) {
  switch (route.name) {
    case "prioridad":
      return <PrioridadView state={state} onRetry={onRetry} recs={recs} />;
    case "resumen":
      return <ResumenView state={state} onRetry={onRetry} />;
    case "informes":
      return <InformesView state={state} onRetry={onRetry} />;
    case "alertas":
      return <AlertasView state={state} onRetry={onRetry} />;
    case "historial":
      return <HistorialView state={state} onRetry={onRetry} />;
    case "bandeja":
      return <BandejaView state={state} onRetry={onRetry} decisions={decisions} onDecide={onDecide} onUndo={onUndo} live={live} />;
    case "agentes":
      return <AgentesView state={state} onRetry={onRetry} />;
    case "agente":
      return <AgenteView id={route.id} state={state} onRetry={onRetry} />;
    case "modulo":
      return <ModuloView id={route.id} state={state} onRetry={onRetry} />;
  }
}

/** Un 401 del API: el token no sirve y hay que volver a la pantalla de acceso. */
export function isUnauthorized(state: Load<unknown>): boolean {
  return state.status === "error" && state.kind === "no-autorizado";
}

// ---------- barra lateral: fija, y la persona elige si se ve (se recuerda entre visitas) ----------

export const SIDEBAR_KEY = "risvian.sidebar";
type Prefs = Pick<Storage, "getItem" | "setItem">;

export function readSidebarHidden(storage: Prefs | null): boolean {
  try {
    return storage?.getItem(SIDEBAR_KEY) === "oculto";
  } catch {
    return false;
  }
}

export function saveSidebarHidden(storage: Prefs | null, hidden: boolean): void {
  try {
    storage?.setItem(SIDEBAR_KEY, hidden ? "oculto" : "visible");
  } catch {
    // Sin almacenamiento (modo privado estricto): la preferencia dura lo que la pestaña.
  }
}

function browserPrefs(): Prefs | null {
  try {
    return typeof window !== "undefined" && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

export interface AppConfig {
  /** `VITE_API_URL`. Sin ella el panel usa el fixture sintético. */
  apiUrl?: string;
  /** Dónde queda el token de acceso de la marca (spec 010): `sessionStorage` en el navegador. */
  storage: KV;
  /** Dónde queda la sesión del ingreso por email (spec 011): `localStorage`. Sin él, `storage`. */
  persistent?: KV;
  fetch?: typeof fetch;
  /** Reloj en milisegundos. */
  now?: () => number;
  /** La URL con la que abrió el panel: trae la vuelta del enlace del email. */
  href?: string;
  /** Saca de la barra de direcciones los parámetros de la vuelta. */
  replaceUrl?: (url: string) => void;
  /** Dónde se recuerda si la barra lateral está oculta: `localStorage` en el navegador. */
  prefs?: Prefs | null;
  /** Reloj del modo API; por defecto, el del navegador. El fixture ignora el reloj y usa su fecha fija. */
  clock?: Clock;
}

export type View =
  | { kind: "fixture" }
  | { kind: "token" }
  | { kind: "acceso"; error: AccessError | null }
  | { kind: "ingreso"; state: IngresoState; email?: string; busy?: boolean }
  | { kind: "ingresando" }
  | { kind: "marcas"; brands: MyBrand[] }
  | { kind: "panel"; brand: MyBrand; brands: MyBrand[]; gen: number };

/** La primera pantalla, sin esperar a la red: decide con lo guardado y con la URL de la vuelta. */
export function initialView(config: AppConfig): View {
  if (!config.apiUrl) return { kind: "fixture" };
  if (readToken(config.storage)) return { kind: "token" };
  const cb = config.href ? parseCallback(config.href) : null;
  if (cb?.kind === "error") return { kind: "ingreso", state: "vencido" };
  if (cb) return { kind: "ingresando" };
  const s = loadSession(config.persistent ?? config.storage, (config.now ?? Date.now)());
  if (s.status === "expired") return { kind: "ingreso", state: "sesion-vencida" };
  return s.status === "active" ? { kind: "ingresando" } : { kind: "ingreso", state: "inicial" };
}

const fromLanding = (l: Landing): View =>
  l.screen === "panel" ? { kind: "panel", brand: l.brand, brands: l.brands, gen: 0 } : l.screen === "marcas" ? { kind: "marcas", brands: l.brands } : { kind: "ingreso", state: l.state };

/**
 * Con API: ingreso por enlace al email (o, de respaldo, el token de la marca de 010). Sin API: fixture.
 * Un 401 con sesión intenta renovarla una vez; si no puede, vuelve al ingreso con "Tu sesión venció".
 */
export function App({ config }: { config: AppConfig }) {
  const [view, setView] = useState<View>(() => initialView(config));
  const kv = config.persistent ?? config.storage;
  const now = config.now ?? Date.now;
  const flow = useMemo<FlowDeps | null>(
    () => (config.apiUrl ? { client: createAuthClient({ baseUrl: config.apiUrl, fetch: config.fetch }), storage: kv, now } : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [config.apiUrl, config.fetch],
  );
  const viewRef = useRef(view);
  viewRef.current = view;
  const prefs = useMemo(() => (config.prefs === undefined ? browserPrefs() : config.prefs), [config.prefs]);
  // Con API (token o sesión por email) los períodos siguen al día real; el fixture conserva su fecha fija.
  const apiToday = argentinaToday(config.clock ?? systemClock);

  // Vuelta del enlace o sesión guardada: se resuelve una sola vez al abrir. El código del enlace sirve una
  // vez, así que el guardia evita el segundo canje del doble efecto de StrictMode.
  const started = useRef(false);
  useEffect(() => {
    if (!flow || started.current) return;
    started.current = true;
    const cb = config.href ? parseCallback(config.href) : null;
    if (cb && config.href) config.replaceUrl?.(cleanCallbackUrl(config.href));
    if (viewRef.current.kind !== "ingresando") return;
    void (cb ? completeCallback(flow, cb) : resume(flow)).then((l) => setView(fromLanding(l)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flow]);

  const tokenProvider = useMemo(
    () => chooseProvider(config.apiUrl, { getToken: () => readToken(config.storage), fetch: config.fetch }).provider,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [config.apiUrl, config.fetch],
  );
  // Spec 020: recomendaciones reales con el mismo acceso que los datos (token de la marca o sesión + marca).
  const tokenRecs = useMemo<RecommendationsSource | null>(
    () => (config.apiUrl ? createRecommendationsClient({ baseUrl: config.apiUrl, fetch: config.fetch, getToken: () => readToken(config.storage) }) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [config.apiUrl, config.fetch],
  );
  const sessionRecs = useMemo<RecommendationsSource | null>(
    () =>
      config.apiUrl
        ? createRecommendationsClient({
            baseUrl: config.apiUrl,
            fetch: config.fetch,
            getToken: () => {
              const s = loadSession(kv, now());
              return s.status === "active" ? s.session.accessToken : null;
            },
            getBrand: () => readBrand(kv),
          })
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [config.apiUrl, config.fetch],
  );
  const sessionProvider = useMemo<DataProvider | null>(() => {
    if (!config.apiUrl) return null;
    const api = createApiProvider({
      baseUrl: config.apiUrl,
      fetch: config.fetch,
      getToken: () => {
        const s = loadSession(kv, now());
        return s.status === "active" ? s.session.accessToken : null;
      },
      getBrand: () => readBrand(kv),
    });
    return {
      async load(brandId, range) {
        if (loadSession(kv, now()).status !== "active") throw new ApiError("no-autorizado", "Tu sesión venció.");
        const data = await api.load(brandId, range);
        touchSession(kv, now());
        return data;
      },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.apiUrl, config.fetch]);

  const logoutNow = useCallback(() => {
    if (flow) void logout(flow);
    setView({ kind: "ingreso", state: "inicial" });
  }, [flow]);

  switch (view.kind) {
    case "fixture":
      return <Panel key="fixture" provider={tokenProvider} demo today={TODAY} prefs={prefs} onUnauthorized={() => undefined} />;
    case "acceso":
      return (
        <AccesoView
          error={view.error}
          onSubmit={(t) => {
            saveToken(config.storage, t);
            setView({ kind: "token" });
          }}
        />
      );
    case "token":
      return (
        <Panel
          key="token"
          provider={tokenProvider}
          recsSource={tokenRecs}
          demo={false}
          today={apiToday}
          prefs={prefs}
          onUnauthorized={() => {
            clearToken(config.storage);
            setView({ kind: "acceso", error: "rechazado" });
          }}
        />
      );
    case "ingresando":
      return <IngresandoView />;
    case "ingreso":
      return (
        <IngresoView
          key={view.state}
          state={view.state}
          email={view.email}
          busy={view.busy}
          onSubmit={(email) => {
            if (!flow) return;
            setView({ kind: "ingreso", state: view.state, email, busy: true });
            void requestLink(flow, email).then((state) => setView({ kind: "ingreso", state, email }));
          }}
          onReset={() => setView({ kind: "ingreso", state: "inicial" })}
          onUseToken={() => setView({ kind: "acceso", error: null })}
        />
      );
    case "marcas":
      return (
        <MarcasView
          brands={view.brands}
          onLogout={logoutNow}
          onPick={(b) => {
            saveBrand(kv, b.id);
            setView({ kind: "panel", brand: b, brands: view.brands, gen: 0 });
          }}
        />
      );
    case "panel":
      return (
        <Panel
          key={`${view.brand.id}-${view.gen}`}
          provider={sessionProvider as DataProvider}
          recsSource={sessionRecs}
          demo={false}
          today={apiToday}
          prefs={prefs}
          account={{
            onLogout: logoutNow,
            onSwitchBrand: view.brands.length > 1 ? () => setView({ kind: "marcas", brands: view.brands }) : undefined,
          }}
          onForbidden={() => {
            if (!flow) return;
            setView({ kind: "ingresando" });
            void resume(flow).then((l) => setView(fromLanding(l)));
          }}
          onUnauthorized={() => {
            if (!flow) return;
            const current = view;
            void refreshSession(flow).then((ok) => {
              // Una renovación por montaje del panel: si el token nuevo también da 401, la sesión no sirve.
              if (ok && current.gen < 1) setView({ ...current, gen: current.gen + 1 });
              else {
                clearSession(kv);
                setView({ kind: "ingreso", state: "sesion-vencida" });
              }
            });
          }}
        />
      );
  }
}

export interface Account {
  onLogout: () => void;
  onSwitchBrand?: () => void;
}

function Panel({
  provider,
  recsSource = null,
  onUnauthorized,
  onForbidden,
  account,
  demo,
  today,
  prefs,
}: {
  provider: DataProvider;
  /** Spec 020: solo en modo API. */
  recsSource?: RecommendationsSource | null;
  onUnauthorized: () => void;
  onForbidden?: () => void;
  account?: Account;
  demo: boolean;
  today: string;
  prefs: Prefs | null;
}) {
  const [sidebarHidden, setSidebarHidden] = useState(() => readSidebarHidden(prefs));
  const setHidden = useCallback(
    (hidden: boolean) => {
      setSidebarHidden(hidden);
      saveSidebarHidden(prefs, hidden);
    },
    [prefs],
  );
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.hash));
  const [period, setPeriod] = useState<PeriodState>({ id: "semana", range: periodsFor(today).semana.range });
  const [decisions, setDecisions] = useState<Decisions>({});
  const [menuOpen, setMenuOpen] = useState(false);
  const { state: loaded, retry } = useDashboard(provider, BRAND_ID, period.range);
  const recs = useRecommendations(demo ? null : recsSource);

  const handlers = useRef({ onUnauthorized, onForbidden });
  handlers.current = { onUnauthorized, onForbidden };
  useEffect(() => {
    if (isUnauthorized(loaded)) handlers.current.onUnauthorized();
    else if (loaded.status === "error" && loaded.kind === "sin-acceso") handlers.current.onForbidden?.();
  }, [loaded]);

  useEffect(() => {
    const onHash = () => {
      setRoute(parseRoute(window.location.hash));
      setMenuOpen(false);
      document.getElementById("contenido")?.focus({ preventScroll: true });
      window.scrollTo({ top: 0 });
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  // Fixture: decisiones en memoria. Modo API (spec 021): la bandeja son recomendaciones reales; su estado es
  // el que devolvió el API y decidir llama al API.
  const state = useMemo(
    () =>
      demo
        ? withDecisions(loaded, decisions)
        : loaded.status === "ready"
          ? { status: "ready" as const, data: { ...loaded.data, actions: applyRecStatuses(loaded.data.actions, recs.raw) } }
          : loaded,
    [demo, loaded, decisions, recs.raw],
  );
  const ready = state.status === "ready" ? state.data : null;
  const recsPanel = recs.panel;
  const onDecide = useCallback(
    (id: string, d: Decision) => {
      if (!demo) return decideOnApi(recsPanel, id, d);
      if (ready) setDecisions((prev) => decide(prev, ready.actions, id, d));
    },
    [demo, ready, recsPanel],
  );
  const onUndo = useCallback((id: string) => setDecisions((prev) => undo(prev, id)), []);
  // Fixture: acciones propuestas. Modo API: solo recomendaciones reales propuestas (spec 020). La insignia de
  // la barra lateral sigue sin número en modo API y "Aprobar" lleva a la Prioridad, como en la spec 020.
  const pendingCount = ready ? pendingBadge(demo, ready.actions, recs.raw) : null;

  return (
    <div className="shell" data-sidebar={sidebarHidden ? "oculto" : "visible"}>
      <a className="skip-link" href="#contenido">Saltar al contenido</a>
      <Sidebar
        route={route}
        brandName={ready ? ready.brand.name : null}
        modules={ready ? ready.modules : null}
        pendingCount={demo ? pendingCount : null}
        activeAlerts={ready ? activeAlerts(ready).length : null}
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        onHide={() => setHidden(true)}
        demo={demo}
        account={account}
      />
      {menuOpen && <div className="scrim" onClick={() => setMenuOpen(false)} aria-hidden="true" />}
      <div className="main-col">
        <Topbar
          brandName={ready ? ready.brand.name : null}
          section={routeTitle(route)}
          periodLabel={periodLabel(period)}
          pendingCount={pendingCount}
          approveHref={demo ? "#/bandeja" : "#/prioridad"}
          onMenu={() => setMenuOpen(true)}
          sidebarHidden={sidebarHidden}
          onShowSidebar={() => setHidden(false)}
        />
        <main id="contenido" className="main" tabIndex={-1}>
          <div className="container">
            <PeriodFilter value={period} onChange={setPeriod} today={today} demo={demo} />
            <Screen route={route} state={state} onRetry={retry} decisions={decisions} onDecide={onDecide} onUndo={onUndo} recs={recs.panel} live={!demo} />
          </div>
        </main>
      </div>
    </div>
  );
}
