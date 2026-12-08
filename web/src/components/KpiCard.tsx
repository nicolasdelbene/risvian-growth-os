import type { KpiCard as Kpi } from "../data/contract.ts";
import { formatCurrency, formatPercent, formatRatio } from "../lib/format.ts";

export function KpiCard({ kpi, featured = false }: { kpi: Kpi; featured?: boolean }) {
  const value = kpi.unit === "ratio" ? formatRatio(kpi.value) : formatCurrency(kpi.value, kpi.currency);
  const up = kpi.deltaPct > 0;
  const good = kpi.deltaPct === 0 ? true : (kpi.goodWhen === "up") === up;
  const arrow = kpi.deltaPct === 0 ? "→" : up ? "↑" : "↓";
  return (
    <article className={`card kpi ${featured ? "kpi-featured" : ""}`}>
      <h3 className="label">{kpi.label}</h3>
      <p className="kpi-value">{value}</p>
      <p className="kpi-foot">
        <span className={`delta ${good ? "delta-good" : "delta-bad"}`}>
          <span aria-hidden="true">{arrow}</span> {formatPercent(kpi.deltaPct)}
          <span className="visually-hidden">{good ? ", a favor" : ", en contra"}</span>
        </span>
        <span className="kpi-compare">vs. período anterior</span>
      </p>
    </article>
  );
}
