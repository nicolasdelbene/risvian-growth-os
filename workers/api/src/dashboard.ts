// Arma el DashboardData de una marca. Los números salen del núcleo (src/metrics.ts y la regla de
// alertas); lo que la base todavía no tiene sale del contenido del fixture, marcado `source: "example"`.
import { detect, type Finding } from "../../../src/alerts/spend-without-purchases.ts";
import { cpa, marketingEfficiency, salesByDay } from "../../../src/metrics.ts";
import type { AlertRecord } from "../../../src/repo/repository.ts";
import { previousRange } from "../../../src/report/facts.ts";
import type { AdDay, Order } from "../../../src/types.ts";
import { actions, agents, modules, priority, reports } from "../../../web/src/data/content.ts";
import type {
  AlertItem,
  DashboardData,
  DateRange,
  KpiCard,
  NoticeItem,
  Severity,
} from "../../../web/src/data/contract.ts";
import { campaignsFor, funnelFor, paidKpis, storeKpis } from "../../../web/src/data/series.ts";
import type { ApiRepository } from "./repo.ts";

/** La misma regla que corre el proceso diario (`src/delivery/daily.ts`). */
export const ALERT_RULE = { minSpend: 10, windowDays: 7 } as const;
/** Rango máximo que acepta el API, en días. */
export const MAX_RANGE_DAYS = 366;

const DAY_MS = 86_400_000;
const toMs = (d: string) => Date.parse(`${d}T00:00:00Z`);
const addDays = (d: string, n: number) => new Date(toMs(d) + n * DAY_MS).toISOString().slice(0, 10);
const round = (n: number, digits: number) => Math.round(n * 10 ** digits) / 10 ** digits;
const roundOrNull = (n: number | null, digits: number) => (n === null ? null : round(n, digits));
const inRange = (day: string, r: DateRange) => day >= r.from && day <= r.to;
const orderDay = (o: Order) => o.createdAt.slice(0, 10);

/** Variación en puntos porcentuales; `null` si alguno falta o el anterior es cero. */
export function deltaPct(now: number | null, before: number | null): number | null {
  if (now === null || before === null || before === 0) return null;
  return round(((now - before) / before) * 100, 1);
}

export function days(r: DateRange): string[] {
  const out: string[] = [];
  for (let d = r.from; d <= r.to; d = addDays(d, 1)) out.push(d);
  return out;
}

/** `YYYY-MM-DD` válidos, sin invertir y de hasta MAX_RANGE_DAYS días. */
export function isValidRange(r: DateRange): boolean {
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  if (!iso.test(r.from) || !iso.test(r.to) || Number.isNaN(toMs(r.from)) || Number.isNaN(toMs(r.to))) return false;
  if (new Date(toMs(r.from)).toISOString().slice(0, 10) !== r.from) return false;
  if (new Date(toMs(r.to)).toISOString().slice(0, 10) !== r.to) return false;
  return r.from <= r.to && (toMs(r.to) - toMs(r.from)) / DAY_MS + 1 <= MAX_RANGE_DAYS;
}

interface Totals {
  sales: number;
  spend: number;
  efficiency: number | null;
  cpa: number | null;
}

function totals(orders: Order[], adDays: AdDay[], r: DateRange): Totals {
  const o = orders.filter((x) => inRange(orderDay(x), r));
  const a = adDays.filter((x) => inRange(x.date, r));
  return {
    sales: round(o.filter((x) => x.status === "paid").reduce((s, x) => s + x.total, 0), 2),
    spend: round(a.reduce((s, x) => s + x.spend, 0), 2),
    efficiency: roundOrNull(marketingEfficiency(o, a), 2),
    cpa: roundOrNull(cpa(a), 2),
  };
}

function mainKpis(orders: Order[], adDays: AdDay[], r: DateRange, currency: string): KpiCard[] {
  const now = totals(orders, adDays, r);
  const before = totals(orders, adDays, previousRange(r));
  const byDay = salesByDay(orders.filter((o) => inRange(orderDay(o), r)));
  const spendOf = (d: string) => round(adDays.filter((x) => x.date === d).reduce((s, x) => s + x.spend, 0), 2);
  const ds = days(r);
  const card = (
    id: KpiCard["id"],
    label: string,
    unit: KpiCard["unit"],
    goodWhen: KpiCard["goodWhen"],
    key: keyof Totals,
    spark?: number[],
  ): KpiCard => ({
    id,
    label,
    unit,
    currency,
    goodWhen,
    value: now[key],
    deltaPct: deltaPct(now[key], before[key]),
    ...(spark ? { spark } : {}),
  });
  return [
    card("sales", "Ventas cobradas", "currency", "up", "sales", ds.map((d) => round(byDay[d] ?? 0, 2))),
    card("adSpend", "Gasto en anuncios", "currency", "down", "spend", ds.map(spendOf)),
    card("efficiency", "Eficiencia de marketing", "ratio", "up", "efficiency"),
    card("cpa", "Costo por compra", "currency", "down", "cpa"),
  ];
}

const ACTION: Record<Severity, (days: number) => string> = {
  alta: (n) => `Pausala hoy o cambiá el anuncio: ${n} días sin una sola compra.`,
  media: (n) => `Revisá el público: ${n} días gastando y nadie compra.`,
  baja: (n) => `Gasta poco, pero lleva ${n} días sin compras: mirala esta semana.`,
};

/** Severidad por la parte del gasto de la ventana que se fue en la campaña sin compras. */
export function severityFor(shareOfWindowSpend: number): Severity {
  return shareOfWindowSpend >= 0.25 ? "alta" : shareOfWindowSpend >= 0.1 ? "media" : "baja";
}

