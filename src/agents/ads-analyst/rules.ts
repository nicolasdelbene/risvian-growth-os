import type { AdDay, Order } from "../../types.ts";
import { previousRange, type DateRange } from "../../report/facts.ts";
import type { Evidence } from "./evidence.ts";

export type RuleId = "spend-without-purchases" | "cpa-above-account" | "scale-best-cpa" | "purchases-drop";

/** Umbrales de las reglas v1. Los valores por defecto y su porqué están en `decisions.md`. */
export interface Thresholds {
  /** Regla 1: gasto mínimo absoluto de una campaña sin compras. */
  minSpend: number;
  /** Regla 1: además, el gasto tiene que llegar a esta cantidad de veces el costo por compra de la cuenta. */
  minSpendCpaMultiple: number;
  /** Regla 2: costo por compra de la campaña mayor a esta cantidad de veces el de la cuenta. */
  cpaMultiple: number;
  /** Regla 3: compras mínimas para que un costo por compra cuente como "mejor". */
  minPurchasesForBest: number;
  /** Regla 3: "gasto bajo" = participación en el gasto de la cuenta menor o igual a este porcentaje. */
  lowSpendSharePct: number;
  /** Regla 4: caída de compras mayor a este porcentaje contra el período anterior. */
  dropPct: number;
  /** Regla 4: compras mínimas del período anterior para que la caída cuente. */
  minPreviousPurchases: number;
}

export const DEFAULT_THRESHOLDS: Thresholds = {
  minSpend: 10,
  minSpendCpaMultiple: 1,
  cpaMultiple: 1.5,
  minPurchasesForBest: 2,
  lowSpendSharePct: 25,
  dropPct: 30,
  minPreviousPurchases: 3,
};

export interface AnalyzeParams {
  /** Ventana analizada, días inclusivos `YYYY-MM-DD`. El período anterior es el de igual largo previo. */
  range: DateRange;
  thresholds?: Partial<Thresholds>;
}

/** Un hallazgo: qué regla, sobre qué (id de campaña o `account`) y su evidencia. Sin texto. */
export interface Finding {
  rule: RuleId;
  subject: string;
  subjectName: string;
  evidence: Evidence[];
}

export interface Analysis {
  range: DateRange;
  previousRange: DateRange;
  currency: string;
  findings: Finding[];
  /** Filas descartadas por datos incompletos o inválidos. */
  ignored: { adDays: number; orders: number };
}

