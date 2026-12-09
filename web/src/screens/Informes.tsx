import { ExampleNote, isExample } from "../components/ExampleNote.tsx";
import { SOURCE_LABEL } from "../components/Evidence.tsx";
import { PageHeader } from "../components/Layout.tsx";
import { EmptyState, ErrorState, LoadingState } from "../components/StateViews.tsx";
import type { DashboardData, ReportItem } from "../data/contract.ts";
import { formatDateTime, formatValue, formatWindow } from "../lib/format.ts";
import type { Load } from "../lib/useDashboard.ts";
import { agentName } from "./Prioridad.tsx";

export function InformesView({ state, onRetry }: { state: Load<DashboardData>; onRetry?: () => void }) {
  return (
    <>
      <PageHeader
        eyebrow="Cada lunes"
        title="Informes"
        lead="Lo que pasó en la semana, en tres líneas y con el dato de cada una."
      />
      {state.status === "loading" && <LoadingState />}
      {state.status === "error" && <ErrorState message={state.message} onRetry={onRetry} />}
      {state.status === "ready" &&
        (state.data.reports.length === 0 ? (
          <EmptyState title="Todavía no hay informes">El primero sale el lunes después de conectar tu tienda.</EmptyState>
        ) : (
          <div className="reports reveal" style={{ animationDelay: "80ms" }}>
            <ExampleNote what="El informe semanal" show={isExample(state.data.reports)} />
            {state.data.reports.map((r, i) => (
              <Report key={r.id} report={r} data={state.data} latest={i === 0} />
            ))}
          </div>
        ))}
    </>
  );
}

function Report({ report, data, latest }: { report: ReportItem; data: DashboardData; latest: boolean }) {
  return (
    <article className={`card report${latest ? " report-latest" : ""}`}>
      <header className="report-head">
        <div>
          <p className="label">
            {formatWindow(report.period.from, report.period.to)} · {report.agentId ? agentName(data, report.agentId) : "Informe semanal"}
          </p>
          <h2 className="card-title">{report.title}</h2>
        </div>
        {latest && <span className="chip chip-signal">Último</span>}
      </header>
      <p className="report-headline">{report.headline}</p>
      {report.body?.split("\n").map((line) => (
        <p key={line} className="report-text">
          {line}
        </p>
      ))}
      <ul className="report-points">
        {report.highlights.map((h) => (
          <li key={h.text}>
            <span className="report-text">{h.text}</span>
            <span className="report-figure">
              <span className="report-value">{formatValue(h.evidence.value, h.evidence.unit, h.evidence.currency)}</span>
              <span className="report-meta">
                {h.evidence.label} · {SOURCE_LABEL[h.evidence.source]}
              </span>
            </span>
          </li>
        ))}
      </ul>
      <p className="report-foot">Generado {formatDateTime(report.createdAt)}</p>
    </article>
  );
}
