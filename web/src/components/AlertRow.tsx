import type { AlertItem } from "../data/contract.ts";
import { formatCurrency, formatDay } from "../lib/format.ts";
import { SeverityChip, StatusChip } from "./Chip.tsx";

export function AlertRow({ alert, showStatus = false }: { alert: AlertItem; showStatus?: boolean }) {
  return (
    <li className={`alert-row alert-${alert.severity}`}>
      <div className="alert-main">
        <div className="alert-head">
          <SeverityChip severity={alert.severity} />
          {showStatus && <StatusChip status={alert.status} />}
          <span className="alert-date">{formatDay(alert.date)}</span>
        </div>
        <h3 className="alert-title">{alert.campaign}</h3>
        <p className="alert-action">{alert.action}</p>
      </div>
      <dl className="alert-figures">
        <div>
          <dt className="label">Gasto</dt>
          <dd className="mono-strong">{formatCurrency(alert.spend, alert.currency)}</dd>
        </div>
        <div>
          <dt className="label">Sin compras</dt>
          <dd className="mono-strong">{alert.days} días</dd>
        </div>
      </dl>
    </li>
  );
}
