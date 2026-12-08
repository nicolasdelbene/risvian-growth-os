import type { AdDay, Order } from "../types.ts";

/** Rango de días inclusivo, `YYYY-MM-DD`. */
export interface DateRange {
  from: string;
  to: string;
}

export interface CampaignFacts {
  name: string;
  spend: number;
  purchases: number;
  cpa: number | null;
}

/** Todos los números del informe. La IA recibe esto (formateado) y nada más. */
export interface WeeklyFacts {
  range: DateRange;
  previousRange: DateRange;
  currency: string;
  sales: number;
  previousSales: number;
  salesChangePct: number | null;
  paidOrders: number;
  spend: number;
  previousSpend: number;
  spendChangePct: number | null;
  purchases: number;
  efficiency: number | null;
  previousEfficiency: number | null;
  cpa: number | null;
  bestCampaign: CampaignFacts | null;
  worstCampaign: CampaignFacts | null;
  strongDrop: boolean;
}

/** Caída fuerte: ventas cobradas iguales o menores a la semana previa menos este porcentaje. */
export const STRONG_DROP_PCT = -30;

const DAY_MS = 86400000;
const toMs = (d: string) => Date.parse(`${d}T00:00:00Z`);
const toDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const round = (n: number, digits: number) => {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
};
const ratio = (a: number, b: number, digits: number) => (b === 0 ? null : round(a / b, digits));
const change = (now: number, before: number) => (before === 0 ? null : round(((now - before) / before) * 100, 1));
const inRange = (day: string, r: DateRange) => day >= r.from && day <= r.to;

/** El rango de igual largo inmediatamente anterior. */
export function previousRange(r: DateRange): DateRange {
  const days = Math.round((toMs(r.to) - toMs(r.from)) / DAY_MS) + 1;
  return { from: toDay(toMs(r.from) - days * DAY_MS), to: toDay(toMs(r.from) - DAY_MS) };
}

function campaigns(adDays: AdDay[]): CampaignFacts[] {
  const by = new Map<string, CampaignFacts>();
  for (const d of adDays) {
    const c = by.get(d.campaignId) ?? { name: d.campaignName, spend: 0, purchases: 0, cpa: null };
    c.spend += d.spend;
    c.purchases += d.purchases;
    by.set(d.campaignId, c);
  }
  return [...by.values()]
    .filter((c) => c.spend > 0)
    .map((c) => ({ ...c, spend: round(c.spend, 2), cpa: ratio(c.spend, c.purchases, 2) }));
}

/**
 * Mejor: la de menor costo por compra entre las que trajeron compras (empate: más compras).
 * Peor: solo con dos o más campañas con gasto; la de más gasto sin compras, o si todas compraron,
 * la de mayor costo por compra. Nunca la misma que la mejor.
 */
function bestAndWorst(list: CampaignFacts[]): { best: CampaignFacts | null; worst: CampaignFacts | null } {
  const buying = list.filter((c) => c.purchases > 0);
  const best = [...buying].sort((a, b) => a.cpa! - b.cpa! || b.purchases - a.purchases)[0] ?? null;
  if (list.length < 2) return { best, worst: null };
  const zero = list.filter((c) => c.purchases === 0).sort((a, b) => b.spend - a.spend);
  const worst = zero[0] ?? [...buying].sort((a, b) => b.cpa! - a.cpa! || a.purchases - b.purchases)[0];
  return { best, worst: worst === best ? null : worst };
}

export function weeklyFacts(orders: Order[], adDays: AdDay[], range: DateRange): WeeklyFacts {
  const prev = previousRange(range);
  const paid = (r: DateRange) => orders.filter((o) => o.status === "paid" && inRange(o.createdAt.slice(0, 10), r));
  const ads = (r: DateRange) => adDays.filter((d) => inRange(d.date, r));
  const sum = (xs: number[]) => round(xs.reduce((s, x) => s + x, 0), 2);

  const nowOrders = paid(range);
  const nowAds = ads(range);
  const sales = sum(nowOrders.map((o) => o.total));
  const previousSales = sum(paid(prev).map((o) => o.total));
  const spend = sum(nowAds.map((d) => d.spend));
  const previousSpend = sum(ads(prev).map((d) => d.spend));
  const purchases = nowAds.reduce((s, d) => s + d.purchases, 0);
  const salesChangePct = change(sales, previousSales);
  const { best, worst } = bestAndWorst(campaigns(nowAds));

  return {
    range: { ...range },
    previousRange: prev,
    currency: nowOrders[0]?.currency ?? nowAds[0]?.currency ?? "",
    sales,
    previousSales,
    salesChangePct,
    paidOrders: nowOrders.length,
    spend,
    previousSpend,
    spendChangePct: change(spend, previousSpend),
    purchases,
    efficiency: ratio(sales, spend, 2),
    previousEfficiency: ratio(previousSales, previousSpend, 2),
    cpa: ratio(spend, purchases, 2),
    bestCampaign: best,
    worstCampaign: worst,
    strongDrop: salesChangePct !== null && salesChangePct <= STRONG_DROP_PCT,
  };
}

