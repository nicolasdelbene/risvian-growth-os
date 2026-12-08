import { test } from "node:test";
import assert from "node:assert/strict";
import { fetchOrders, normalizeOrders } from "./tiendanube.ts";

test("C5 fetchOrders arma created_at_max con la hora final del día e incluye el pedido del último día", async () => {
  const urls: string[] = [];
  const day = [{ id: 9, created_at: "2026-01-03T23:30:00-0300", status: "open", payment_status: "paid", total: "100.00", currency: "ARS" }];
  const fake = (async (url: string) => {
    urls.push(url);
    // el servidor devuelve el pedido solo si created_at_max cubre su hora
    const max = new URL(url).searchParams.get("created_at_max")!;
    return new Response(JSON.stringify(max.includes("T23:59:59") ? day : []), { status: 200 });
  }) as unknown as typeof fetch;
  const orders = await fetchOrders({ storeId: "1", token: "tok-sintetico", from: "2026-01-01", to: "2026-01-03", fetch: fake });
  const q = new URL(urls[0]).searchParams;
  assert.equal(q.get("created_at_min"), "2026-01-01");
  assert.equal(q.get("created_at_max"), "2026-01-03T23:59:59");
  assert.deepEqual(orders.map((o) => o.id), ["9"]);
});

const raw = [
  { id: 1, created_at: "2026-01-02T10:00:00-0300", status: "open", payment_status: "paid", total: "1500.50", currency: "ARS" },
  { id: 2, created_at: "2026-01-02T11:00:00-0300", status: "open", payment_status: "pending", total: "800.00", currency: "ARS" },
  { id: 3, created_at: "2026-01-03T09:00:00-0300", status: "cancelled", payment_status: "paid", total: "300.00", currency: "ARS" },
  { id: 4, created_at: "2026-01-03T09:30:00-0300", status: "open", payment_status: "voided", total: "200.00", currency: "ARS" },
];

test("normalizeOrders convierte el fixture a Order[]", () => {
  const orders = normalizeOrders(raw);
  assert.deepEqual(orders[0], {
    id: "1",
    createdAt: "2026-01-02T10:00:00-0300",
    status: "paid",
    total: 1500.5,
    currency: "ARS",
  });
});

test("los estados no cobrados no cuentan como paid", () => {
  const statuses = normalizeOrders(raw).map((o) => o.status);
  assert.deepEqual(statuses, ["paid", "pending", "cancelled", "cancelled"]);
});
