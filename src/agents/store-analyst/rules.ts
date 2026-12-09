import type { Order } from "../../types.ts";
import { previousRange, type DateRange } from "../../report/facts.ts";
import { storeEvidence, type Evidence } from "./evidence.ts";

export type RuleId = "pending-rate" | "ticket-drop" | "paid-orders-drop" | "stale-pending-orders";

/** Umbrales de las reglas v1. Los valores por defecto y su porqué están en `decisions.md`. */
export interface Thresholds {
  /** Regla 1: pedidos pendientes sobre el total de la ventana, mayor a este porcentaje. */
  pendingRatePct: number;
  /** Regla 1: pedidos mínimos en la ventana para que la tasa cuente. */
  minOrdersForRate: number;
  /** Regla 2: caída del ticket promedio de pedidos cobrados mayor a este porcentaje. */
  ticketDropPct: number;
  /** Regla 3: caída de pedidos cobrados mayor a este porcentaje. */
  paidDropPct: number;
  /** Reglas 2 y 3: pedidos cobrados mínimos del período anterior (y, en la 2, también de la ventana). */
  minPaidOrders: number;
  /** Regla 4: un pedido pendiente entra en la lista si tiene más de esta cantidad de días. */
  staleDays: number;
}

export const DEFAULT_THRESHOLDS: Thresholds = {
  pendingRatePct: 25,
  minOrdersForRate: 10,
  ticketDropPct: 15,
  paidDropPct: 30,
  minPaidOrders: 5,
  staleDays: 3,
};

export interface AnalyzeParams {
  /** Ventana analizada, días inclusivos `YYYY-MM-DD`. El período anterior es el de igual largo previo. */
  range: DateRange;
  thresholds?: Partial<Thresholds>;
}

/** Un pedido para seguir: solo id, día, antigüedad y total. Nunca datos del cliente. Nunca va al prompt. */
export interface FollowUp {
  orderId: string;
  day: string;
  ageDays: number;
  total: number;
}

/** Un hallazgo: qué regla, sobre qué (`store`) y su evidencia. Sin texto. */
export interface Finding {
  rule: RuleId;
  subject: string;
  subjectName: string;
  evidence: Evidence[];
  /** Solo la regla 4: los pedidos a seguir, del más viejo al más nuevo. */
  followUp?: FollowUp[];
}

