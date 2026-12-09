// Datos sintéticos: dos marcas inventadas. Sin red: repositorio en memoria y fetch falso.
// El nombre de cada test empieza con el criterio de la spec 010 que prueba (C2, C3, C4, C6, C9).
import assert from "node:assert/strict";
import { test } from "node:test";
import { memoryRepository } from "../../../src/repo/memory.ts";
import type { AdDay, Order } from "../../../src/types.ts";
import type { DashboardData } from "../../../web/src/data/contract.ts";
import { authenticate, hashToken, memoryAccessStore } from "./auth.ts";
import { alertsFor, buildDashboard, noticesFor, severityFor } from "./dashboard.ts";
import { handle, type Deps } from "./index.ts";
import { memoryApiRepository, supabaseAccessStore, type ApiRepository } from "./repo.ts";

const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
const TOKEN_A = "token-sintetico-marca-a-0001";
const TOKEN_B = "token-sintetico-marca-b-0002";
const ORIGIN = "https://panel.ejemplo.test";
const RANGE = { from: "2026-12-01", to: "2026-12-07" };

const order = (id: string, day: string, total: number, status: Order["status"] = "paid"): Order => ({
  id,
  createdAt: `${day}T12:00:00-03:00`,
  status,
  total,
  currency: "ARS",
});
const ad = (date: string, campaignId: string, spend: number, purchases: number): AdDay => ({
  date,
  campaignId,
  campaignName: `Campaña ${campaignId}`,
  spend,
  purchases,
  currency: "ARS",
});

async function setup() {
  const core = memoryRepository();
  await core.upsertOrders(A, [
    order("a1", "2026-12-02", 100000),
    order("a2", "2026-12-05", 50000),
    order("a3", "2026-12-03", 30000, "pending"),
    order("a4", "2026-12-04", 999, "cancelled"),
    order("a0", "2026-11-25", 120000),
  ]);
  await core.upsertAdDays(A, [
    ad("2026-12-02", "c1", 20000, 3),
    ad("2026-12-05", "c1", 10000, 2),
    ad("2026-11-25", "c1", 40000, 4),
  ]);
  await core.saveAlerts(A, [
    { id: "al-a", kind: "spend-without-purchases", body: "Ojo, hay plata saliendo sin ventas:\n- \"Campaña c2\": gastó 5000 ARS", createdAt: "2026-12-05T11:05:00.000Z" },
  ]);
  await core.upsertOrders(B, [order("b1", "2026-12-03", 777777)]);
  await core.upsertAdDays(B, [ad("2026-12-03", "z9", 11111, 1)]);
  await core.saveAlerts(B, [{ id: "al-b", kind: "spend-without-purchases", body: "Marca B: aviso", createdAt: "2026-12-04T11:00:00.000Z" }]);

  const repo = memoryApiRepository(core, { [A]: "Marca A sintética", [B]: "Marca B sintética" });
  const calls = { n: 0 };
  const spied: ApiRepository = {
    listOrders: (b) => (calls.n++, repo.listOrders(b)),
    listAdDays: (b) => (calls.n++, repo.listAdDays(b)),
    listAlerts: (b) => (calls.n++, repo.listAlerts(b)),
    listRecommendations: (b) => (calls.n++, repo.listRecommendations(b)),
    decideRecommendation: (b, id, st) => repo.decideRecommendation(b, id, st),
    listReports: (b) => (calls.n++, repo.listReports(b)),
    getBrand: (b) => (calls.n++, repo.getBrand(b)),
  };
  const access = memoryAccessStore();
  await access.add(A, TOKEN_A);
  await access.add(B, TOKEN_B);
  const deps: Deps = { access, repo: spied, allowedOrigin: ORIGIN };
  return { deps, access, calls, core };
}

const get = (path: string, headers: Record<string, string> = {}) =>
  new Request(`https://api.ejemplo.test${path}`, { headers });
const dash = `/api/dashboard?from=${RANGE.from}&to=${RANGE.to}`;

test("C2 authenticate acepta el token válido y rechaza inválido, revocado y sin cabecera", async () => {
  const { access } = await setup();
  const auth = (h?: string) => authenticate(get("/", h ? { Authorization: h } : {}), access);
  assert.deepEqual(await auth(`Bearer ${TOKEN_A}`), { brandId: A });
  assert.equal(await auth("Bearer token-que-no-existe-000"), null);
  assert.equal(await auth(TOKEN_A), null);
  assert.equal(await auth(), null);
  await access.revoke(TOKEN_A, "2026-12-08T00:00:00Z");
  assert.equal(await auth(`Bearer ${TOKEN_A}`), null);
});