interface Campaign {
  id: string;
  name: string;
  spend: number;
  purchases: number;
  cpa: number | null;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const round = (n: number, d: number) => Math.round(n * 10 ** d) / 10 ** d;
const ratio = (a: number, b: number, d: number) => (b === 0 ? null : round(a / b, d));
const inRange = (day: string, r: DateRange) => day >= r.from && day <= r.to;
const okNum = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0;

/** Una fila sirve si tiene fecha, campaña, gasto y compras numéricos no negativos. */
export function validAdDay(d: Partial<AdDay> | null | undefined): d is AdDay {
  return (
    !!d &&
    typeof d.date === "string" &&
    DAY.test(d.date) &&
    typeof d.campaignId === "string" &&
    d.campaignId !== "" &&
    okNum(d.spend) &&
    okNum(d.purchases) &&
    Number.isInteger(d.purchases)
  );
}

export function validOrder(o: Partial<Order> | null | undefined): o is Order {
  return !!o && typeof o.createdAt === "string" && DAY.test(o.createdAt.slice(0, 10)) && typeof o.status === "string";
}

function campaignsIn(adDays: AdDay[]): Campaign[] {
  const by = new Map<string, Campaign>();
  for (const d of adDays) {
    const c = by.get(d.campaignId) ?? { id: d.campaignId, name: "", spend: 0, purchases: 0, cpa: null };
    if (d.campaignName) c.name = d.campaignName;
    c.spend += d.spend;
    c.purchases += d.purchases;
    by.set(d.campaignId, c);
  }
  return [...by.values()]
    .map((c) => ({ ...c, name: c.name || c.id, spend: round(c.spend, 2), cpa: ratio(c.spend, c.purchases, 2) }))
    .filter((c) => c.spend > 0)
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/**
 * Las reglas v1, todas por código. Orden de salida = prioridad de plantilla: (1) por gasto, (4),
 * (2) por veces sobre la cuenta, (3).
 */
export function analyze(adDaysIn: unknown[], ordersIn: unknown[], params: AnalyzeParams): Analysis {
  const t: Thresholds = { ...DEFAULT_THRESHOLDS, ...params.thresholds };
  const range = { ...params.range };
  const prev = previousRange(range);
  const adDays = adDaysIn.filter((d) => validAdDay(d as AdDay)) as AdDay[];
  const orders = ordersIn.filter((o) => validOrder(o as Order)) as Order[];
  const ignored = { adDays: adDaysIn.length - adDays.length, orders: ordersIn.length - orders.length };

  const now = adDays.filter((d) => inRange(d.date, range));
  const before = adDays.filter((d) => inRange(d.date, prev));
  const currency = now[0]?.currency ?? before[0]?.currency ?? "";
  const camps = campaignsIn(now);
  const spend = round(camps.reduce((s, c) => s + c.spend, 0), 2);
  const purchases = camps.reduce((s, c) => s + c.purchases, 0);
  const accountCpa = ratio(spend, purchases, 2);

  const ev = (label: string, value: number, unit: string, source: Evidence["source"] = "meta", window = range): Evidence => ({
    label,
    value,
    unit,
    source,
    window: { ...window },
  });
  const accountCpaEv = () => ev("Costo por compra de la cuenta", accountCpa!, currency);

  // (1) Gasto sin compras sobre el mínimo.
  const r1: Finding[] = camps
    .filter((c) => c.purchases === 0 && c.spend >= Math.max(t.minSpend, (accountCpa ?? 0) * t.minSpendCpaMultiple))
    .sort((a, b) => b.spend - a.spend)
    .map((c) => ({
      rule: "spend-without-purchases",
      subject: c.id,
      subjectName: c.name,
      evidence: [
        ev(`Gasto de «${c.name}»`, c.spend, currency),
        ev(`Compras de «${c.name}»`, 0, "compras"),
        ...(accountCpa === null ? [] : [accountCpaEv()]),
      ],
    }));

  const comparable = camps.length >= 2 && accountCpa !== null;

  // (2) Costo por compra mayor a `cpaMultiple` veces el de la cuenta.
  const r2: Finding[] = !comparable
    ? []
    : camps
        .filter((c) => c.cpa !== null && c.cpa > t.cpaMultiple * accountCpa!)
        .map((c) => ({ c, times: round(c.cpa! / accountCpa!, 2) }))
        .sort((a, b) => b.times - a.times)
        .map(({ c, times }) => ({
          rule: "cpa-above-account",
          subject: c.id,
          subjectName: c.name,
          evidence: [
            ev(`Costo por compra de «${c.name}»`, c.cpa!, currency),
            accountCpaEv(),
            ev(`Costo por compra de «${c.name}» frente al de la cuenta`, times, "x"),
            ev(`Gasto de «${c.name}»`, c.spend, currency),
            ev(`Compras de «${c.name}»`, c.purchases, "compras"),
          ],
        }));

  // (3) La de mejor costo por compra, si es mejor que la cuenta y su gasto es bajo.
  const r3: Finding[] = [];
  if (comparable) {
    const best = camps
      .filter((c) => c.purchases >= t.minPurchasesForBest)
      .sort((a, b) => a.cpa! - b.cpa! || b.purchases - a.purchases || (a.id < b.id ? -1 : 1))[0];
    const share = best ? round((best.spend / spend) * 100, 1) : 0;
    if (best && best.cpa! < accountCpa! && share <= t.lowSpendSharePct) {
      r3.push({
        rule: "scale-best-cpa",
        subject: best.id,
        subjectName: best.name,
        evidence: [
          ev(`Costo por compra de «${best.name}»`, best.cpa!, currency),
          accountCpaEv(),
          ev(`Participación de «${best.name}» en el gasto de la cuenta`, share, "%"),
          ev(`Gasto de «${best.name}»`, best.spend, currency),
          ev(`Compras de «${best.name}»`, best.purchases, "compras"),
        ],
      });
    }
  }

  // (4) Caída de compras de la cuenta contra el período anterior.
  const r4: Finding[] = [];
  const prevPurchases = before.reduce((s, d) => s + d.purchases, 0);
  if (prevPurchases >= t.minPreviousPurchases && prevPurchases > 0) {
    const change = round(((purchases - prevPurchases) / prevPurchases) * 100, 1);
    if (-change > t.dropPct) {
      const paid = (r: DateRange) => orders.filter((o) => o.status === "paid" && inRange(o.createdAt.slice(0, 10), r)).length;
      const anyOrders = orders.some((o) => inRange(o.createdAt.slice(0, 10), range) || inRange(o.createdAt.slice(0, 10), prev));
      r4.push({
        rule: "purchases-drop",
        subject: "account",
        subjectName: "la cuenta",
        evidence: [
          ev("Compras atribuidas a anuncios", purchases, "compras"),
          ev("Compras atribuidas a anuncios, período anterior", prevPurchases, "compras", "meta", prev),
          ev("Variación de compras atribuidas", change, "%"),
          ...(anyOrders
            ? [
                ev("Pedidos cobrados en la tienda", paid(range), "pedidos", "tiendanube"),
                ev("Pedidos cobrados en la tienda, período anterior", paid(prev), "pedidos", "tiendanube", prev),
              ]
            : []),
        ],
      });
    }
  }

  return { range, previousRange: prev, currency, findings: [...r1, ...r4, ...r2, ...r3], ignored };
}
