import { AlertRow } from "../components/AlertRow.tsx";
import { PageHeader } from "../components/Layout.tsx";
import { KpiCard } from "../components/KpiCard.tsx";
import { SalesChart } from "../components/SalesChart.tsx";
import { EmptyState, ErrorState, LoadingState } from "../components/StateViews.tsx";
import type { DashboardData } from "../data/contract.ts";
import { activeAlerts, isEmpty } from "../lib/alerts.ts";
import { formatRange } from "../lib/format.ts";
import type { Load } from "../lib/useDashboard.ts";

export function ResumenView({ state, onRetry }: { state: Load<DashboardData>; onRetry?: () => void }) {
  const range = state.status === "ready" ? formatRange(state.data.range.from, state.data.range.to) : "Últimos 30 días";
  return (
    <>
      <PageHeader
        eyebrow={range}
        title="Resumen"
        lead="Cuánto vendiste, cuánto gastaste en anuncios y dónde se está yendo plata sin ventas."
      />
      {state.status === "loading" && <LoadingState />}
      {state.status === "error" && <ErrorState message={state.message} onRetry={onRetry} />}
      {state.status === "ready" && <ResumenReady data={state.data} />}
    </>
  );
}

function ResumenReady({ data }: { data: DashboardData }) {
  const active = activeAlerts(data);
  return (
    <>
      <section className="kpi-grid reveal" style={{ animationDelay: "80ms" }} aria-label="Indicadores del período">
        {data.kpis.map((k, i) => (
          <KpiCard key={k.id} kpi={k} featured={i === 0} />
        ))}
      </section>

      <section className="card panel reveal" style={{ animationDelay: "160ms" }} aria-labelledby="chart-title">
        <div className="panel-head">
          <div>
            <p className="label">Día por día</p>
            <h2 id="chart-title" className="panel-title">Ventas vs. gasto en anuncios</h2>
          </div>
        </div>
        <SalesChart daily={data.daily} currency={data.currency} />
      </section>

      <section className="card panel reveal" style={{ animationDelay: "240ms" }} aria-labelledby="alerts-title">
        <div className="panel-head">
          <div>
            <p className="label">Para mirar hoy</p>
            <h2 id="alerts-title" className="panel-title">Alertas activas</h2>
          </div>
          {!isEmpty(data, "alerts") && (
            <a className="btn btn-link" href="#/alertas">Ver todas →</a>
          )}
        </div>
        {isEmpty(data, "alerts") ? (
          <EmptyState title="Sin alertas hoy">
            Ninguna campaña gastó de más sin ventas. Te avisamos apenas aparezca una.
          </EmptyState>
        ) : (
          <ul className="alert-list">
            {active.slice(0, 3).map((a) => (
              <AlertRow key={a.id} alert={a} />
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
