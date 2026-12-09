// Spec 020 · recomendaciones de los agentes en el API. Datos sintéticos de dos marcas; sin red: repositorio
// en memoria o PostgREST falso, claves generadas en cada corrida y reloj fijo. Cada test empieza con su criterio.
import assert from "node:assert/strict";
import { test } from "node:test";
import { memoryRepository } from "../../../src/repo/memory.ts";
import type { RecommendationRecord, Repository } from "../../../src/repo/repository.ts";
import { memoryAccessStore, memoryMemberStore, type Jwk } from "./auth.ts";
import { memoryAuthGateway } from "./gotrue.ts";
import { buildDashboard } from "./dashboard.ts";
import { handle, type Deps } from "./index.ts";
import { currentRecommendations } from "./recommendations.ts";
import { memoryApiRepository, supabaseApiRepository } from "./repo.ts";

const NOW = Date.parse("2026-12-09T15:00:00Z");
const A = "00000000-0000-4000-8000-0000000020aa";
const B = "00000000-0000-4000-8000-0000000020bb";
const USER_A = "11111111-1111-4111-8111-1111111120aa";
const TOKEN_A = "token-sintetico-020-marca-a";
const TOKEN_B = "token-sintetico-020-marca-b";
const ORIGIN = "https://panel.ejemplo.test";

const rec = (over: Partial<RecommendationRecord>): RecommendationRecord => ({
  id: "spend-without-purchases:2026-11-08:c1",
  agent: "ads-analyst",
  rule: "spend-without-purchases",
  subject: "c1",
  title: "Pausá «Campaña sintética»",
  body: "Gastó sin vender.",
  priority: 1,
  status: "proposed",
  evidence: [{ label: "Gasto de «Campaña sintética»", value: 160, unit: "ARS", source: "meta", window: { from: "2026-11-08", to: "2026-12-07" } }],
  windowStart: "2026-11-08",
  windowEnd: "2026-12-07",
  createdAt: "2026-12-08T11:00:00.000Z",
  ...over,
});

const enc = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");

async function signer() {
  const pair = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
  const pub = (await crypto.subtle.exportKey("jwk", pair.publicKey)) as Jwk;
  const jwk = { ...pub, kid: "kid-020", alg: "ES256", use: "sig" } as Jwk;
  const sign = async (sub: string) => {
    const head = `${enc({ alg: "ES256", typ: "JWT", kid: "kid-020" })}.${enc({ sub, email: "a@ejemplo.test", aud: "authenticated", exp: NOW / 1000 + 3600 })}`;
    const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, pair.privateKey, new TextEncoder().encode(head));
    return `${head}.${Buffer.from(sig).toString("base64url")}`;
  };
  return { jwk, sign };
}

async function seed(core: Repository) {
  await core.saveRecommendations(A, [
    rec({}),
    rec({ id: "stale-pending-orders:2026-11-08:store", agent: "store-analyst", rule: "stale-pending-orders", subject: "store", title: "Seguí los pendientes", evidence: [{ label: "Pedidos pendientes", value: 2, unit: "pedidos", source: "tiendanube", window: { from: "2026-11-08", to: "2026-12-07" } }] }),
    rec({ id: "cpa-above-account:2026-11-08:c2", rule: "cpa-above-account", subject: "c2", priority: 2 }),
    // Ventana anterior del mismo agente: historia, no se muestra.
    rec({ id: "spend-without-purchases:2026-11-07:c1", windowStart: "2026-11-07", windowEnd: "2026-12-06" }),
  ]);
  await core.saveRecommendations(B, [rec({ id: "spend-without-purchases:2026-11-08:z9", subject: "z9", title: "Marca B: no mostrar" })]);
}

async function setup() {
  const core = memoryRepository();
  await seed(core);
  const access = memoryAccessStore();
  await access.add(A, TOKEN_A);
  await access.add(B, TOKEN_B);
  const s = await signer();
  const members = memoryMemberStore();
  members.addMember(USER_A, A);
  const deps: Deps = {
    access,
    repo: memoryApiRepository(core, { [A]: "Marca A sintética", [B]: "Marca B sintética" }),
    allowedOrigin: ORIGIN,
    login: { jwks: { get: async () => ({ keys: [s.jwk] }) }, members, gateway: memoryAuthGateway(), now: () => NOW },
  };
  return { core, deps, s };
}

const req = (path: string, token: string | null, init: RequestInit = {}) =>
  new Request(`https://api.ejemplo.test${path}`, {
    ...init,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(init.body ? { "Content-Type": "application/json" } : {}), Origin: ORIGIN },
  });
