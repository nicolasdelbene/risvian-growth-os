import { useState } from "react";
import { AlertRow } from "../components/AlertRow.tsx";
import { PageHeader } from "../components/Layout.tsx";
import { EmptyState, ErrorState, LoadingState } from "../components/StateViews.tsx";
import type { DashboardData } from "../data/contract.ts";
import { countByStatus, filterAlerts, type AlertFilter } from "../lib/alerts.ts";
import type { Load } from "../lib/useDashboard.ts";

const FILTERS: { id: AlertFilter; label: string }[] = [
  { id: "activa", label: "Activas" },
  { id: "resuelta", label: "Resueltas" },
  { id: "ignorada", label: "Ignoradas" },
  { id: "todas", label: "Todas" },
];

export function AlertasView({
  state,
  onRetry,
  initialFilter = "activa",
}: {
  state: Load<DashboardData>;
  onRetry?: () => void;
  initialFilter?: AlertFilter;
}) {
  return (
    <>
      <PageHeader
        eyebrow="Gasto sin compras"
        title="Alertas"
        lead="Campañas que gastaron plata varios días seguidos sin traer una sola compra."
      />
      {state.status === "loading" && <LoadingState />}
      {state.status === "error" && <ErrorState message={state.message} onRetry={onRetry} />}
      {state.status === "ready" && <AlertasReady data={state.data} initialFilter={initialFilter} />}
    </>
  );
}

function AlertasReady({ data, initialFilter }: { data: DashboardData; initialFilter: AlertFilter }) {
  const [filter, setFilter] = useState<AlertFilter>(initialFilter);
  const counts = countByStatus(data.alerts);
  const shown = filterAlerts(data.alerts, filter);
  return (
    <section className="reveal" style={{ animationDelay: "80ms" }}>
      <div className="filters" role="group" aria-label="Filtrar por estado">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            className="filter"
            aria-pressed={filter === f.id}
            onClick={() => setFilter(f.id)}
          >
            {f.label}
            <span className="filter-count">{counts[f.id]}</span>
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        filter === "activa" ? (
          <EmptyState title="Sin alertas hoy">
            Ninguna campaña gastó de más sin ventas. Te avisamos apenas aparezca una.
          </EmptyState>
        ) : (
          <EmptyState title="Nada con este filtro">Probá con otro estado para ver más alertas.</EmptyState>
        )
      ) : (
        <ul className="card alert-list alert-list-flush" aria-live="polite">
          {shown.map((a) => (
            <AlertRow key={a.id} alert={a} showStatus />
          ))}
        </ul>
      )}
    </section>
  );
}
