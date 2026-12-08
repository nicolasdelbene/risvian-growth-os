import type { AlertStatus, Severity } from "../data/contract.ts";

const SEVERITY_LABEL: Record<Severity, string> = { alta: "Alta", media: "Media", baja: "Baja" };
const STATUS_LABEL: Record<AlertStatus, string> = {
  activa: "Activa",
  resuelta: "Resuelta",
  ignorada: "Ignorada",
};

export function SeverityChip({ severity }: { severity: Severity }) {
  return (
    <span className={`chip chip-sev-${severity}`}>
      <span className="chip-dot" aria-hidden="true" />
      {SEVERITY_LABEL[severity]}
    </span>
  );
}

export function StatusChip({ status }: { status: AlertStatus }) {
  return <span className={`chip chip-status-${status}`}>{STATUS_LABEL[status]}</span>;
}
