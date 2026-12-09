// Serie sintética diaria y sus agregados por rango. Hace de API: acá se calcula lo que después
// calculará el backend. Las pantallas nunca importan este archivo; reciben DashboardData.
import { LOW_RETURN_THRESHOLD, type CampaignRow, type DailyPoint, type DateRange, type FunnelStep, type KpiCard } from "./contract.ts";
import { addDays, TODAY } from "./periods.ts";

const SERIES_DAYS = 180;
const START = addDays(TODAY, -(SERIES_DAYS - 1));

interface Day {
  date: string;
  sales: number;
  spend: number;
  orders: number;
  visits: number;
  carts: number;
  checkouts: number;
}

// Determinista (sin azar): ondas de período distinto sobre una tendencia suave.
const DAYS: Day[] = Array.from({ length: SERIES_DAYS }, (_, i) => {
  const weekly = Math.sin((i / 7) * Math.PI * 2 - 0.9);
  const wobble = Math.sin(i * 1.7) * 0.12;
  const trend = 0.82 + i * 0.0016;
  const sales = Math.round((248000 + weekly * 62000 + wobble * 90000) * trend);
  const spend = Math.round((71000 + Math.sin((i / 9) * Math.PI * 2) * 9000 + i * 120) / 100) * 100;
  const ticket = 36500 + Math.sin(i * 0.9) * 2400;
  const orders = Math.max(1, Math.round(sales / ticket));
  const visits = Math.round(orders * (52 + Math.sin(i * 0.37) * 6));
  const carts = Math.round(visits * (0.082 + Math.sin(i * 0.53) * 0.006));
  const checkouts = Math.round(carts * (0.41 + Math.sin(i * 0.29) * 0.03));
  return { date: addDays(START, i), sales, spend, orders, visits, carts, checkouts };
});

function slice(r: DateRange): Day[] {
  return DAYS.filter((d) => d.date >= r.from && d.date <= r.to);
}

function previous(r: DateRange): DateRange {
  const len = slice(r).length;
  return { from: addDays(r.from, -len), to: addDays(r.from, -1) };
}

const sum = (xs: Day[], k: keyof Omit<Day, "date">) => xs.reduce((s, d) => s + d[k], 0);
const round1 = (n: number) => Math.round(n * 10) / 10;
const round2 = (n: number) => Math.round(n * 100) / 100;
const delta = (now: number, before: number) => (before === 0 ? 0 : round1(((now - before) / before) * 100));

interface Totals {
  sales: number;
  spend: number;
  orders: number;
  visits: number;
  efficiency: number;
  cpa: number;
  conversion: number;
  avgTicket: number;
}

function totals(xs: Day[]): Totals {
  const sales = sum(xs, "sales");
  const spend = sum(xs, "spend");
  const orders = sum(xs, "orders");
  const visits = sum(xs, "visits");
  return {
    sales,
    spend,
    orders,
    visits,
    efficiency: round2(sales / spend),
    cpa: Math.round(spend / orders),
    conversion: round2((orders / visits) * 100),
    avgTicket: Math.round(sales / orders),
  };
}

const perDay = {
  sales: (d: Day) => d.sales,
  adSpend: (d: Day) => d.spend,
  efficiency: (d: Day) => round2(d.sales / d.spend),
  cpa: (d: Day) => Math.round(d.spend / d.orders),
  conversion: (d: Day) => round2((d.orders / d.visits) * 100),
  avgTicket: (d: Day) => Math.round(d.sales / d.orders),
  visits: (d: Day) => d.visits,
  orders: (d: Day) => d.orders,
} as const;

type Def = Omit<KpiCard, "value" | "deltaPct" | "spark" | "currency" | "id"> & { id: keyof typeof perDay; pick: keyof Totals };

function kpi(def: Def, r: DateRange, currency: string): KpiCard {
  const now = slice(r);
  const t = totals(now);
  const p = totals(slice(previous(r)));
  const { pick, ...rest } = def;
  return {
    ...rest,
    currency,
    value: t[pick],
    deltaPct: delta(t[pick], p[pick]),
    spark: now.map(perDay[def.id]),
  };
}

export function dailyFor(r: DateRange): DailyPoint[] {
  return slice(r).map(({ date, sales, spend }) => ({ date, sales, spend }));
}

