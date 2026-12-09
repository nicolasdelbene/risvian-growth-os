// Los períodos que ofrece el filtro. El fixture tiene datos sintéticos hasta HOY.
import type { DateRange, PeriodId } from "./contract.ts";

/** Fecha fija del fixture sintético: mantiene estables los tests y las capturas. */
export const TODAY = "2026-12-08";
/** Primer día que se puede elegir en "Elegir período": 90 días hacia atrás. */
export const FIRST_SELECTABLE = "2026-09-10";

/** El reloj se inyecta: nada lee la fecha suelta. */
export type Clock = () => Date;
export const systemClock: Clock = () => new Date();

/** Día local de Argentina (UTC−3, sin horario de verano) en formato AAAA-MM-DD. */
export function argentinaToday(clock: Clock): string {
  return new Date(clock().getTime() - 3 * 3_600_000).toISOString().slice(0, 10);
}

export function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export type PeriodMap = Record<Exclude<PeriodId, "elegido">, { label: string; range: DateRange }>;

/** "Esta semana" y "Este mes" terminan en `today`: 7 y 30 días. */
export function periodsFor(today: string): PeriodMap {
  return {
    semana: { label: "Esta semana", range: { from: addDays(today, -6), to: today } },
    mes: { label: "Este mes", range: { from: addDays(today, -29), to: today } },
  };
}

/** Períodos del fixture, anclados a su fecha fija. */
export const PERIODS: PeriodMap = periodsFor(TODAY);

/** Un rango elegido es válido si cae entre `first` y `today` y no está invertido. */
export function isValidRange(r: DateRange, today: string = TODAY, first: string = FIRST_SELECTABLE): boolean {
  return r.from >= first && r.to <= today && r.from <= r.to;
}