const decide = (id: string, status: string, token: string | null, q = "") =>
  req(`/api/recommendations/${encodeURIComponent(id)}${q}`, token, { method: "POST", body: JSON.stringify({ status }) });

// ---------- C3 · GET /api/recommendations ----------

test("C3 devuelve solo las vigentes de la marca del token, ordenadas, y nunca las de otra marca", async () => {
  const { deps } = await setup();
  const res = await handle(req(`/api/recommendations?brand=${B}`, TOKEN_A), deps);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("Access-Control-Allow-Origin"), ORIGIN);
  const body = (await res.json()) as { recommendations: RecommendationRecord[] };
  assert.deepEqual(
    body.recommendations.map((r) => r.id),
    ["spend-without-purchases:2026-11-08:c1", "stale-pending-orders:2026-11-08:store", "cpa-above-account:2026-11-08:c2"],
  );
  assert.ok(!JSON.stringify(body).includes("Marca B") && !JSON.stringify(body).includes("z9"));

  const resB = await handle(req("/api/recommendations", TOKEN_B), deps);
  const bodyB = (await resB.json()) as { recommendations: RecommendationRecord[] };
  assert.deepEqual(bodyB.recommendations.map((r) => r.subject), ["z9"]);
});

test("C3 con sesión por email: la marca sale de brand_members; una ajena es 403 y sin acceso es 401", async () => {
  const { deps, s } = await setup();
  const jwt = await s.sign(USER_A);
  const mine = await handle(req(`/api/recommendations?brand=${A}`, jwt), deps);
  assert.equal(mine.status, 200);
  assert.equal(((await mine.json()) as { recommendations: unknown[] }).recommendations.length, 3);
  assert.equal((await handle(req(`/api/recommendations?brand=${B}`, jwt), deps)).status, 403);
  assert.equal((await handle(req("/api/recommendations", null), deps)).status, 401);
  assert.equal((await handle(req("/api/recommendations", "token-que-no-existe-0000"), deps)).status, 401);
});

test("C3 ?status= filtra y un estado desconocido es 400", async () => {
  const { deps, core } = await setup();
  await core.decideRecommendation(A, "cpa-above-account:2026-11-08:c2", "rejected");
  const res = await handle(req("/api/recommendations?status=proposed", TOKEN_A), deps);
  const body = (await res.json()) as { recommendations: RecommendationRecord[] };
  assert.deepEqual(body.recommendations.map((r) => r.status), ["proposed", "proposed"]);
  const rej = (await (await handle(req("/api/recommendations?status=rejected", TOKEN_A), deps)).json()) as { recommendations: RecommendationRecord[] };
  assert.deepEqual(rej.recommendations.map((r) => r.id), ["cpa-above-account:2026-11-08:c2"]);
  assert.equal((await handle(req("/api/recommendations?status=executed", TOKEN_A), deps)).status, 400);
});

test("C3 lo vigente es la ventana más reciente de cada agente", () => {
  const out = currentRecommendations([
    rec({ id: "x:2026-11-07:c1", windowStart: "2026-11-07" }),
    rec({ id: "x:2026-11-08:c1", windowStart: "2026-11-08", priority: 2 }),
    rec({ id: "y:2026-11-01:store", agent: "store-analyst", windowStart: "2026-11-01" }),
  ]);
  assert.deepEqual(out.map((r) => r.id), ["y:2026-11-01:store", "x:2026-11-08:c1"]);
});

test("C3 el panel de agentes de la marca deja activos solo a los dos agentes reales", async () => {
  const { deps } = await setup();
  const data = await buildDashboard(deps.repo, A, { from: "2026-12-01", to: "2026-12-07" });
  const active = data!.agents.filter((a) => a.status === "activo").map((a) => a.id).sort();
  assert.deepEqual(active, ["analista-ads", "analista-tienda"]);
  // Spec 021: catálogo sin rótulo de ejemplo; los no implementados, sin corrida ni recomendaciones.
  assert.ok(data!.agents.every((a) => !("source" in a)));
  assert.equal(data!.agents.find((a) => a.id === "creativo")?.status, "despues-del-curso");
  assert.equal(data!.agents.find((a) => a.id === "estratega")?.status, "proximamente");
});

// ---------- C4 · POST /api/recommendations/:id ----------

test("C4 proposed pasa a approved y a rejected; la lista lo refleja", async () => {
  const { deps } = await setup();
  const ok = await handle(decide("spend-without-purchases:2026-11-08:c1", "approved", TOKEN_A), deps);
  assert.equal(ok.status, 200);
  assert.equal(((await ok.json()) as { recommendation: RecommendationRecord }).recommendation.status, "approved");
  const no = await handle(decide("stale-pending-orders:2026-11-08:store", "rejected", TOKEN_A), deps);
  assert.equal(no.status, 200);
  const list = (await (await handle(req("/api/recommendations", TOKEN_A), deps)).json()) as { recommendations: RecommendationRecord[] };
  assert.deepEqual(list.recommendations.map((r) => r.status), ["approved", "rejected", "proposed"]);
});