export interface Analysis {
  range: DateRange;
  previousRange: DateRange;
  currency: string;
  findings: Finding[];
  /** Pedidos descartados por datos incompletos o inválidos. */
  ignored: { orders: number };
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86400000;
const STATUSES = new Set(["paid", "pending", "cancelled"]);
const round = (n: number, d: number) => Math.round(n * 10 ** d) / 10 ** d;
const dayOf = (o: Order) => o.createdAt.slice(0, 10);
const inRange = (day: string, r: DateRange) => day >= r.from && day <= r.to;
const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
const sum = (os: Order[]) => round(os.reduce((s, o) => s + o.total, 0), 2);

/** Un pedido sirve si tiene id, fecha, estado conocido, total numérico no negativo y moneda. */
export function validOrder(o: Partial<Order> | null | undefined): o is Order {
  return (
    !!o &&
    typeof o.id === "string" &&
    o.id !== "" &&
    typeof o.createdAt === "string" &&
    DAY.test(o.createdAt.slice(0, 10)) &&
    !Number.isNaN(Date.parse(`${o.createdAt.slice(0, 10)}T00:00:00Z`)) &&
    typeof o.status === "string" &&
    STATUSES.has(o.status) &&
    typeof o.total === "number" &&
    Number.isFinite(o.total) &&
    o.total >= 0 &&
    typeof o.currency === "string" &&
    o.currency !== ""
  );
}

/**
 * Las reglas v1, todas por código y solo sobre pedidos. Orden de salida = prioridad de plantilla:
 * (3) caída de cobrados, (1) tasa de pendientes, (4) pendientes viejos, (2) caída del ticket.
 */
export function analyze(ordersIn: unknown[], params: AnalyzeParams): Analysis {
  const t: Thresholds = { ...DEFAULT_THRESHOLDS, ...params.thresholds };
  const range = { ...params.range };
  const prev = previousRange(range);
  const orders = ordersIn.filter((o) => validOrder(o as Order)) as Order[];
  const ignored = { orders: ordersIn.length - orders.length };

  const now = orders.filter((o) => inRange(dayOf(o), range));
  const before = orders.filter((o) => inRange(dayOf(o), prev));
  const currency = now[0]?.currency ?? before[0]?.currency ?? "";
  const paidNow = now.filter((o) => o.status === "paid");
  const paidBefore = before.filter((o) => o.status === "paid");
  const ev = (label: string, value: number, unit: string, window: DateRange = range) => storeEvidence(label, value, unit, window);
  const store = { subject: "store", subjectName: "la tienda" };

  // (1) Tasa de pedidos pendientes sobre el total de la ventana.
  const r1: Finding[] = [];
  const pendingNow = now.filter((o) => o.status === "pending");
  if (now.length >= t.minOrdersForRate && now.length > 0) {
    const rate = round((pendingNow.length / now.length) * 100, 1);
    if (rate > t.pendingRatePct) {
      r1.push({
        rule: "pending-rate",
        ...store,
        evidence: [
          ev("Pedidos pendientes de pago", pendingNow.length, "pedidos"),
          ev("Pedidos totales", now.length, "pedidos"),
          ev("Pedidos pendientes sobre el total", rate, "%"),
          ev("Monto de los pedidos pendientes", sum(pendingNow), currency),
        ],
      });
    }
  }

  // (2) Caída del ticket promedio de pedidos cobrados.
  const r2: Finding[] = [];
  if (paidNow.length >= t.minPaidOrders && paidBefore.length >= t.minPaidOrders) {
    const ticketNow = round(sum(paidNow) / paidNow.length, 2);
    const ticketBefore = round(sum(paidBefore) / paidBefore.length, 2);
    const change = ticketBefore === 0 ? null : round(((ticketNow - ticketBefore) / ticketBefore) * 100, 1);
    if (change !== null && -change > t.ticketDropPct) {
      r2.push({
        rule: "ticket-drop",
        ...store,
        evidence: [
          ev("Ticket promedio de pedidos cobrados", ticketNow, currency),
          ev("Ticket promedio de pedidos cobrados, período anterior", ticketBefore, currency, prev),
          ev("Variación del ticket promedio", change, "%"),
          ev("Pedidos cobrados", paidNow.length, "pedidos"),
          ev("Pedidos cobrados, período anterior", paidBefore.length, "pedidos", prev),
        ],
      });
    }
  }

  // (3) Caída de pedidos cobrados.
  const r3: Finding[] = [];
  if (paidBefore.length >= t.minPaidOrders && paidBefore.length > 0) {
    const change = round(((paidNow.length - paidBefore.length) / paidBefore.length) * 100, 1);
    if (-change > t.paidDropPct) {
      r3.push({
        rule: "paid-orders-drop",
        ...store,
        evidence: [
          ev("Pedidos cobrados", paidNow.length, "pedidos"),
          ev("Pedidos cobrados, período anterior", paidBefore.length, "pedidos", prev),
          ev("Variación de pedidos cobrados", change, "%"),
          ev("Ventas cobradas", sum(paidNow), currency),
          ev("Ventas cobradas, período anterior", sum(paidBefore), currency, prev),
        ],
      });
    }
  }

  // (4) Pedidos pendientes con más de `staleDays` días al cierre de la ventana.
  const r4: Finding[] = [];
  const stale = orders
    .filter((o) => o.status === "pending" && dayOf(o) <= range.to)
    .map((o) => ({ orderId: o.id, day: dayOf(o), ageDays: daysBetween(dayOf(o), range.to), total: round(o.total, 2) }))
    .filter((f) => f.ageDays > t.staleDays)
    .sort((a, b) => b.ageDays - a.ageDays || (a.orderId < b.orderId ? -1 : a.orderId > b.orderId ? 1 : 0));
  if (stale.length > 0) {
    const win = { from: stale[0].day, to: range.to };
    r4.push({
      rule: "stale-pending-orders",
      ...store,
      evidence: [
        ev("Pedidos pendientes para seguir", stale.length, "pedidos", win),
        ev("Monto de los pedidos pendientes para seguir", round(stale.reduce((s, f) => s + f.total, 0), 2), currency, win),
        ev("Antigüedad del pedido pendiente más viejo", stale[0].ageDays, "días", win),
      ],
      followUp: stale,
    });
  }

  return { range, previousRange: prev, currency, findings: [...r3, ...r1, ...r4, ...r2], ignored };
}
