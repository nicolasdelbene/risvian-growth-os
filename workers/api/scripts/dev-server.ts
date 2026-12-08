// Servidor local del API con una marca sintética en memoria, para probar el panel sin base ni red.
// Uso: node --experimental-strip-types workers/api/scripts/dev-server.ts [puerto] [origen-del-panel]
// Token de la marca demo: DEMO_TOKEN (sintético, solo sirve contra este servidor).
import { createServer } from "node:http";
import { memoryRepository } from "../../../src/repo/memory.ts";
import type { AdDay, Order } from "../../../src/types.ts";
import { memoryAccessStore } from "../src/auth.ts";
import { handle } from "../src/index.ts";
import { memoryApiRepository } from "../src/repo.ts";

export const DEMO_TOKEN = "demo-token-sintetico-local-0001";
const PORT = Number(process.argv[2] ?? 8787);
const ORIGIN = process.argv[3] ?? "http://localhost:5199";
const BRAND = "00000000-0000-4000-8000-0000000000d0";
const END = "2026-12-08";
const DAYS = 75;

const day = (i: number) => new Date(Date.parse(`${END}T00:00:00Z`) - (DAYS - 1 - i) * 86_400_000).toISOString().slice(0, 10);
const orders: Order[] = [];
const adDays: AdDay[] = [];
const CAMPAIGNS = [
  { id: "c-cat", name: "Catálogo · más vendidos", base: 26000, cpa: 9000 },
  { id: "c-rem", name: "Remarketing · carrito", base: 12000, cpa: 14000, dry: [DAYS - 9, DAYS - 1] },
  { id: "c-pro", name: "Prospección · reels", base: 15000, cpa: 21000, dry: [DAYS - 40, DAYS - 31] },
];
for (let i = 0; i < DAYS; i++) {
  const d = day(i);
  const wave = 1 + Math.sin(i / 3.2) * 0.18;
  const n = 5 + Math.round(Math.abs(Math.sin(i * 1.3)) * 6);
  for (let k = 0; k < n; k++) {
    const status = k % 9 === 8 ? "pending" : k % 13 === 12 ? "cancelled" : "paid";
    orders.push({ id: `o-${i}-${k}`, createdAt: `${d}T${String(9 + k).padStart(2, "0")}:15:00-03:00`, status, total: Math.round(34000 * wave + k * 1700), currency: "ARS" });
  }
  for (const c of CAMPAIGNS) {
    const spend = Math.round((c.base * wave) / 100) * 100;
    const dry = c.dry && i >= c.dry[0] && i <= c.dry[1];
    adDays.push({ date: d, campaignId: c.id, campaignName: c.name, spend, purchases: dry ? 0 : Math.max(1, Math.round(spend / c.cpa)), currency: "ARS" });
  }
}

const core = memoryRepository();
await core.upsertOrders(BRAND, orders);
await core.upsertAdDays(BRAND, adDays);
await core.saveAlerts(BRAND, [
  { id: "aviso-3", kind: "spend-without-purchases", body: "Ojo, hay plata saliendo sin ventas:\n- \"Remarketing · carrito\" gastó sin traer ninguna compra.\nRevisala hoy: pausala o cambiá el anuncio.", createdAt: `${END}T11:05:00Z` },
  { id: "aviso-2", kind: "spend-without-purchases", body: "Ojo, hay plata saliendo sin ventas:\n- \"Remarketing · carrito\" gastó sin traer ninguna compra.", createdAt: `${day(DAYS - 3)}T11:04:00Z` },
  { id: "aviso-1", kind: "spend-without-purchases", body: "Ojo, hay plata saliendo sin ventas:\n- \"Prospección · reels\" gastó sin traer ninguna compra.", createdAt: `${day(DAYS - 34)}T11:06:00Z` },
]);
const access = memoryAccessStore();
await access.add(BRAND, DEMO_TOKEN);
const deps = { access, repo: memoryApiRepository(core, { [BRAND]: "Marca demo sintética" }), allowedOrigin: ORIGIN };

createServer(async (req, res) => {
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (typeof v === "string") headers.set(k, v);
  const out = await handle(new Request(`http://localhost:${PORT}${req.url}`, { method: req.method, headers }), deps);
  res.writeHead(out.status, Object.fromEntries(out.headers));
  res.end(Buffer.from(await out.arrayBuffer()));
}).listen(PORT, () => console.log(`API sintética en http://localhost:${PORT} · origen permitido ${ORIGIN} · token ${DEMO_TOKEN}`));
