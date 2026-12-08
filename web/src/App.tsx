import { useCallback, useEffect, useMemo, useState } from "react";
import { routeTitle, Sidebar, Topbar } from "./components/Layout.tsx";
import { PeriodFilter, periodLabel, type PeriodState } from "./components/PeriodFilter.tsx";
import type { DashboardData } from "./data/contract.ts";
import { PERIODS } from "./data/periods.ts";
import { fixtureProvider } from "./data/provider.ts";
import { activeAlerts } from "./lib/alerts.ts";
import { applyDecisions, decide, pending, undo, type Decision, type Decisions } from "./lib/queue.ts";
import { parseRoute, type Route } from "./lib/routes.ts";
import { useDashboard, type Load } from "./lib/useDashboard.ts";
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

export function App() {
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.hash));
  const [period, setPeriod] = useState<PeriodState>({ id: "semana", range: PERIODS.semana.range });
  const [decisions, setDecisions] = useState<Decisions>({});
  const [menuOpen, setMenuOpen] = useState(false);
  const { state: loaded, retry } = useDashboard(fixtureProvider, BRAND_ID, period.range);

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
  const pendingCount = ready ? pending(ready.actions).length : null;

  return (
    <div className="shell">
      <a className="skip-link" href="#contenido">Saltar al contenido</a>
      <Sidebar
        route={route}
        brandName={ready ? ready.brand.name : null}
        modules={ready ? ready.modules : null}
        pendingCount={pendingCount}
        activeAlerts={ready ? activeAlerts(ready).length : null}
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
      />
      {menuOpen && <div className="scrim" onClick={() => setMenuOpen(false)} aria-hidden="true" />}
      <div className="main-col">
        <Topbar
          brandName={ready ? ready.brand.name : null}
          section={routeTitle(route)}
          periodLabel={periodLabel(period)}
          pendingCount={pendingCount}
          onMenu={() => setMenuOpen(true)}
        />
        <main id="contenido" className="main" tabIndex={-1}>
          <div className="container">
            <PeriodFilter value={period} onChange={setPeriod} />
            <Screen route={route} state={state} onRetry={retry} decisions={decisions} onDecide={onDecide} onUndo={onUndo} />
          </div>
        </main>
      </div>
    </div>
  );
}
