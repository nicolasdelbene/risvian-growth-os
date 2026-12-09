import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { routeTitle, Sidebar, Topbar } from "./components/Layout.tsx";
import { PeriodFilter, periodLabel, type PeriodState } from "./components/PeriodFilter.tsx";
import type { DashboardData } from "./data/contract.ts";
import { argentinaToday, periodsFor, systemClock, TODAY, type Clock } from "./data/periods.ts";
import { chooseProvider, clearToken, readToken, saveToken } from "./data/apiProvider.ts";
import type { DataProvider } from "./data/provider.ts";
import { activeAlerts } from "./lib/alerts.ts";
import { applyDecisions, decide, pendingBadge, undo, type Decision, type Decisions } from "./lib/queue.ts";
import { parseRoute, type Route } from "./lib/routes.ts";
import { useDashboard, type Load } from "./lib/useDashboard.ts";
import { AccesoView, type AccessError } from "./screens/Acceso.tsx";
import { AgentesView, AgenteView } from "./screens/Agentes.tsx";
import { AlertasView } from "./screens/Alertas.tsx";
import { BandejaView } from "./screens/Bandeja.tsx";
import { HistorialView } from "./screens/Historial.tsx";
import { InformesView } from "./screens/Informes.tsx";
import { ModuloView } from "./screens/Modulo.tsx";
import { PrioridadView } from "./screens/Prioridad.tsx";
import { ResumenView } from "./screens/Resumen.tsx";

const BRAND_ID = "casa-norte";

/** Aplica las decisiones de la bandeja sobre los datos cargados. No calcula números. */
export function withDecisions(state: Load<DashboardData>, decisions: Decisions): Load<DashboardData> {
  return state.status === "ready"
    ? { status: "ready", data: { ...state.data, actions: applyDecisions(state.data.actions, decisions) } }
    : state;
}

export function Screen({
  route,
  state,
  onRetry,
  decisions,
  onDecide,
  onUndo,
}: {
  route: Route;
  state: Load<DashboardData>;
  onRetry?: () => void;
  decisions?: Decisions;
  onDecide?: (id: string, d: Decision) => void;
  onUndo?: (id: string) => void;
}) {
  switch (route.name) {
    case "prioridad":
      return <PrioridadView state={state} onRetry={onRetry} />;
    case "resumen":
      return <ResumenView state={state} onRetry={onRetry} />;
    case "informes":
      return <InformesView state={state} onRetry={onRetry} />;
    case "alertas":
      return <AlertasView state={state} onRetry={onRetry} />;
    case "historial":
      return <HistorialView state={state} onRetry={onRetry} />;
    case "bandeja":
      return <BandejaView state={state} onRetry={onRetry} decisions={decisions} onDecide={onDecide} onUndo={onUndo} />;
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
  /** Dónde queda el token de acceso: `sessionStorage` en el navegador. */
  storage: Pick<Storage, "getItem" | "setItem" | "removeItem">;
  fetch?: typeof fetch;
  /** Dónde se recuerda si la barra lateral está oculta: `localStorage` en el navegador. */
  prefs?: Prefs | null;
  /** Reloj del modo API; por defecto, el del navegador. El fixture ignora el reloj y usa su fecha fija. */
  clock?: Clock;
}

/** Con API y sin token muestra la pantalla de acceso; un 401 borra el token y vuelve a ella. */
export function App({ config }: { config: AppConfig }) {
  const [token, setToken] = useState<string | null>(() => (config.apiUrl ? readToken(config.storage) : null));
  const [accessError, setAccessError] = useState<AccessError | null>(null);
  const tokenRef = useRef(token);
  tokenRef.current = token;
  const { mode, provider } = useMemo(
    () => chooseProvider(config.apiUrl, { getToken: () => tokenRef.current, fetch: config.fetch }),
    [config.apiUrl, config.fetch],
  );

  if (mode === "api" && !token) {
    return (
      <AccesoView
        error={accessError}
        onSubmit={(t) => {
          saveToken(config.storage, t);
          setAccessError(null);
          setToken(t);
        }}
      />
    );
  }
  return (
    <Panel
      key={token ?? "fixture"}
      provider={provider}
      demo={mode === "fixture"}
      today={mode === "fixture" ? TODAY : argentinaToday(config.clock ?? systemClock)}
      prefs={config.prefs === undefined ? browserPrefs() : config.prefs}
      onUnauthorized={() => {
        clearToken(config.storage);
        setAccessError("rechazado");
        setToken(null);
      }}
    />
  );
}

function Panel({
  provider,
  onUnauthorized,
  demo,
  today,
  prefs,
}: {
  provider: DataProvider;
  onUnauthorized: () => void;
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

  useEffect(() => {
    if (isUnauthorized(loaded)) onUnauthorized();
  }, [loaded, onUnauthorized]);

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

  const state = useMemo(() => withDecisions(loaded, decisions), [loaded, decisions]);
  const ready = state.status === "ready" ? state.data : null;
  const onDecide = useCallback(
    (id: string, d: Decision) => ready && setDecisions((prev) => decide(prev, ready.actions, id, d)),
    [ready],
  );
  const onUndo = useCallback((id: string) => setDecisions((prev) => undo(prev, id)), []);
  const pendingCount = ready ? pendingBadge(demo, ready.actions) : null;

  return (
    <div className="shell" data-sidebar={sidebarHidden ? "oculto" : "visible"}>
      <a className="skip-link" href="#contenido">Saltar al contenido</a>
      <Sidebar
        route={route}
        brandName={ready ? ready.brand.name : null}
        modules={ready ? ready.modules : null}
        pendingCount={pendingCount}
        activeAlerts={ready ? activeAlerts(ready).length : null}
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        onHide={() => setHidden(true)}
        demo={demo}
      />
      {menuOpen && <div className="scrim" onClick={() => setMenuOpen(false)} aria-hidden="true" />}
      <div className="main-col">
        <Topbar
          brandName={ready ? ready.brand.name : null}
          section={routeTitle(route)}
          periodLabel={periodLabel(period)}
          pendingCount={pendingCount}
          onMenu={() => setMenuOpen(true)}
          sidebarHidden={sidebarHidden}
          onShowSidebar={() => setHidden(false)}
        />
        <main id="contenido" className="main" tabIndex={-1}>
          <div className="container">
            <PeriodFilter value={period} onChange={setPeriod} today={today} demo={demo} />
            <Screen route={route} state={state} onRetry={retry} decisions={decisions} onDecide={onDecide} onUndo={onUndo} />
          </div>
        </main>
      </div>
    </div>
  );
}
