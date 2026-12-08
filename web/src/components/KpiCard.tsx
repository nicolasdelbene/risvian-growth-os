import type { KpiCard as Kpi } from "../data/contract.ts";
import { formatPercent, formatValue } from "../lib/format.ts";
import { Sparkline } from "./Sparkline.tsx";

export function KpiCard({ kpi, featured = false, showSpark = false }: { kpi: Kpi; featured?: boolean; showSpark?: boolean }) {
  const value = kpi.value === null ? "—" : formatValue(kpi.value, kpi.unit, kpi.currency);
  const delta = kpi.deltaPct;
  const up = delta !== null && delta > 0;
  const good = delta === null || delta === 0 ? true : (kpi.goodWhen === "up") === up;
  const arrow = delta === 0 ? "→" : up ? "↑" : "↓";
  return (
    <article className={`card kpi ${featured ? "kpi-featured" : ""}`}>
      <h3 className="label">{kpi.label}</h3>
      <p className="kpi-value">{value}</p>
      {showSpark && kpi.spark && <Sparkline values={kpi.spark} inverse={featured} />}
      <p className="kpi-foot">
        {delta === null ? (
          <span className="kpi-compare">Sin período anterior para comparar</span>
        ) : (
          <>
            <span className={`delta ${good ? "delta-good" : "delta-bad"}`}>
              <span aria-hidden="true">{arrow}</span> {formatPercent(delta)}
              <span className="visually-hidden">{good ? ", a favor" : ", en contra"}</span>
            </span>
            <span className="kpi-compare">vs. período anterior</span>
          </>
        )}
      </p>
    </article>
  );
}
