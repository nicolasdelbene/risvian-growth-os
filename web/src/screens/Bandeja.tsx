import { ExampleNote, isExample } from "../components/ExampleNote.tsx";
import { useState } from "react";
import { ActionChip, EvidenceList } from "../components/Evidence.tsx";
import { Icon } from "../components/Icons.tsx";
import { MODULE_NAMES, PageHeader } from "../components/Layout.tsx";
import { EmptyState, ErrorState, LoadingState } from "../components/StateViews.tsx";
import type { ActionItem, DashboardData } from "../data/contract.ts";
import { EMPTY_TEXT, EMPTY_TITLE } from "../data/recommendations.ts";
import { formatDay } from "../lib/format.ts";
import type { Decision, Decisions } from "../lib/queue.ts";
import type { Load } from "../lib/useDashboard.ts";
import { agentName } from "./Prioridad.tsx";

type Filter = "pendientes" | "decididas" | "todas";

const FILTERS: { id: Filter; label: string }[] = [
  { id: "pendientes", label: "Pendientes" },
  { id: "decididas", label: "Decididas" },
  { id: "todas", label: "Todas" },
];

function matches(a: ActionItem, f: Filter): boolean {
  if (f === "todas") return true;
  return f === "pendientes" ? a.status === "propuesto" : a.status !== "propuesto";
}

export function BandejaView({
  state,
  onRetry,
  decisions = {},
  onDecide,
  onUndo,
  live = false,
}: {
  state: Load<DashboardData>;
  onRetry?: () => void;
  decisions?: Decisions;
  onDecide?: (id: string, d: Decision) => void;
  onUndo?: (id: string) => void;
  /** Spec 021, modo API: las decisiones se guardan en la base y no se deshacen desde acá. */
  live?: boolean;
}) {
  return (
    <>
      <PageHeader
        eyebrow="Lo que proponen los agentes"
        title="Bandeja de aprobaciones"
        lead="Revisá cada propuesta con su evidencia y decidí. Los agentes no hacen nada que no hayas aprobado."
      />
      <div className="safety reveal" role="note">
        <span className="safety-icon" aria-hidden="true"><Icon name="escudo" size={20} /></span>
        <p>
          <strong>Aprobar no ejecuta nada todavía.</strong> En esta versión, aprobar o rechazar solo cambia el
          estado acá: Risvian no publica, no pausa campañas y no gasta plata por su cuenta.
        </p>
      </div>
      {state.status === "loading" && <LoadingState />}
      {state.status === "error" && <ErrorState message={state.message} onRetry={onRetry} />}
      {state.status === "ready" && (
        <BandejaReady data={state.data} decisions={decisions} onDecide={onDecide} onUndo={onUndo} live={live} />
      )}
    </>
  );
}

function BandejaReady({
  data,
  decisions,
  onDecide,
  onUndo,
  live,
}: {
  data: DashboardData;
  decisions: Decisions;
  onDecide?: (id: string, d: Decision) => void;
  onUndo?: (id: string) => void;
  live: boolean;
}) {
  const [filter, setFilter] = useState<Filter>("pendientes");
  const shown = data.actions.filter((a) => matches(a, filter));
  return (
    <section className="reveal" style={{ animationDelay: "80ms" }}>
      <ExampleNote what="Las propuestas de los agentes" show={isExample(data.actions)} />
      <div className="filters" role="group" aria-label="Filtrar propuestas">
        {FILTERS.map((f) => (
          <button key={f.id} type="button" className="filter" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
            {f.label}
            <span className="filter-count">{data.actions.filter((a) => matches(a, f.id)).length}</span>
          </button>
        ))}
      </div>
      {live && data.actions.length === 0 ? (
        <EmptyState title={EMPTY_TITLE}>{EMPTY_TEXT}</EmptyState>
      ) : shown.length === 0 ? (
        <EmptyState title={filter === "pendientes" ? "No hay nada para aprobar" : "Nada con este filtro"}>
          {filter === "pendientes"
            ? "Decidiste todo lo que propusieron los agentes. Cuando aparezca algo nuevo, lo vas a ver acá."
            : "Probá con otro filtro."}
        </EmptyState>
      ) : (
        <ul className="inbox" aria-live="polite">
          {shown.map((a) => (
            <li key={a.id} className="card action-card" data-status={a.status}>
              <div className="action-head">
                <span className="chip chip-neutral">{MODULE_NAMES[a.moduleId]}</span>
                <span className="action-meta">
                  Propuso {agentName(data, a.agentId)} · {formatDay(a.proposedAt)}
                </span>
                <ActionChip status={a.status} />
              </div>
              <h2 className="action-title">{a.title}</h2>
              <p className="action-effect">
                <span className="label">Si la aprobás</span>
                {a.effect}
              </p>
              <EvidenceList items={a.evidence} />
              <div className="action-foot">
                {a.status === "propuesto" ? (
                  <>
                    <button
                      type="button"
                      className="btn btn-dark btn-sm"
                      onClick={() => onDecide?.(a.id, "aprobado")}
                      aria-label={`Aprobar: ${a.title}`}
                    >
                      <Icon name="check" size={16} /> Aprobar
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => onDecide?.(a.id, "rechazado")}
                      aria-label={`Rechazar: ${a.title}`}
                    >
                      <Icon name="x" size={16} /> Rechazar
                    </button>
                  </>
                ) : live ? (
                  <span className="action-done">
                    {a.status === "aprobado" ? "Aprobada" : "Rechazada"}. No se ejecutó nada afuera.
                  </span>
                ) : decisions[a.id] ? (
                  <>
                    <span className="action-done">
                      {a.status === "aprobado" ? "Aprobada" : "Rechazada"} recién. No se ejecutó nada afuera.
                    </span>
                    <button type="button" className="btn btn-link" onClick={() => onUndo?.(a.id)}>
                      Deshacer
                    </button>
                  </>
                ) : (
                  <span className="action-done">
                    {a.status === "midiendo" ? "El Evaluador está midiendo el resultado." : "Decidida antes de esta semana."}
                  </span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
