import type { AdDay, Order } from "./types.ts";

function divide(a: number, b: number): number | null {
  return b === 0 ? null : a / b;
}

export function marketingEfficiency(orders: Order[], adDays: AdDay[]): number | null {
  const sales = orders.filter((o) => o.status === "paid").reduce((s, o) => s + o.total, 0);
  const spend = adDays.reduce((s, d) => s + d.spend, 0);
  return divide(sales, spend);
}

export function cpa(adDays: AdDay[]): number | null {
  const spend = adDays.reduce((s, d) => s + d.spend, 0);
  const purchases = adDays.reduce((s, d) => s + d.purchases, 0);
  return divide(spend, purchases);
}

export function salesByDay(orders: Order[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const o of orders) {
    if (o.status !== "paid") continue;
    const day = o.createdAt.slice(0, 10);
    out[day] = (out[day] ?? 0) + o.total;
  }
  return out;
}

/**
 * Valor de las compras atribuidas de las filas. `null` si alguna fila con compras no trae el valor
 * (no medido): nunca se completa con un supuesto. Filas sin compras valen 0 aunque no traigan el dato.
 */
export function attributedValue(adDays: AdDay[]): number | null {
  let total = 0;
  for (const d of adDays) {
    if (d.purchases === 0) continue;
    if (d.purchaseValue === undefined) return null;
    total += d.purchaseValue;
  }
  return total;
}

/** Retorno sobre el gasto: valor atribuido / gasto. `null` sin gasto o con valor no medido. */
export function adReturn(adDays: AdDay[]): number | null {
  const value = attributedValue(adDays);
  if (value === null) return null;
  const spend = adDays.reduce((s, d) => s + d.spend, 0);
  return divide(value, spend);
}
