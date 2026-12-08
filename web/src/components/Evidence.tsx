import type { ActionStatus, DataSource, Evidence } from "../data/contract.ts";
import { formatValue, formatWindow } from "../lib/format.ts";
import { STATUS_LABEL } from "../lib/queue.ts";

export const SOURCE_LABEL: Record<DataSource, string> = { tiendanube: "Tiendanube", meta: "Meta Ads" };

/** La evidencia de una recomendación: cada dato con su fuente y su ventana. */
export function EvidenceList({ items, tone = "light" }: { items: Evidence[]; tone?: "light" | "dark" }) {
  return (
    <dl className={`evidence evidence-${tone}`}>
      {items.map((e) => (
        <div key={`${e.label}-${e.window.from}`} className="evidence-item">
          <dt>{e.label}</dt>
          <dd className="evidence-value">{formatValue(e.value, e.unit, e.currency)}</dd>
          <dd className="evidence-meta">
            {SOURCE_LABEL[e.source]} · {formatWindow(e.window.from, e.window.to)}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function ActionChip({ status }: { status: ActionStatus }) {
  return (
    <span className={`chip chip-action chip-action-${status}`}>
      <span className="chip-dot" aria-hidden="true" />
      {STATUS_LABEL[status]}
    </span>
  );
}
