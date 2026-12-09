// Spec 021: Paid Growth y Store Conversion calculados sobre `ad_days` y `orders` de la marca y el rango.
// Todo número sale de acá (o de `src/metrics.ts`); el panel solo lo formatea. Lo que no se mide no se inventa:
// un rango sin filas devuelve el bloque vacío con su motivo, nunca KPIs en cero.
import { adReturn, attributedValue, cpa } from "../../../src/metrics.ts";
import { previousRange } from "../../../src/report/facts.ts";
import type { AdDay, Order } from "../../../src/types.ts";
import {
  LOW_RETURN_THRESHOLD,
  type CampaignFlag,
  type CampaignRow,
  type DashboardData,
  type DateRange,
  type KpiCard,
} from "../../../web/src/data/contract.ts";

const DAY_MS = 86_400_000;
const round = (n: number, digits: number) => Math.round(n * 10 ** digits) / 10 ** digits;
const roundOrNull = (n: number | null, digits: number) => (n === null ? null : round(n, digits));
const inRange = (day: string, r: DateRange) => day >= r.from && day <= r.to;
const orderDay = (o: Order) => o.createdAt.slice(0, 10);
const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0);

function rangeDays(r: DateRange): string[] {
  const out: string[] = [];
  for (let ms = Date.parse(`${r.from}T00:00:00Z`); ms <= Date.parse(`${r.to}T00:00:00Z`); ms += DAY_MS) {
    out.push(new Date(ms).toISOString().slice(0, 10));
  }
  return out;
}

/** Variación en puntos porcentuales; `null` si alguno falta o el anterior es cero (nunca infinito). */
export function variation(now: number | null, before: number | null): number | null {
  if (now === null || before === null || before === 0) return null;
  return round(((now - before) / before) * 100, 1);
}

// ---------- Paid Growth ----------

interface PaidTotals {
  spend: number;
  purchases: number;
  purchaseValue: number | null;
  efficiency: number | null;
  cpa: number | null;
}

function paidTotals(rows: AdDay[]): PaidTotals {
  return {
    spend: round(sum(rows.map((d) => d.spend)), 2),
    purchases: sum(rows.map((d) => d.purchases)),
    purchaseValue: roundOrNull(attributedValue(rows), 2),
    efficiency: roundOrNull(adReturn(rows), 2),
    cpa: roundOrNull(cpa(rows), 2),
  };
}

/** La marca del diseño: sin compras, o retorno menor a `LOW_RETURN_THRESHOLD`. Sin valor medido, sin marca. */
export function campaignFlag(row: Pick<CampaignRow, "purchases" | "efficiency">): CampaignFlag | undefined {
  if (row.purchases === 0) return "sin-compras";
  if (row.efficiency !== null && row.efficiency < LOW_RETURN_THRESHOLD) return "retorno-bajo";
  return undefined;
}

/**
 * Una fila por campaña con gasto o compras en el rango. Orden: retorno de mayor a menor; las de valor no
 * medido al final; empate por gasto (mayor primero) y nombre.
 */
export function campaignRows(adDays: AdDay[], r: DateRange): CampaignRow[] {
  const by = new Map<string, AdDay[]>();
  for (const d of adDays) {
    if (!inRange(d.date, r)) continue;
    by.set(d.campaignId, [...(by.get(d.campaignId) ?? []), d]);
  }
  const rows = [...by.entries()].map(([id, rows]): CampaignRow => {
    const t = paidTotals(rows);
    const name = [...rows].sort((a, b) => b.date.localeCompare(a.date))[0].campaignName;
    // Sin compras el retorno es 0 aunque Meta no informe el valor: no hubo nada que valga.
    const efficiency = t.purchases === 0 ? 0 : t.efficiency;
    const purchaseValue = t.purchases === 0 ? 0 : t.purchaseValue;
    const flag = campaignFlag({ purchases: t.purchases, efficiency });
    return { id, name, spend: t.spend, purchases: t.purchases, purchaseValue, efficiency, cpa: t.cpa, ...(flag ? { flag } : {}) };
  });
  return rows.sort(
    (a, b) =>
      (a.efficiency === null ? 1 : 0) - (b.efficiency === null ? 1 : 0) ||
      (b.efficiency ?? 0) - (a.efficiency ?? 0) ||
      b.spend - a.spend ||
      a.name.localeCompare(b.name),
  );
}