test("C4 otra transición da 409 y no cambia el estado; un estado inválido es 400", async () => {
  const { deps, core } = await setup();
  const id = "spend-without-purchases:2026-11-08:c1";
  assert.equal((await handle(decide(id, "approved", TOKEN_A), deps)).status, 200);
  const again = await handle(decide(id, "rejected", TOKEN_A), deps);
  assert.equal(again.status, 409);
  assert.equal((await core.listRecommendations(A)).find((r) => r.id === id)?.status, "approved");
  assert.equal((await handle(decide(id, "proposed", TOKEN_A), deps)).status, 400);
  assert.equal((await handle(decide("cpa-above-account:2026-11-08:c2", "executed", TOKEN_A), deps)).status, 400);
});

test("C4 el id de otra marca da 404 y no la toca; sin acceso, 401", async () => {
  const { deps, core } = await setup();
  const idB = "spend-without-purchases:2026-11-08:z9";
  assert.equal((await handle(decide(idB, "approved", TOKEN_A), deps)).status, 404);
  assert.equal((await handle(decide(idB, "approved", TOKEN_A, `?brand=${B}`), deps)).status, 404);
  assert.equal((await core.listRecommendations(B))[0].status, "proposed");
  assert.equal((await handle(decide(idB, "approved", null), deps)).status, 401);
  assert.equal((await handle(req(`/api/recommendations/${encodeURIComponent(idB)}`, TOKEN_A), deps)).status, 405);
});

test("C4 con PostgREST falso: solo habla con la base, PATCH atómico desde proposed, nunca con Meta ni Tiendanube", async () => {
  const urls: { method: string; url: string; body?: string }[] = [];
  const row = { id: "spend-without-purchases:2026-11-08:c1", agent: "ads-analyst", rule: "spend-without-purchases", subject: "c1", title: "t", body: "b", priority: 1, status: "approved", evidence: [], window_start: "2026-11-08", window_end: "2026-12-07", created_at: "2026-12-08T11:00:00Z" };
  const f = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    urls.push({ method: init?.method ?? "GET", url, body: init?.body ? String(init.body) : undefined });
    if (!url.startsWith("https://base.ejemplo.test/rest/v1/")) throw new Error("red no permitida");
    if (url.includes("/brand_access?")) return Response.json([{ brand_id: A, revoked_at: null }]);
    if (init?.method === "PATCH") return Response.json(url.includes("id=eq.spend-without-purchases") ? [row] : []);
    if (url.includes("/recommendations?") && url.includes("limit=1")) return Response.json(url.includes("cpa-above") ? [{ ...row, status: "rejected" }] : []);
    return Response.json([]);
  }) as typeof fetch;
  const opts = { url: "https://base.ejemplo.test", key: "clave-servicio-sintetica", fetch: f };
  const { supabaseAccessStore } = await import("./repo.ts");
  const deps: Deps = { access: supabaseAccessStore(opts), repo: supabaseApiRepository(opts), allowedOrigin: ORIGIN };

  assert.equal((await handle(decide("spend-without-purchases:2026-11-08:c1", "approved", TOKEN_A), deps)).status, 200);
  assert.equal((await handle(decide("cpa-above-account:2026-11-08:c2", "approved", TOKEN_A), deps)).status, 409);
  assert.equal((await handle(decide("otra-regla:2026-11-08:c9", "approved", TOKEN_A), deps)).status, 404);
  const patch = urls.find((u) => u.method === "PATCH")!;
  assert.match(patch.url, new RegExp(`brand_id=eq\\.${A}`));
  assert.match(patch.url, /status=eq\.proposed/);
  // Spec 021: la decisión guarda también cuándo se tomó (la ventana de no repetir cuenta desde ahí).
  const body = JSON.parse(patch.body!) as { status: string; decided_at: string };
  assert.deepEqual(Object.keys(body).sort(), ["decided_at", "status"]);
  assert.equal(body.status, "approved");
  assert.ok(!Number.isNaN(Date.parse(body.decided_at)));
  assert.ok(urls.length > 0 && urls.every((u) => u.url.startsWith("https://base.ejemplo.test/rest/v1/")));
  assert.ok(!urls.some((u) => /tiendanube|facebook|graph\.|meta\.com/.test(u.url)));
});
