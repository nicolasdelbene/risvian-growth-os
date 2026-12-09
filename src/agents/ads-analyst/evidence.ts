import type { DateRange } from "../../report/facts.ts";
import { formatDay, formatMoney, formatNumber, formatRatio } from "../../report/facts.ts";
import { numbersIn } from "../../report/verify.ts";

/** Unidad de un dato: código de moneda para plata, `compras`, `pedidos`, `días`, `%` o `x` (veces). */
export type EvidenceUnit = string;

/** Un dato que justifica una recomendación. Lo arma el código; la IA no agrega ninguno. */
export interface Evidence {
  label: string;
  value: number;
  unit: EvidenceUnit;
  source: "meta" | "tiendanube";
  window: DateRange;
}

export const COUNT_UNITS = new Set(["compras", "pedidos", "días"]);

/** El dato escrito como se lee en el texto: `$ 2.500`, `3`, `-50%`, `20%`, `2,10 veces`. */
export function formatValue(e: Pick<Evidence, "value" | "unit">): string {
  if (e.unit === "%") return `${formatNumber(Math.round(e.value))}%`;
  if (e.unit === "x") return `${formatRatio(e.value)} veces`;
  if (COUNT_UNITS.has(e.unit)) return formatNumber(e.value);
  return formatMoney(e.value);
}

export const formatWindow = (w: DateRange) => `${formatDay(w.from)} al ${formatDay(w.to)}`;

export const sourceName = (s: Evidence["source"]) => (s === "meta" ? "Meta" : "Tiendanube");

/** Todos los números que un texto puede usar: los de los valores escritos, las etiquetas y las ventanas. */
export function allowedNumbers(evidence: Evidence[]): Set<string> {
  const out = new Set<string>();
  for (const e of evidence) {
    for (const s of [formatValue(e), e.label, formatWindow(e.window)]) for (const n of numbersIn(s)) out.add(n);
  }
  return out;
}

/** Los números del texto que no están en la evidencia. Vacío = el texto pasa. */
export function inventedNumbers(text: string, evidence: Evidence[]): string[] {
  const allowed = allowedNumbers(evidence);
  return [...new Set(numbersIn(text).filter((n) => !allowed.has(n)))];
}
