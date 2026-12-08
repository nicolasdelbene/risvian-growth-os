// Los períodos que ofrece el filtro. El fixture tiene datos sintéticos hasta HOY.
import type { DateRange, PeriodId } from "./contract.ts";

export const TODAY = "2026-12-08";
/** Primer día que se puede elegir en "Elegir período": 90 días hacia atrás. */
export const FIRST_SELECTABLE = "2026-09-10";

export function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export const PERIODS: Record<Exclude<PeriodId, "elegido">, { label: string; range: DateRange }> = {
  semana: { label: "Esta semana", range: { from: addDays(TODAY, -6), to: TODAY } },
  mes: { label: "Este mes", range: { from: addDays(TODAY, -29), to: TODAY } },
};

/** Un rango elegido es válido si cae entre FIRST_SELECTABLE y TODAY y no está invertido. */
export function isValidRange(r: DateRange): boolean {
  return r.from >= FIRST_SELECTABLE && r.to <= TODAY && r.from <= r.to;
}
