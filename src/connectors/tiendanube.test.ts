import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeOrders } from "./tiendanube.ts";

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