export function mainKpis(r: DateRange, currency: string): KpiCard[] {
  return [
    kpi({ id: "sales", label: "Ventas cobradas", unit: "currency", goodWhen: "up", pick: "sales" }, r, currency),
    kpi({ id: "adSpend", label: "Gasto en anuncios", unit: "currency", goodWhen: "down", pick: "spend" }, r, currency),
    kpi({ id: "efficiency", label: "Eficiencia de marketing", unit: "ratio", goodWhen: "up", pick: "efficiency" }, r, currency),
    kpi({ id: "cpa", label: "Costo por compra", unit: "currency", goodWhen: "down", pick: "cpa" }, r, currency),
  ];
}

export function paidKpis(r: DateRange, currency: string): KpiCard[] {
  return [
    kpi({ id: "efficiency", label: "Retorno de pauta", unit: "ratio", goodWhen: "up", pick: "efficiency" }, r, currency),
    kpi({ id: "cpa", label: "Costo por compra", unit: "currency", goodWhen: "down", pick: "cpa" }, r, currency),
    kpi({ id: "adSpend", label: "Gasto", unit: "currency", goodWhen: "down", pick: "spend" }, r, currency),
  ];
}

export function storeKpis(r: DateRange, currency: string): KpiCard[] {
  return [
    kpi({ id: "conversion", label: "Tasa de conversión", unit: "percent", goodWhen: "up", pick: "conversion" }, r, currency),
    kpi({ id: "avgTicket", label: "Ticket promedio", unit: "currency", goodWhen: "up", pick: "avgTicket" }, r, currency),
    kpi({ id: "visits", label: "Visitas", unit: "count", goodWhen: "up", pick: "visits" }, r, currency),
  ];
}

export function funnelFor(r: DateRange): FunnelStep[] {
  const xs = slice(r);
  const steps = [
    { label: "Visitas", count: sum(xs, "visits") },
    { label: "Agregaron al carrito", count: sum(xs, "carts") },
    { label: "Iniciaron el pago", count: sum(xs, "checkouts") },
    { label: "Compraron", count: sum(xs, "orders") },
  ];
  return steps.map((s, i) => ({
    ...s,
    rateFromPrev: i === 0 ? null : round1((s.count / steps[i - 1].count) * 100),
  }));
}

// Campañas sintéticas: parte del gasto diario y un costo por compra propio. "Remarketing carrito"
// deja de vender desde el 5/12, que es lo que disparan las alertas y la prioridad de la semana.
const CAMPAIGNS = [
  { id: "cp-1", name: "Catálogo · best sellers", share: 0.37, cpa: 7870, stopsAt: null },
  { id: "cp-2", name: "Remarketing carrito · verano", share: 0.14, cpa: 25000, stopsAt: "2026-12-05" },
  { id: "cp-3", name: "Catálogo · remeras básicas", share: 0.123, cpa: 30000, stopsAt: "2026-12-06" },
  { id: "cp-4", name: "Lanzamiento · colección lino", share: 0.19, cpa: 22600, stopsAt: null },
  { id: "cp-5", name: "Prospección · Instagram", share: 0.177, cpa: 40000, stopsAt: null },
] as const;

export function campaignsFor(r: DateRange): CampaignRow[] {
  const xs = slice(r);
  return CAMPAIGNS.map((c) => {
    let spend = 0;
    let purchases = 0;
    let sales = 0;
    for (const d of xs) {
      const s = Math.round((d.spend * c.share) / 100) * 100;
      spend += s;
      if (c.stopsAt && d.date >= c.stopsAt) continue;
      const p = s / c.cpa;
      purchases += p;
      sales += p * (d.sales / d.orders);
    }
    const n = Math.round(purchases);
    const efficiency = round2(sales / spend);
    const flag = n === 0 ? ("sin-compras" as const) : efficiency < LOW_RETURN_THRESHOLD ? ("retorno-bajo" as const) : undefined;
    return {
      id: c.id,
      name: c.name,
      spend,
      purchases: n,
      purchaseValue: Math.round(sales),
      efficiency,
      cpa: n === 0 ? null : Math.round(spend / n),
      ...(flag ? { flag } : {}),
    };
  }).sort((a, b) => b.efficiency - a.efficiency);
}