/** Días seguidos, hasta `day` inclusive, en que la campaña gastó y no tuvo compras. */
function streak(adDays: AdDay[], campaignId: string, day: string): number {
  const byDate = new Map(adDays.filter((d) => d.campaignId === campaignId).map((d) => [d.date, d]));
  let n = 0;
  for (let d = day; ; d = addDays(d, -1)) {
    const row = byDate.get(d);
    if (!row || row.spend <= 0 || row.purchases > 0) return n;
    n++;
  }
}

/**
 * Alertas del período con la regla del núcleo (`detect`): se evalúa cada día con datos de anuncios del
 * rango sobre su ventana de 7 días. Los días seguidos en que una campaña dispara forman un episodio;
 * sigue `activa` si dispara el último día con datos del rango, si no queda `resuelta`.
 */
export function alertsFor(adDays: AdDay[], r: DateRange): AlertItem[] {
  const evaluated = [...new Set(adDays.map((d) => d.date))].filter((d) => inRange(d, r)).sort();
  type Episode = { start: string; last: string; finding: Finding; share: number };
  const open = new Map<string, Episode>();
  const done: Episode[] = [];
  let prev: string | null = null;
  for (const day of evaluated) {
    const window = adDays.filter((d) => d.date > addDays(day, -ALERT_RULE.windowDays) && d.date <= day);
    const fired = new Map(detect(window, ALERT_RULE).map((f) => [f.campaignId, f]));
    const windowSpend = window.reduce((s, d) => s + d.spend, 0);
    for (const [id, ep] of open) {
      if (!fired.has(id)) {
        done.push(ep);
        open.delete(id);
      }
    }
    for (const [id, f] of fired) {
      const ep = open.get(id);
      const share = windowSpend === 0 ? 0 : f.spend / windowSpend;
      if (ep && ep.last === prev) Object.assign(ep, { last: day, finding: f, share });
      else open.set(id, { start: day, last: day, finding: f, share });
    }
    prev = day;
  }
  const lastDay = evaluated.at(-1);
  return [...done, ...open.values()]
    .map((ep): AlertItem => {
      const active = ep.last === lastDay && open.get(ep.finding.campaignId) === ep;
      const n = Math.max(1, streak(adDays, ep.finding.campaignId, ep.last));
      const severity = severityFor(ep.share);
      return {
        id: `${ep.finding.campaignId}:${ep.start}`,
        campaign: ep.finding.campaignName,
        spend: round(ep.finding.spend, 2),
        currency: ep.finding.currency,
        days: n,
        severity,
        date: ep.start,
        status: active ? "activa" : "resuelta",
        action: active ? ACTION[severity](n) : `Dejó de gastar sin ventas después del ${ep.last}.`,
      };
    })
    .sort((a, b) => (a.date === b.date ? a.campaign.localeCompare(b.campaign) : b.date.localeCompare(a.date)));
}

/** Hora de Argentina (UTC−3, sin horario de verano), `YYYY-MM-DDTHH:mm`. */
export function argentinaTime(iso: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return iso.slice(0, 16);
  return new Date(ms - 3 * 3_600_000).toISOString().slice(0, 16);
}

/** Avisos guardados por el proceso diario. La base no registra el canal: el aviso va sin él. */
export function noticesFor(records: AlertRecord[], r: DateRange): NoticeItem[] {
  return records
    .map((a) => {
      const lines = a.body.split("\n").map((l) => l.trim()).filter(Boolean);
      return {
        id: a.id,
        sentAt: argentinaTime(a.createdAt),
        title: lines[0] ?? a.kind,
        summary: lines.slice(1).join(" "),
        alertId: a.id,
      };
    })
    .filter((n) => inRange(n.sentAt.slice(0, 10), r))
    .sort((a, b) => b.sentAt.localeCompare(a.sentAt));
}

const example = <T extends object>(xs: T[]) => xs.map((x) => ({ ...x, source: "example" as const }));

/** Spec 020: los dos agentes con implementación. Los demás que el contenido marca activos van como "proximamente". */
export const REAL_AGENTS: readonly string[] = ["analista-ads", "analista-tienda"];
const agentsForApi = () =>
  example(agents).map((a) => (a.status === "activo" && !REAL_AGENTS.includes(a.id) ? { ...a, status: "proximamente" as const } : a));

export async function buildDashboard(repo: ApiRepository, brandId: string, range: DateRange): Promise<DashboardData | null> {
  const brand = await repo.getBrand(brandId);
  if (!brand) return null;
  const [orders, adDays, alertRecords] = await Promise.all([
    repo.listOrders(brandId),
    repo.listAdDays(brandId),
    repo.listAlerts(brandId),
  ]);
  const currency = orders[0]?.currency ?? adDays[0]?.currency ?? "ARS";
  const kpis = mainKpis(orders, adDays, range, currency);
  const byDay = salesByDay(orders.filter((o) => inRange(orderDay(o), range)));
  return {
    brand,
    range: { ...range },
    currency,
    kpis,
    daily: days(range).map((date) => ({
      date,
      sales: round(byDay[date] ?? 0, 2),
      spend: round(adDays.filter((d) => d.date === date).reduce((s, d) => s + d.spend, 0), 2),
    })),
    alerts: alertsFor(adDays, range),
    notices: noticesFor(alertRecords, range),
    modules: example(modules),
    agents: agentsForApi(),
    actions: example(actions),
    priority: { ...priority, source: "example" },
    reports: example(reports),
    paidGrowth: { kpis: paidKpis(range, currency), campaigns: campaignsFor(range), source: "example" },
    storeConversion: { kpis: storeKpis(range, currency), funnel: funnelFor(range), source: "example" },
  };
}
