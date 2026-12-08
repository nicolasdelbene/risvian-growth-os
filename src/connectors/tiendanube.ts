import type { Order, OrderStatus } from "../types.ts";
import { HttpError } from "./http.ts";

interface RawOrder {
  id: number | string;
  created_at: string;
  status?: string;
  payment_status?: string;
  total: string | number;
  currency: string;
}

function toStatus(raw: RawOrder): OrderStatus {
  if (raw.status === "cancelled" || raw.payment_status === "voided") return "cancelled";
  if (raw.payment_status === "paid") return "paid";
  return "pending";
}

export function normalizeOrders(raw: unknown): Order[] {
  if (!Array.isArray(raw)) return [];
  return (raw as RawOrder[]).map((o) => ({
    id: String(o.id),
    createdAt: o.created_at,
    status: toStatus(o),
    total: Number(o.total),
    currency: o.currency,
  }));
}

/** `to` es una fecha (YYYY-MM-DD): el rango incluye ese día entero. Un valor con hora se respeta. */
function endOfDay(to: string): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(to) ? `${to}T23:59:59` : to;
}

export async function fetchOrders(args: {
  storeId: string;
  token: string;
  from: string;
  to: string;
  fetch?: typeof fetch;
}): Promise<Order[]> {
  const f = args.fetch ?? fetch;
  const out: Order[] = [];
  for (let page = 1; ; page++) {
    const url =
      `https://api.tiendanube.com/v1/${encodeURIComponent(args.storeId)}/orders` +
      `?created_at_min=${encodeURIComponent(args.from)}&created_at_max=${encodeURIComponent(endOfDay(args.to))}` +
      `&per_page=200&page=${page}`;
    const res = await f(url, {
      headers: { Authentication: `bearer ${args.token}`, "User-Agent": "risvian-growth-os" },
    });
    if (res.status === 404) break; // Tiendanube responde 404 pasada la última página
    if (!res.ok) throw new HttpError(`Tiendanube respondió ${res.status}`, res.status);
    const batch = normalizeOrders(await res.json());
    out.push(...batch);
    if (batch.length < 200) break;
  }
  return out;
}