export function paidGrowthFor(adDays: AdDay[], r: DateRange, currency: string): DashboardData["paidGrowth"] {
  const now = adDays.filter((d) => inRange(d.date, r));
  if (now.length === 0) return { kpis: [], campaigns: [], empty: "sin-anuncios" };
  const prev = previousRange(r);
  const a = paidTotals(now);
  const b = paidTotals(adDays.filter((d) => inRange(d.date, prev)));
  const ds = rangeDays(r);
  const perDay = (k: "spend" | "purchases") => ds.map((day) => round(sum(now.filter((d) => d.date === day).map((d) => d[k])), 2));
  const card = (
    id: KpiCard["id"],
    label: string,
    unit: KpiCard["unit"],
    goodWhen: KpiCard["goodWhen"],
    key: keyof PaidTotals,
    spark?: number[],
  ): KpiCard => ({ id, label, unit, currency, goodWhen, value: a[key], deltaPct: variation(a[key], b[key]), ...(spark ? { spark } : {}) });
  return {
    kpis: [
      card("efficiency", "Retorno sobre el gasto", "ratio", "up", "efficiency"),
      card("adSpend", "Gasto", "currency", "down", "spend", perDay("spend")),
      card("purchases", "Compras atribuidas", "count", "up", "purchases", perDay("purchases")),
      card("purchaseValue", "Valor de las compras", "currency", "up", "purchaseValue"),
      card("cpa", "Costo por compra", "currency", "down", "cpa"),
    ],
    campaigns: campaignRows(adDays, r),
  };
}

// ---------- Store Conversion ----------

interface StoreTotals {
  sales: number;
  orders: number;
  avgTicket: number | null;
  pendingRate: number | null;
}

/** Pedidos cobrados, ventas cobradas, ticket (ventas / cobrados) y pendientes sobre todos los pedidos, en %. */
function storeTotals(orders: Order[]): StoreTotals {
  const paid = orders.filter((o) => o.status === "paid");
  const sales = round(sum(paid.map((o) => o.total)), 2);
  const pending = orders.filter((o) => o.status === "pending").length;
  return {
    sales,
    orders: paid.length,
    avgTicket: paid.length === 0 ? null : round(sales / paid.length, 2),
    pendingRate: orders.length === 0 ? null : round((pending / orders.length) * 100, 1),
  };
}

export function storeConversionFor(orders: Order[], r: DateRange, currency: string): DashboardData["storeConversion"] {
  const now = orders.filter((o) => inRange(orderDay(o), r));
  // El embudo (visitas, carrito, pago) no se mide todavía: va vacío y el panel lo dice.
  if (now.length === 0) return { kpis: [], funnel: [], empty: "sin-pedidos" };
  const prev = previousRange(r);
  const a = storeTotals(now);
  const b = storeTotals(orders.filter((o) => inRange(orderDay(o), prev)));
  const ds = rangeDays(r);
  const paidPerDay = ds.map((day) => now.filter((o) => o.status === "paid" && orderDay(o) === day).length);
  const card = (
    id: KpiCard["id"],
    label: string,
    unit: KpiCard["unit"],
    goodWhen: KpiCard["goodWhen"],
    key: keyof StoreTotals,
    spark?: number[],
  ): KpiCard => ({ id, label, unit, currency, goodWhen, value: a[key], deltaPct: variation(a[key], b[key]), ...(spark ? { spark } : {}) });
  return {
    kpis: [
      card("sales", "Ventas cobradas", "currency", "up", "sales"),
      card("orders", "Pedidos cobrados", "count", "up", "orders", paidPerDay),
      card("avgTicket", "Ticket promedio", "currency", "up", "avgTicket"),
      card("pendingRate", "Pedidos pendientes", "percent", "down", "pendingRate"),
    ],
    funnel: [],
  };
}
