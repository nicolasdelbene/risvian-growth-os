// Solo formatea: los números llegan calculados.

const nbsp = /[  ]/g;

export function formatCurrency(value: number, currency: string): string {
  const out = new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(value);
  return out.replace(nbsp, " ");
}

/** Versión corta para ejes: 8,1 M · 250 mil. */
export function formatCompact(value: number): string {
  const abs = Math.abs(value);
  const fmt = (n: number, d: number) =>
    new Intl.NumberFormat("es-AR", { maximumFractionDigits: d }).format(n);
  if (abs >= 1_000_000) return `${fmt(value / 1_000_000, 1)} M`;
  if (abs >= 1_000) return `${fmt(value / 1_000, 0)} mil`;
  return fmt(value, 0);
}

export function formatRatio(value: number): string {
  return `${new Intl.NumberFormat("es-AR", { minimumFractionDigits: 1, maximumFractionDigits: 2 }).format(value)}x`;
}

/** +12,4 % · −3,6 % · 0 %. Usa el signo menos tipográfico. */
export function formatPercent(value: number): string {
  const n = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 1 }).format(Math.abs(value));
  if (value === 0) return "0 %";
  return `${value > 0 ? "+" : "−"}${n} %`;
}

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** `2026-12-08` → `8 dic`. */
export function formatDay(iso: string): string {
  const [, m, d] = iso.slice(0, 10).split("-");
  return `${Number(d)} ${MONTHS[Number(m) - 1]}`;
}

export function formatRange(from: string, to: string): string {
  return `${formatDay(from)} – ${formatDay(to)} ${to.slice(0, 4)}`;
}

/** `2026-12-08T08:05` → `8 dic · 08:05`. */
export function formatDateTime(iso: string): string {
  return `${formatDay(iso)} · ${iso.slice(11, 16)}`;
}

/** 12.840 · cuenta entera con separador de miles. */
export function formatCount(value: number): string {
  return new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 }).format(value);
}

/** 1,9 % · una tasa, sin signo (no es una variación). */
export function formatRate(value: number): string {
  return `${new Intl.NumberFormat("es-AR", { maximumFractionDigits: 1 }).format(value)} %`;
}

/** Formatea un valor según su unidad. Nunca calcula. */
export function formatValue(
  value: number,
  unit: "currency" | "ratio" | "percent" | "count" | "days",
  currency = "ARS",
): string {
  switch (unit) {
    case "currency":
      return formatCurrency(value, currency);
    case "ratio":
      return formatRatio(value);
    case "percent":
      return formatRate(value);
    case "days":
      return `${formatCount(value)} ${value === 1 ? "día" : "días"}`;
    default:
      return formatCount(value);
  }
}

/** `2 dic – 8 dic`, o `8 dic` si es un solo día. */
export function formatWindow(from: string, to: string): string {
  return from === to ? formatDay(from) : `${formatDay(from)} – ${formatDay(to)}`;
}
