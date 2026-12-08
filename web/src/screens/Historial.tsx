import { PageHeader } from "../components/Layout.tsx";
import { EmptyState, ErrorState, LoadingState } from "../components/StateViews.tsx";
import type { DashboardData } from "../data/contract.ts";
import { isEmpty } from "../lib/alerts.ts";
import { formatDateTime } from "../lib/format.ts";
import type { Load } from "../lib/useDashboard.ts";

const CHANNEL: Record<"whatsapp" | "email" | "telegram", string> = { whatsapp: "WhatsApp", email: "Email", telegram: "Telegram" };

export function HistorialView({ state, onRetry }: { state: Load<DashboardData>; onRetry?: () => void }) {
  return (
    <>
      <PageHeader
        eyebrow="Avisos enviados"
        title="Historial"
        lead="Cada aviso que te mandamos, con qué decía y cuándo salió."
      />
      {state.status === "loading" && <LoadingState />}
      {state.status === "error" && <ErrorState message={state.message} onRetry={onRetry} />}
      {state.status === "ready" &&
        (isEmpty(state.data, "notices") ? (
          <EmptyState title="Todavía no te mandamos avisos">
            Cuando una campaña gaste sin ventas, el aviso queda registrado acá.
          </EmptyState>
        ) : (
          <ol className="timeline card reveal" style={{ animationDelay: "80ms" }}>
            {state.data.notices.map((n) => (
              <li key={n.id} className="timeline-item">
                <span className="timeline-dot" aria-hidden="true" />
                <div className="timeline-meta">
                  <time className="label" dateTime={n.sentAt}>{formatDateTime(n.sentAt)}</time>
                  {n.channel && <span className="chip chip-neutral">{CHANNEL[n.channel]}</span>}
                </div>
                <h2 className="timeline-title">{n.title}</h2>
                <p className="timeline-text">{n.summary}</p>
              </li>
            ))}
          </ol>
        ))}
    </>
  );
}