// ---- Formato local (es-AR, escrito a mano para no depender de los datos de ICU) ----

function group(intPart: string): string {
  return intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/** Número con `.` de miles y `,` decimal. */
export function formatNumber(n: number, decimals = 0): string {
  const fixed = Math.abs(n).toFixed(decimals);
  const [i, d] = fixed.split(".");
  const s = d ? `${group(i)},${d}` : group(i);
  return n < 0 && Number(fixed) !== 0 ? `-${s}` : s;
}

/** Plata: `$ 125.430`, sin centavos. */
export const formatMoney = (n: number) => `$ ${formatNumber(Math.round(n))}`;
/** Eficiencia: `3,25`. */
export const formatRatio = (n: number) => formatNumber(n, 2);
/** Variación: `-42%` / `+18%`, sin decimales. */
export const formatPct = (n: number) => `${n > 0 ? "+" : ""}${formatNumber(Math.round(n))}%`;
/** Fecha corta: `1/12`. */
export const formatDay = (d: string) => `${Number(d.slice(8, 10))}/${Number(d.slice(5, 7))}`;

const orNull = <T>(v: T | null, f: (v: T) => string) => (v === null ? "sin dato" : f(v));

export interface FormattedCampaign {
  nombre: string;
  gasto: string;
  compras: string;
  costoPorCompra: string;
}

/** Los hechos ya escritos como se van a leer. Es lo único que ve la IA. */
export interface FormattedFacts {
  semana: string;
  semanaPrevia: string;
  ventasCobradas: string;
  ventasCobradasSemanaPrevia: string;
  variacionVentas: string;
  pedidosCobrados: string;
  gastoAnuncios: string;
  gastoAnunciosSemanaPrevia: string;
  variacionGasto: string;
  comprasAtribuidas: string;
  eficiencia: string;
  eficienciaSemanaPrevia: string;
  costoPorCompra: string;
  mejorCampana: FormattedCampaign | null;
  peorCampana: FormattedCampaign | null;
  caidaFuerte: boolean;
}

function formatCampaign(c: CampaignFacts | null): FormattedCampaign | null {
  if (!c) return null;
  return {
    nombre: c.name,
    gasto: formatMoney(c.spend),
    compras: formatNumber(c.purchases),
    costoPorCompra: orNull(c.cpa, formatMoney),
  };
}

export function formatFacts(f: WeeklyFacts): FormattedFacts {
  return {
    semana: `${formatDay(f.range.from)} al ${formatDay(f.range.to)}`,
    semanaPrevia: `${formatDay(f.previousRange.from)} al ${formatDay(f.previousRange.to)}`,
    ventasCobradas: formatMoney(f.sales),
    ventasCobradasSemanaPrevia: formatMoney(f.previousSales),
    variacionVentas: orNull(f.salesChangePct, formatPct),
    pedidosCobrados: formatNumber(f.paidOrders),
    gastoAnuncios: formatMoney(f.spend),
    gastoAnunciosSemanaPrevia: formatMoney(f.previousSpend),
    variacionGasto: orNull(f.spendChangePct, formatPct),
    comprasAtribuidas: formatNumber(f.purchases),
    eficiencia: orNull(f.efficiency, formatRatio),
    eficienciaSemanaPrevia: orNull(f.previousEfficiency, formatRatio),
    costoPorCompra: orNull(f.cpa, formatMoney),
    mejorCampana: formatCampaign(f.bestCampaign),
    peorCampana: formatCampaign(f.worstCampaign),
    caidaFuerte: f.strongDrop,
  };
}
