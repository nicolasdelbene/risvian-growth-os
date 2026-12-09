import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import type { DailyPoint } from "../data/contract.ts";
import { formatCompact, formatCurrency, formatDay } from "../lib/format.ts";

function niceMax(v: number): number {
  // Un período sin ventas ni gasto: escala mínima en vez de log10(0) = −∞ (el gráfico salía con NaN).
  if (!(v > 0)) return 1;
  const pow = 10 ** Math.floor(Math.log10(v));
  const n = v / pow;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return step * pow;
}

function useWidth(): [React.RefObject<HTMLDivElement>, number] {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(720);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setW(Math.max(280, Math.round(el.getBoundingClientRect().width)));
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

export function SalesChart({ daily, currency }: { daily: DailyPoint[]; currency: string }) {
  const [wrapRef, width] = useWidth();
  const [active, setActive] = useState<number | null>(null);
  const compact = width < 520;
  const height = compact ? 220 : 288;
  const pad = { l: compact ? 44 : 56, r: 12, t: 12, b: 30 };
  const iw = width - pad.l - pad.r;
  const ih = height - pad.t - pad.b;

  const max = niceMax(Math.max(...daily.map((d) => Math.max(d.sales, d.spend))));
  const x = (i: number) => pad.l + (daily.length === 1 ? iw / 2 : (i / (daily.length - 1)) * iw);
  const y = (v: number) => pad.t + ih - (v / max) * ih;
  const line = (key: "sales" | "spend") =>
    daily.map((d, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)} ${y(d[key]).toFixed(1)}`).join(" ");
  const area = `${line("sales")} L${x(daily.length - 1).toFixed(1)} ${y(0)} L${x(0).toFixed(1)} ${y(0)} Z`;

  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * max);
  const step = compact ? 10 : 5;
  const xLabels = daily.map((d, i) => ({ d, i })).filter(({ i }) => i % step === 0 || (i === daily.length - 1 && i % step >= 3));

  function onMove(e: MouseEvent<SVGSVGElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    const rel = (e.clientX - r.left - pad.l) / iw;
    setActive(Math.min(daily.length - 1, Math.max(0, Math.round(rel * (daily.length - 1)))));
  }
  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === "ArrowRight") { e.preventDefault(); setActive((a) => Math.min(daily.length - 1, (a ?? -1) + 1)); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); setActive((a) => Math.max(0, (a ?? daily.length) - 1)); }
    else if (e.key === "Escape") setActive(null);
  }

  const point = active === null ? null : daily[active];
  const totalSales = daily.reduce((s, d) => s + d.sales, 0);
  const totalSpend = daily.reduce((s, d) => s + d.spend, 0);
  const summary = `Ventas cobradas ${formatCurrency(totalSales, currency)} y gasto en anuncios ${formatCurrency(totalSpend, currency)} entre el ${formatDay(daily[0].date)} y el ${formatDay(daily[daily.length - 1].date)}. Usá las flechas para recorrer día por día.`;

  return (
    <div className="chart" ref={wrapRef}>
      <ul className="legend" aria-hidden="true">
        <li><span className="legend-swatch legend-sales" /> Ventas cobradas</li>
        <li><span className="legend-swatch legend-spend" /> Gasto en anuncios</li>
      </ul>
      <div
        className="chart-frame"
        tabIndex={0}
        role="group"
        aria-label={summary}
        onKeyDown={onKey}
        onBlur={() => setActive(null)}
        onMouseLeave={() => setActive(null)}
      >
        <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} onMouseMove={onMove} aria-hidden="true">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.l} x2={width - pad.r} y1={y(t)} y2={y(t)} className="chart-grid" />
              <text x={pad.l - 10} y={y(t) + 4} textAnchor="end" className="chart-tick">{formatCompact(t)}</text>
            </g>
          ))}
          {xLabels.map(({ d, i }) =>
            <text key={d.date} x={x(i)} y={height - 8} textAnchor={i === 0 ? "start" : i === daily.length - 1 ? "end" : "middle"} className="chart-tick">
              {formatDay(d.date)}
            </text>,
          )}
          <path d={area} className="chart-area" />
          <path d={line("sales")} className="chart-line-sales" />
          <path d={line("spend")} className="chart-line-spend" />
          {point && active !== null && (
            <g>
              <line x1={x(active)} x2={x(active)} y1={pad.t} y2={pad.t + ih} className="chart-cursor" />
              <circle cx={x(active)} cy={y(point.sales)} r={5} className="chart-dot-sales" />
              <circle cx={x(active)} cy={y(point.spend)} r={5} className="chart-dot-spend" />
            </g>
          )}
        </svg>
        {point && active !== null && (
          <div
            className="chart-tooltip"
            role="status"
            style={{ left: `${Math.min(Math.max(x(active), 90), width - 90)}px` }}
          >
            <span className="label">{formatDay(point.date)}</span>
            <span><i className="legend-swatch legend-sales" /> {formatCurrency(point.sales, currency)}</span>
            <span><i className="legend-swatch legend-spend" /> {formatCurrency(point.spend, currency)}</span>
          </div>
        )}
      </div>
    </div>
  );
}
