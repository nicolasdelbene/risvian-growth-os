import { useEffect, useState } from "react";
import { Sidebar, type Route } from "./components/Layout.tsx";
import { fixtureProvider } from "./data/provider.ts";
import { activeAlerts } from "./lib/alerts.ts";
import { useDashboard } from "./lib/useDashboard.ts";
import { AlertasView } from "./screens/Alertas.tsx";
import { HistorialView } from "./screens/Historial.tsx";
import { ResumenView } from "./screens/Resumen.tsx";

const BRAND_ID = "casa-norte";
const RANGE = { from: "2026-11-09", to: "2026-12-08" };

function readRoute(): Route {
  const h = window.location.hash.replace("#/", "");
  return h === "alertas" || h === "historial" ? h : "resumen";
}

export function App() {
  const [route, setRoute] = useState<Route>(readRoute);
  const { state, retry } = useDashboard(fixtureProvider, BRAND_ID, RANGE);

  useEffect(() => {
    const onHash = () => {
      setRoute(readRoute());
      document.getElementById("contenido")?.focus({ preventScroll: true });
      window.scrollTo({ top: 0 });
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const ready = state.status === "ready" ? state.data : null;
  return (
    <div className="shell">
      <a className="skip-link" href="#contenido">Saltar al contenido</a>
      <Sidebar
        route={route}
        brandName={ready ? ready.brand.name : null}
        activeAlerts={ready ? activeAlerts(ready).length : null}
      />
      <main id="contenido" className="main" tabIndex={-1}>
        <div className="container">
          {route === "resumen" && <ResumenView state={state} onRetry={retry} />}
          {route === "alertas" && <AlertasView state={state} onRetry={retry} />}
          {route === "historial" && <HistorialView state={state} onRetry={retry} />}
        </div>
      </main>
    </div>
  );
}
