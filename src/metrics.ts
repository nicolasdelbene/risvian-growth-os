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
