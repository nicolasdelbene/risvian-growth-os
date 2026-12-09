// Servidor local del API con una marca sintética en memoria, para probar el panel sin base ni red.
// Uso: node --experimental-strip-types workers/api/scripts/dev-server.ts [puerto] [origen-del-panel]
// Token de la marca demo: DEMO_TOKEN (sintético, solo sirve contra este servidor).
import { createServer } from "node:http";
import { memoryRepository } from "../../../src/repo/memory.ts";
import type { AdDay, Order } from "../../../src/types.ts";
import { memoryAccessStore, memoryMemberStore, type Jwk } from "../src/auth.ts";
import type { AuthGateway } from "../src/gotrue.ts";
import { handle, type Deps } from "../src/index.ts";
import { memoryApiRepository } from "../src/repo.ts";
import { runAgents } from "../../daily/src/agents.ts";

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
    const purchases = dry ? 0 : Math.max(1, Math.round(spend / c.cpa));
    // Spec 021: valor atribuido sintético, para ver el retorno por campaña en local.
    adDays.push({ date: d, campaignId: c.id, campaignName: c.name, spend, purchases, purchaseValue: purchases * Math.round(34000 * wave), currency: "ARS" });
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
// Spec 020: las recomendaciones salen de correr los dos agentes reales sobre la marca sintética (plantilla, sin IA).
await runAgents({ brandId: BRAND, repo: core, today: "2026-12-09", nowIso: `${END}T11:00:00Z`, run: { ads: true, store: true } });
const access = memoryAccessStore();
await access.add(BRAND, DEMO_TOKEN);

// Ingreso por email (spec 011) sin Supabase: el "email" es una línea en esta consola con el enlace, y la
// sesión es un JWT ES256 firmado con una clave generada al arrancar. Email invitado: DEMO_EMAIL.
export const DEMO_EMAIL = "demo@ejemplo.test";
const members = memoryMemberStore();
members.invite(DEMO_EMAIL, BRAND, "admin");
const pair = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
const jwk = { ...((await crypto.subtle.exportKey("jwk", pair.publicKey)) as Jwk), kid: "dev", alg: "ES256" };
const b64 = (x: unknown) => Buffer.from(typeof x === "string" ? x : JSON.stringify(x)).toString("base64url");
const pending = new Map<string, string>();
const users = new Map<string, string>();
async function issue(email: string) {
  const sub = users.get(email) ?? crypto.randomUUID();
  users.set(email, sub);
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const head = `${b64({ alg: "ES256", typ: "JWT", kid: "dev" })}.${b64({ sub, email, aud: "authenticated", exp })}`;
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, pair.privateKey, new TextEncoder().encode(head));
  return { accessToken: `${head}.${Buffer.from(sig).toString("base64url")}`, refreshToken: `dev-${email}`, expiresAt: exp, email };
}
const gateway: AuthGateway = {
  async sendLink(email) {
    const code = crypto.randomUUID();
    pending.set(code, email);
    console.log(`Enlace para ${email}: ${ORIGIN}/?code=${code}`);
  },
  async exchange(code) {
    const email = pending.get(code);
    pending.delete(code);
    return email ? issue(email) : "vencido";
  },
  async refresh(rt) {
    return rt.startsWith("dev-") ? issue(rt.slice(4)) : "vencido";
  },
  async logout() {},
};
const deps: Deps = {
  access,
  repo: memoryApiRepository(core, { [BRAND]: "Marca demo sintética" }),
  allowedOrigin: ORIGIN,
  login: { jwks: { get: async () => ({ keys: [jwk] }) }, members, gateway, now: () => Date.now() },
};

createServer(async (req, res) => {
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (typeof v === "string") headers.set(k, v);
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const body = req.method === "POST" ? Buffer.concat(chunks) : undefined;
  const out = await handle(new Request(`http://localhost:${PORT}${req.url}`, { method: req.method, headers, body }), deps);
  res.writeHead(out.status, Object.fromEntries(out.headers));
  res.end(Buffer.from(await out.arrayBuffer()));
}).listen(PORT, () => console.log(`API sintética en http://localhost:${PORT} · origen permitido ${ORIGIN} · token ${DEMO_TOKEN} · email invitado ${DEMO_EMAIL}`));
