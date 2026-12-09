import type { DateRange } from "../../report/facts.ts";
import type { Evidence } from "../ads-analyst/evidence.ts";

// El contrato de evidencia, su formato y el chequeo de números son los del Analista de Ads: una sola
// definición para los dos agentes (ver `decisions.md`). Acá solo se arma la evidencia de la tienda.
export type { Evidence } from "../ads-analyst/evidence.ts";
export { allowedNumbers, formatValue, formatWindow, inventedNumbers, sourceName } from "../ads-analyst/evidence.ts";

/** Un dato de la tienda: la fuente siempre es Tiendanube. */
export function storeEvidence(label: string, value: number, unit: string, window: DateRange): Evidence {
  return { label, value, unit, source: "tiendanube", window: { ...window } };
}
