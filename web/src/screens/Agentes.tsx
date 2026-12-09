import { ExampleNote, isExample } from "../components/ExampleNote.tsx";
import { ActionChip, EvidenceList, SOURCE_LABEL } from "../components/Evidence.tsx";
import { Icon } from "../components/Icons.tsx";
import { PageHeader } from "../components/Layout.tsx";
import { ErrorState, LoadingState } from "../components/StateViews.tsx";
import type { AgentId, AgentInfo, DashboardData } from "../data/contract.ts";
import { formatDateTime } from "../lib/format.ts";
import type { Load } from "../lib/useDashboard.ts";

export function AgentStatusChip({ agent }: { agent: AgentInfo }) {
  return agent.status === "activo" ? (
    <span className="chip chip-live">
      <span className="chip-dot" aria-hidden="true" />
      Activo
    </span>
  ) : (
    <span className="chip chip-later">{agent.status === "proximamente" ? "Próximamente" : "Después del curso"}</span>
  );
}

function initials(name: string): string {
  return name
    .split(" ")
    .filter((w) => w.length > 2)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export function AgentesView({ state, onRetry }: { state: Load<DashboardData>; onRetry?: () => void }) {
  return (
    <>
      <PageHeader
        eyebrow="Quién trabaja en tu marca"
        title="Agentes"
        lead="Cada agente lee tus datos, hace su parte y te propone qué hacer. Ninguno actúa sin tu aprobación."
      />
      {state.status === "loading" && <LoadingState />}
      {state.status === "error" && <ErrorState message={state.message} onRetry={onRetry} />}
      {state.status === "ready" && <ExampleNote what="El trabajo de los agentes" show={isExample(state.data.agents)} />}
      {state.status === "ready" && (
        <ul className="agent-grid reveal" style={{ animationDelay: "80ms" }}>
          {state.data.agents.map((a) => (
            <li key={a.id}>
              <a className={`card agent-card${a.status !== "activo" ? " agent-card-later" : ""}`} href={`#/agentes/${a.id}`}>
                <span className="agent-card-head">
                  <span className="agent-avatar" aria-hidden="true">{initials(a.name)}</span>
                  <AgentStatusChip agent={a} />
                </span>
                <span className="agent-name">{a.name}</span>
                <span className="agent-role">{a.role}</span>
                <span className="agent-card-foot">
                  <span className="label">
                    {a.lastRunAt ? `Corrió ${formatDateTime(a.lastRunAt)}` : "Todavía no corre"}
                  </span>
                  <span className="agent-count">
                    {a.status !== "activo"
                      ? "Ver qué va a hacer"
                      : `${a.recommendations.length} ${a.recommendations.length === 1 ? "recomendación" : "recomendaciones"}`}
                    <Icon name="flecha" size={16} />
                  </span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export function AgenteView({ id, state, onRetry }: { id: AgentId; state: Load<DashboardData>; onRetry?: () => void }) {
  const agent = state.status === "ready" ? state.data.agents.find((a) => a.id === id) : undefined;
  return (
    <>
      <a className="back-link" href="#/agentes">← Todos los agentes</a>
      <PageHeader
        eyebrow={agent?.lastRunAt ? `Última corrida · ${formatDateTime(agent.lastRunAt)}` : "Agente"}
        title={agent?.name ?? "Agente"}
        lead={agent?.role}
        aside={agent ? <AgentStatusChip agent={agent} /> : undefined}
      />
      {state.status === "loading" && <LoadingState />}
      {state.status === "error" && <ErrorState message={state.message} onRetry={onRetry} />}
      {state.status === "ready" && agent && <AgenteReady agent={agent} data={state.data} />}
    </>
  );
}

function AgenteReady({ agent, data }: { agent: AgentInfo; data: DashboardData }) {
  if (agent.status !== "activo") {
    return (
      <section className="card later reveal" style={{ animationDelay: "80ms" }}>
        <AgentStatusChip agent={agent} />
        <h2 className="card-title">Este agente todavía no trabaja en tu marca</h2>
        <p className="later-text">
          {agent.name} {agent.status === "proximamente" ? "todavía no está disponible" : "llega después del curso"}. Cuando esté activo vas a ver acá qué hizo, con qué datos y qué te
          recomienda, siempre con su evidencia. Hasta entonces no muestra números.
        </p>
      </section>
    );
  }
  return (
    <>
    <ExampleNote what={`Lo que hizo ${agent.name}`} show={isExample(agent)} />
    <div className="agent-detail reveal" style={{ animationDelay: "80ms" }}>
      <section className="card panel" aria-labelledby="did-title">
        <p className="label">Última corrida</p>
        <h2 id="did-title" className="card-title">Qué hizo</h2>
        {agent.did.length === 0 && <p className="later-text">Todavía no hay una corrida guardada de este agente para tu marca.</p>}
        <ol className="steps">
          {agent.did.map((d, i) => (
            <li key={d}>
              <span className="step-n" aria-hidden="true">{i + 1}</span>
              {d}
            </li>
          ))}
        </ol>
      </section>
      <section className="card panel" aria-labelledby="data-title">
        <p className="label">Fuentes</p>
        <h2 id="data-title" className="card-title">Con qué datos</h2>
        <ul className="sources">
          {agent.sources.map((s) => (
            <li key={s.detail}>
              <span className="chip chip-neutral">{SOURCE_LABEL[s.source]}</span>
              <span>{s.detail}</span>
            </li>
          ))}
        </ul>
      </section>
      <section className="agent-recs" aria-labelledby="recs-title">
        <div className="section-head">
          <h2 id="recs-title" className="section-title">Qué recomienda</h2>
          <span className="label">{agent.recommendations.length} con evidencia</span>
        </div>
        {agent.recommendations.length === 0 && <p className="later-text">Por ahora no tiene recomendaciones vigentes para tu marca.</p>}
        <ul className="rec-list">
          {agent.recommendations.map((r) => {
            const action = r.actionId ? data.actions.find((a) => a.id === r.actionId) : undefined;
            return (
              <li key={r.id} className="card rec">
                <h3 className="rec-title">{r.title}</h3>
                <p className="rec-detail">{r.detail}</p>
                <p className="label">Evidencia</p>
                <EvidenceList items={r.evidence} />
                {action && (
                  <div className="rec-foot">
                    <ActionChip status={action.status} />
                    <a className="btn btn-link" href="#/bandeja">
                      {action.status === "propuesto" ? "Decidir en la bandeja →" : "Ver en la bandeja →"}
                    </a>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
    </>
  );
}