test("C2 la base guarda solo el hash SHA-256 del token", async () => {
  const { access } = await setup();
  assert.equal(await hashToken("abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  const rows = access.rows();
  assert.equal(rows.length, 2);
  for (const r of rows) assert.match(r.tokenHash, /^[0-9a-f]{64}$/);
  const dump = JSON.stringify(rows);
  assert.ok(!dump.includes(TOKEN_A) && !dump.includes(TOKEN_B));
  assert.equal(rows.find((r) => r.brandId === A)?.tokenHash, await hashToken(TOKEN_A));
});

test("C2 el acceso a Supabase consulta por hash, nunca por el token", async () => {
  const urls: string[] = [];
  const store = supabaseAccessStore({
    url: "https://proyecto.ejemplo.test",
    key: "clave-de-servicio-sintetica",
    fetch: (async (u: string) => {
      urls.push(String(u));
      return new Response(JSON.stringify([{ brand_id: A, revoked_at: null }]), { status: 200 });
    }) as typeof fetch,
  });
  const ok = await authenticate(get("/", { Authorization: `Bearer ${TOKEN_A}` }), store);
  assert.deepEqual(ok, { brandId: A });
  assert.equal(urls.length, 1);
  assert.ok(urls[0].includes(`token_hash=eq.${await hashToken(TOKEN_A)}`));
  assert.ok(!urls[0].includes(TOKEN_A));
});

test("C3 con dos marcas, el token de A nunca devuelve datos de B", async () => {
  const { deps } = await setup();
  const resA = await handle(get(`${dash}&brand=${B}&brand_id=${B}`, { Authorization: `Bearer ${TOKEN_A}` }), deps);
  assert.equal(resA.status, 200);
  const text = await resA.text();
  const a = JSON.parse(text) as DashboardData;
  assert.equal(a.brand.id, A);
  assert.equal(a.kpis.find((k) => k.id === "sales")?.value, 150000);
  assert.ok(!text.includes("777777") && !text.includes("11111") && !text.includes("Marca B") && !text.includes(B));
  assert.deepEqual(a.notices.map((n) => n.id), ["al-a"]);

  const b = (await (await handle(get(dash, { Authorization: `Bearer ${TOKEN_B}` }), deps)).json()) as DashboardData;
  assert.equal(b.brand.id, B);
  assert.equal(b.kpis.find((k) => k.id === "sales")?.value, 777777);
  assert.deepEqual(b.notices.map((n) => n.id), ["al-b"]);
});

test("C4 buildDashboard da los KPIs exactos y sus variaciones contra el período anterior", async () => {
  const { deps } = await setup();
  const d = (await buildDashboard(deps.repo, A, RANGE))!;
  const k = Object.fromEntries(d.kpis.map((x) => [x.id, { value: x.value, deltaPct: x.deltaPct }]));
  assert.deepEqual(k, {
    sales: { value: 150000, deltaPct: 25 },
    adSpend: { value: 30000, deltaPct: -25 },
    efficiency: { value: 5, deltaPct: 66.7 },
    cpa: { value: 6000, deltaPct: -40 },
  });
  assert.equal(d.daily.length, 7);
  assert.deepEqual(d.daily.find((x) => x.date === "2026-12-02"), { date: "2026-12-02", sales: 100000, spend: 20000 });
  assert.deepEqual(d.daily.find((x) => x.date === "2026-12-03"), { date: "2026-12-03", sales: 0, spend: 0 });
});

test("C4 null ante divisor cero: sin gasto, sin compras o sin período anterior", async () => {
  const core = memoryRepository();
  await core.upsertOrders(A, [order("x1", "2026-12-02", 40000)]);
  await core.upsertAdDays(A, [ad("2026-12-02", "c1", 0, 0)]);
  const repo = memoryApiRepository(core, { [A]: "Marca A sintética" });
  const d = (await buildDashboard(repo, A, RANGE))!;
  const k = Object.fromEntries(d.kpis.map((x) => [x.id, { value: x.value, deltaPct: x.deltaPct }]));
  assert.deepEqual(k, {
    sales: { value: 40000, deltaPct: null },
    adSpend: { value: 0, deltaPct: null },
    efficiency: { value: null, deltaPct: null },
    cpa: { value: null, deltaPct: null },
  });
});

test("alertas reales: la regla del núcleo por día, agrupada en episodios con su estado", () => {
  const rows = [
    ...["2026-12-01", "2026-12-02", "2026-12-03"].map((d) => ad(d, "c1", 3000, 1)),
    ...["2026-12-04", "2026-12-05", "2026-12-06", "2026-12-07"].map((d) => ad(d, "c2", 5000, 0)),
    ...["2026-12-04", "2026-12-05", "2026-12-06", "2026-12-07"].map((d) => ad(d, "c1", 3000, 1)),
  ];
  const alerts = alertsFor(rows, RANGE);
  assert.equal(alerts.length, 1);
  assert.deepEqual(alerts[0], {
    id: "c2:2026-12-04",
    campaign: "Campaña c2",
    spend: 20000,
    currency: "ARS",
    days: 4,
    severity: "alta",
    date: "2026-12-04",
    status: "activa",
    action: "Pausala hoy o cambiá el anuncio: 4 días sin una sola compra.",
  });
  // Si el último día vende, el episodio queda resuelto.
  const resolved = alertsFor([...rows.filter((r) => !(r.campaignId === "c2" && r.date === "2026-12-07")), ad("2026-12-07", "c2", 5000, 2)], RANGE);
  assert.equal(resolved[0].status, "resuelta");
  assert.equal(resolved[0].days, 3);
  assert.equal(resolved[0].severity, "alta"); // 15.000 de 33.000 de la ventana
});

test("alertas reales: la severidad sale de la parte del gasto de la ventana", () => {
  assert.equal(severityFor(0.25), "alta");
  assert.equal(severityFor(0.249), "media");
  assert.equal(severityFor(0.1), "media");
  assert.equal(severityFor(0.099), "baja");
});

test("avisos reales: hora de Argentina, primera línea como título, solo los del período", () => {
  const n = noticesFor(
    [
      { id: "x", kind: "k", body: "Título\nDetalle uno\nDetalle dos", createdAt: "2026-12-05T11:05:00.000Z" },
      { id: "fuera", kind: "k", body: "Viejo", createdAt: "2026-11-01T11:05:00.000Z" },
    ],
    RANGE,
  );
  assert.deepEqual(n, [{ id: "x", sentAt: "2026-12-05T08:05", title: "Título", summary: "Detalle uno Detalle dos", alertId: "x" }]);
  assert.ok(!("channel" in n[0]));
});

test("C5 en modo API nada viaja marcado source example (spec 021): lo que no se mide va vacío o es catálogo", async () => {
  const { deps } = await setup();
  const d = (await buildDashboard(deps.repo, A, RANGE))!;
  assert.ok(!JSON.stringify(d).includes('"example"'));
  assert.equal(d.priority, null);
  assert.ok(d.modules.length > 0 && d.modules.filter((m) => m.status === "activo").every((m) => ["paid-growth", "store-conversion"].includes(m.id)));
  for (const a of d.agents.filter((x) => x.status !== "activo")) {
    assert.deepEqual([a.did, a.recommendations, a.lastRunAt], [[], [], undefined]);
  }
  assert.deepEqual(d.storeConversion.funnel, []);
});

test("C6 sin token válido responde 401 sin consultar el repositorio", async () => {
  const { deps, calls } = await setup();
  let accessCalls = 0;
  const spyAccess = { findByHash: (h: string) => (accessCalls++, deps.access.findByHash(h)) };
  const d2 = { ...deps, access: spyAccess };
  for (const headers of [{}, { Authorization: "Bearer token-que-no-existe-000" }, { Authorization: "Basic abc" }]) {
    const res = await handle(get(dash, headers), d2);
    assert.equal(res.status, 401);
    assert.deepEqual(await res.json(), { error: "acceso inválido" });
  }
  assert.equal(calls.n, 0);
  assert.equal(accessCalls, 1); // solo el token con forma válida llega a buscar su hash
  const ok = await handle(get(dash, { Authorization: `Bearer ${TOKEN_A}` }), d2);
  assert.equal(ok.status, 200);
  assert.ok(calls.n > 0);
});

test("C9 CORS: solo el origen configurado recibe Access-Control-Allow-Origin", async () => {
  const { deps } = await setup();
  const auth = { Authorization: `Bearer ${TOKEN_A}` };
  const allowed = await handle(get(dash, { ...auth, Origin: ORIGIN }), deps);
  assert.equal(allowed.headers.get("Access-Control-Allow-Origin"), ORIGIN);
  const other = await handle(get(dash, { ...auth, Origin: "https://otro.ejemplo.test" }), deps);
  assert.equal(other.headers.get("Access-Control-Allow-Origin"), null);
  const none = await handle(get(dash, auth), deps);
  assert.equal(none.headers.get("Access-Control-Allow-Origin"), null);
  const pre = (o: string) =>
    handle(new Request(`https://api.ejemplo.test${dash}`, { method: "OPTIONS", headers: { Origin: o } }), deps);
  const preOk = await pre(ORIGIN);
  assert.equal(preOk.status, 204);
  assert.equal(preOk.headers.get("Access-Control-Allow-Origin"), ORIGIN);
  assert.match(preOk.headers.get("Access-Control-Allow-Headers") ?? "", /Authorization/);
  const preBad = await pre("https://otro.ejemplo.test");
  assert.equal(preBad.status, 403);
  assert.equal(preBad.headers.get("Access-Control-Allow-Origin"), null);
  const unauthorized = await handle(get(dash, { Origin: ORIGIN }), deps);
  assert.equal(unauthorized.status, 401);
  assert.equal(unauthorized.headers.get("Access-Control-Allow-Origin"), ORIGIN);
});

test("health, período inválido y errores del repositorio sin detalles", async () => {
  const { deps } = await setup();
  const auth = { Authorization: `Bearer ${TOKEN_A}` };
  assert.deepEqual(await (await handle(get("/health"), deps)).json(), { ok: true });
  for (const q of ["", "?from=2026-12-07&to=2026-12-01", "?from=2026-13-01&to=2026-13-02", "?from=2025-01-01&to=2026-12-01"]) {
    assert.equal((await handle(get(`/api/dashboard${q}`, auth), deps)).status, 400);
  }
  const broken: Deps = { ...deps, repo: { ...deps.repo, listOrders: async () => { throw new Error("detalle interno con clave"); } } };
  const res = await handle(get(dash, auth), broken);
  assert.equal(res.status, 502);
  assert.ok(!(await res.text()).includes("clave"));
});
