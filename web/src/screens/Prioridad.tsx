import { ExampleNote, isExample } from "../components/ExampleNote.tsx";
import { ActionChip, EvidenceList } from "../components/Evidence.tsx";
import { Icon } from "../components/Icons.tsx";
import { KpiCard } from "../components/KpiCard.tsx";
import { PageHeader } from "../components/Layout.tsx";
import { EmptyState, ErrorState, LoadingState } from "../components/StateViews.tsx";
import type { DashboardData } from "../data/contract.ts";
import {
  agentLabel,
  ALL_DECIDED_TITLE,
  EMPTY_TEXT,
  EMPTY_TITLE,
  mainRecommendation,
  type AgentRec,
  type RecDecision,
} from "../data/recommendations.ts";
import { formatWindow } from "../lib/format.ts";
import type { Load } from "../lib/useDashboard.ts";

export function agentName(data: DashboardData, id: string): string {
  return data.agents.find((a) => a.id === id)?.name ?? id;
}

/** Spec 020: en modo API, las recomendaciones reales y cómo decidir sobre ellas. Sin esto, el fixture. */
export interface RecsPanel {
  state: Load<AgentRec[]>;
  /** El id que se está guardando: sus botones quedan deshabilitados. */
  busy: string | null;
  error: string | null;
  onDecide: (id: string, decision: RecDecision) => void;
  onRetry?: () => void;
}

export function PrioridadView({ state, onRetry, recs }: { state: Load<DashboardData>; onRetry?: () => void; recs?: RecsPanel }) {
  const main = recs?.state.status === "ready" ? mainRecommendation(recs.state.data) : null;
  const aside = recs
    ? main && <span className="week-tag">{formatWindow(main.window.from, main.window.to)}</span>
    : state.status === "ready" && state.data.priority && <span className="week-tag">{state.data.priority.weekLabel}</span>;
  return (
    <>
      <PageHeader
        eyebrow="Lo que más importa ahora"
        title="Prioridad de la semana"
        lead="Una sola acción para hacer primero, con el dato que la respalda, y lo que los agentes tienen en cola."
        aside={aside || undefined}
      />
      {state.status === "loading" && <LoadingState />}
      {state.status === "error" && <ErrorState message={state.message} onRetry={onRetry} />}
      {state.status === "ready" && (recs ? <PrioridadReal data={state.data} recs={recs} /> : <PrioridadReady data={state.data} />)}
    </>
  );
}

function DecideButtons({ rec, recs, tone }: { rec: AgentRec; recs: RecsPanel; tone: "dark" | "light" }) {
  const busy = recs.busy === rec.id;
  return (
    <span className="rec-actions">
      <button
        type="button"
        className={`btn btn-sm ${tone === "dark" ? "btn-signal-solid" : "btn-dark"}`}
        disabled={busy}
        onClick={() => recs.onDecide(rec.id, "approved")}
        aria-label={`Aprobar: ${rec.title}`}
      >
        <Icon name="check" size={16} /> Aprobar
      </button>
      <button
        type="button"
        className={`btn btn-sm ${tone === "dark" ? "btn-on-dark" : "btn-ghost"}`}
        disabled={busy}
        onClick={() => recs.onDecide(rec.id, "rejected")}
        aria-label={`Rechazar: ${rec.title}`}
      >
        <Icon name="x" size={16} /> Rechazar
      </button>
    </span>
  );
}

/** Modo API: la principal y la cola salen de las recomendaciones reales; sin rótulo "Ejemplo". */
function PrioridadReal({ data, recs }: { data: DashboardData; recs: RecsPanel }) {
  const s = recs.state;
  return (
    <>
      {s.status === "loading" && <LoadingState label="Cargando las recomendaciones" />}
      {s.status === "error" && <ErrorState message={s.message} onRetry={recs.onRetry} />}
      {s.status === "ready" && s.data.length === 0 && <EmptyState title={EMPTY_TITLE}>{EMPTY_TEXT}</EmptyState>}
      {s.status === "ready" && s.data.length > 0 && <RealQueue items={s.data} recs={recs} />}
      <PeriodKpis data={data} />
    </>
  );
}

function RealQueue({ items, recs }: { items: AgentRec[]; recs: RecsPanel }) {
  const main = mainRecommendation(items);
  const rest = items.filter((r) => r !== main);
  return (
    <section className="priority-grid reveal" style={{ animationDelay: "80ms" }} data-real="true">
      <article className="do-first" aria-labelledby="do-first-title">
        {main ? (
          <>
            <div className="do-first-head">
              <span className="chip chip-signal">Hacer primero</span>
              <ActionChip status={main.status} />
            </div>
            <h2 id="do-first-title" className="do-first-title">{main.title}</h2>
            <p className="do-first-why">{main.body}</p>
            <p className="label label-on-dark">La evidencia · {agentLabel(main.agentId)}</p>
            <EvidenceList items={main.evidence} tone="dark" />
            <div className="do-first-foot">
              <DecideButtons rec={main} recs={recs} tone="dark" />
              <span className="do-first-note">Aprobar no ejecuta nada en Meta ni en Tiendanube: solo queda registrada tu decisión.</span>
            </div>
          </>
        ) : (
          <>
            <h2 id="do-first-title" className="do-first-title">{ALL_DECIDED_TITLE}</h2>
            <p className="do-first-why">Ya decidiste todas las recomendaciones vigentes. Las nuevas aparecen acá cuando los agentes las propongan.</p>
          </>
        )}
        {recs.error && (
          <p className="do-first-note" role="alert">
            {recs.error}
          </p>
        )}
      </article>

      <article className="card queue" aria-labelledby="queue-title">
        <div className="queue-head">
          <h2 id="queue-title" className="card-title">Cola de los agentes</h2>
          <span className="label">{rest.length} {rest.length === 1 ? "recomendación" : "recomendaciones"}</span>
        </div>
        {rest.length === 0 ? (
          <p className="queue-meta">No hay otras recomendaciones en cola.</p>
        ) : (
          <ul className="queue-list">
            {rest.map((r) => (
              <li key={r.id} className="queue-item" data-status={r.status}>
                <span className="queue-text">
                  <span className="queue-title">{r.title}</span>
                  <span className="queue-meta">{agentLabel(r.agentId)}</span>
                  {r.status === "propuesto" && <DecideButtons rec={r} recs={recs} tone="light" />}
                </span>
                <ActionChip status={r.status} />
              </li>
            ))}
          </ul>
        )}
      </article>
    </section>
  );
}

function PeriodKpis({ data }: { data: DashboardData }) {
  return (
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
  );
}

function PrioridadReady({ data }: { data: DashboardData }) {
  const p = data.priority;
  // Sin prioridad (modo API sin recomendaciones cargadas): nada de ejemplo, solo el estado vacío.
  if (!p) {
    return (
      <>
        <EmptyState title={EMPTY_TITLE}>{EMPTY_TEXT}</EmptyState>
        <PeriodKpis data={data} />
      </>
    );
  }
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

      <PeriodKpis data={data} />
    </>
  );
}
