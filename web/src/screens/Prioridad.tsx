import { ExampleNote, isExample } from "../components/ExampleNote.tsx";
import { ActionChip, EvidenceList } from "../components/Evidence.tsx";
import { Icon } from "../components/Icons.tsx";
import { KpiCard } from "../components/KpiCard.tsx";
import { PageHeader } from "../components/Layout.tsx";
import { ErrorState, LoadingState } from "../components/StateViews.tsx";
import type { DashboardData } from "../data/contract.ts";
import { formatWindow } from "../lib/format.ts";
import type { Load } from "../lib/useDashboard.ts";

export function agentName(data: DashboardData, id: string): string {
  return data.agents.find((a) => a.id === id)?.name ?? id;
}

export function PrioridadView({ state, onRetry }: { state: Load<DashboardData>; onRetry?: () => void }) {
  return (
    <>
      <PageHeader
        eyebrow="Lo que más importa ahora"
        title="Prioridad de la semana"
        lead="Una sola acción para hacer primero, con el dato que la respalda, y lo que los agentes tienen en cola."
        aside={state.status === "ready" ? <span className="week-tag">{state.data.priority.weekLabel}</span> : undefined}
      />
      {state.status === "loading" && <LoadingState />}
      {state.status === "error" && <ErrorState message={state.message} onRetry={onRetry} />}
      {state.status === "ready" && <PrioridadReady data={state.data} />}
    </>
  );
}

function PrioridadReady({ data }: { data: DashboardData }) {
  const p = data.priority;
  const first = data.actions.find((a) => a.id === p.actionId);
  return (
    <>
      <ExampleNote what="La prioridad y la cola de los agentes" show={isExample(p, data.actions)} />
      <section className="priority-grid reveal" style={{ animationDelay: "80ms" }}>
        <article className="do-first" aria-labelledby="do-first-title">
          <div className="do-first-head">
            <span className="chip chip-signal">Hacer primero</span>
            {first && <ActionChip status={first.status} />}
          </div>
          <h2 id="do-first-title" className="do-first-title">{p.headline}</h2>
          <p className="do-first-why">{p.why}</p>
          <p className="label label-on-dark">La evidencia</p>
          <EvidenceList items={p.evidence} tone="dark" />
          <div className="do-first-foot">
            <a className="btn btn-signal" href="#/bandeja">
              {first?.status === "propuesto" ? "Revisar y aprobar" : "Ver en la bandeja"}
              <span className="btn-arrow" aria-hidden="true"><Icon name="flecha" size={16} /></span>
            </a>
            <span className="do-first-note">Nada se ejecuta sin tu aprobación.</span>
          </div>
        </article>

        <article className="card queue" aria-labelledby="queue-title">
          <div className="queue-head">
            <h2 id="queue-title" className="card-title">Cola de los agentes</h2>
            <span className="label">{data.actions.length} acciones</span>
          </div>
          <ul className="queue-list">
            {data.actions.map((a) => (
              <li key={a.id} className="queue-item" data-status={a.status}>
                <span className="queue-text">
                  <span className="queue-title">{a.title}</span>
                  <span className="queue-meta">{agentName(data, a.agentId)}</span>
                </span>
                <ActionChip status={a.status} />
              </li>
            ))}
          </ul>
          <a className="btn btn-link queue-link" href="#/bandeja">Abrir la bandeja →</a>
        </article>
      </section>

      <section className="reveal" style={{ animationDelay: "160ms" }} aria-labelledby="metrics-title">
        <div className="section-head">
          <h2 id="metrics-title" className="section-title">Cómo viene el período</h2>
          <span className="label">{formatWindow(data.range.from, data.range.to)}</span>
        </div>
        <div className="kpi-grid">
          {data.kpis.map((k) => (
            <KpiCard key={k.id} kpi={k} showSpark />
          ))}
        </div>
      </section>
    </>
  );
}
