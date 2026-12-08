// Prueba descartable: ¿se pueden leer las órdenes de la tienda? Imprime solo agregados, nunca datos de clientes.
// Uso: node --env-file=.env scripts/spike/tn-check.mjs
const { TN_ACCESS_TOKEN: t, TN_STORE_ID: id } = process.env;
if (!t || !id) { console.error("Falta TN_ACCESS_TOKEN / TN_STORE_ID: corré tn-exchange.mjs primero"); process.exit(1); }
const H = { Authentication: `bearer ${t}`, "User-Agent": "Risvian Growth OS dev", "Content-Type": "application/json" };
const since = new Date(Date.now() - 30 * 864e5).toISOString();
let page = 1, orders = [];
for (;;) {
  const r = await fetch(`https://api.tiendanube.com/v1/${id}/orders?created_at_min=${since}&per_page=200&page=${page}`, { headers: H });
  if (r.status === 404) break;
  if (!r.ok) { console.error("Error", r.status, (await r.text()).slice(0, 200)); process.exit(1); }
  const b = await r.json(); orders.push(...b); if (b.length < 200) break; page++;
}
const paid = orders.filter((o) => o.payment_status === "paid");
const total = paid.reduce((s, o) => s + Number(o.total), 0);
console.log(`Órdenes últimos 30 días: ${orders.length} (cobradas ${paid.length}, por cobrar ${orders.filter((o) => o.payment_status === "pending").length}). Ventas cobradas: ${total.toFixed(2)}`);
