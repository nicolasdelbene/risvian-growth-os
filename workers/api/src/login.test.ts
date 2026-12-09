// Spec 011 · ingreso por enlace al email. Datos sintéticos, sin red: claves generadas en cada corrida,
// fetch falso y reloj fijo. El nombre de cada test empieza con el criterio que prueba (C2, C3, C4, C8).
import assert from "node:assert/strict";
import { test } from "node:test";
import { memoryRepository } from "../../../src/repo/memory.ts";
import { cachedJwks, memoryAccessStore, memoryMemberStore, verifyJwt, type Jwk, type Jwks } from "./auth.ts";
import { memoryAuthGateway, supabaseAuthGateway } from "./gotrue.ts";
import { handle, LINK_SENT, type Deps } from "./index.ts";
import { inviteUser, parseInviteArgs } from "./invite.ts";
import { memoryApiRepository, supabaseMemberStore, type ApiRepository } from "./repo.ts";

const NOW = Date.parse("2026-12-08T15:00:00Z");
const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
const USER_A = "11111111-1111-4111-8111-111111111111";
const USER_B = "22222222-2222-4222-8222-222222222222";
const TOKEN_A = "token-sintetico-marca-a-0001";
const ORIGIN = "https://panel.ejemplo.test";
const DASH = "/api/dashboard?from=2026-12-01&to=2026-12-07";
const CHALLENGE = "c".repeat(43);

const enc = (o: unknown) => Buffer.from(typeof o === "string" ? o : JSON.stringify(o)).toString("base64url");

async function ecKey(kid: string) {
  const pair = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
  const pub = (await crypto.subtle.exportKey("jwk", pair.publicKey)) as Jwk;
  return { kid, privateKey: pair.privateKey, jwk: { ...pub, kid, alg: "ES256", use: "sig" } as Jwk };
}

async function rsaKey(kid: string) {
  const pair = (await crypto.subtle.generateKey(
    { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    true,
    ["sign", "verify"],
  )) as CryptoKeyPair;
  const pub = (await crypto.subtle.exportKey("jwk", pair.publicKey)) as Jwk;
  return { kid, privateKey: pair.privateKey, jwk: { ...pub, kid, alg: "RS256" } as Jwk };
}

type Key = Awaited<ReturnType<typeof ecKey>>;

async function sign(key: Key, claims: Record<string, unknown>, alg: "ES256" | "RS256" = "ES256"): Promise<string> {
  const head = `${enc({ alg, typ: "JWT", kid: key.kid })}.${enc(claims)}`;
  const algo = alg === "ES256" ? { name: "ECDSA", hash: "SHA-256" } : { name: "RSASSA-PKCS1-v1_5" };
  const sig = await crypto.subtle.sign(algo, key.privateKey, new TextEncoder().encode(head));
  return `${head}.${Buffer.from(sig).toString("base64url")}`;
}

const claims = (sub: string, email: string, extra: Record<string, unknown> = {}) => ({
  sub,
  email,
  aud: "authenticated",
  role: "authenticated",
  iat: NOW / 1000 - 60,
  exp: NOW / 1000 + 3600,
  ...extra,
});

let keyP: Promise<Key> | null = null;
const key = () => (keyP ??= ecKey("kid-sintetico-1"));

async function setup() {
  const k = await key();
  const jwks: Jwks = { keys: [k.jwk] };
  const core = memoryRepository();
  await core.upsertOrders(A, [{ id: "a1", createdAt: "2026-12-02T12:00:00-03:00", status: "paid", total: 100000, currency: "ARS" }]);
  await core.upsertOrders(B, [{ id: "b1", createdAt: "2026-12-03T12:00:00-03:00", status: "paid", total: 777777, currency: "ARS" }]);
  const repo = memoryApiRepository(core, { [A]: "Marca A sintética", [B]: "Marca B sintética" });
  const seen: string[] = [];
  const spied: ApiRepository = {
    listOrders: (b) => (seen.push(b), repo.listOrders(b)),
    listAdDays: (b) => (seen.push(b), repo.listAdDays(b)),
    listAlerts: (b) => (seen.push(b), repo.listAlerts(b)),
    listRecommendations: (b) => (seen.push(b), repo.listRecommendations(b)),
    decideRecommendation: (b, id, st) => repo.decideRecommendation(b, id, st),
    listReports: (b) => (seen.push(b), repo.listReports(b)),
    getBrand: (b) => (seen.push(b), repo.getBrand(b)),
  };
  const members = memoryMemberStore();
  members.addMember(USER_A, A);
  members.addMember(USER_B, B);
  members.invite("persona.a@ejemplo.test", A);
  members.invite("persona.b@ejemplo.test", B);
  const access = memoryAccessStore();
  await access.add(A, TOKEN_A);
  const gateway = memoryAuthGateway();
  const deps: Deps = {
    access,
    repo: spied,
    allowedOrigin: ORIGIN,
    login: { jwks: { get: async () => jwks }, members, gateway, now: () => NOW },
  };
  return { deps, seen, members, gateway, k };
}

const get = (path: string, headers: Record<string, string> = {}) => new Request(`https://api.ejemplo.test${path}`, { headers });
const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(`https://api.ejemplo.test${path}`, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });

// ---------- C2 · verifyJwt ----------

test("C2 acepta un JWT válido firmado con ES256 y con RS256 del JWKS", async () => {
  const k = await key();
  const r = await verifyJwt(await sign(k, claims(USER_A, "persona.a@ejemplo.test")), { keys: [k.jwk] }, NOW);
  assert.equal(r.ok, true);
  assert.equal(r.ok && r.claims.sub, USER_A);
  const rsa = await rsaKey("kid-rsa");
  const r2 = await verifyJwt(await sign(rsa, claims(USER_B, "b@ejemplo.test"), "RS256"), { keys: [k.jwk, rsa.jwk] }, NOW);
  assert.equal(r2.ok, true);
});

test("C2 rechaza un JWT vencido", async () => {
  const k = await key();
  const t = await sign(k, claims(USER_A, "a@ejemplo.test", { exp: NOW / 1000 - 1 }));
  assert.deepEqual(await verifyJwt(t, { keys: [k.jwk] }, NOW), { ok: false, reason: "vencido" });
});

test("C2 rechaza un JWT con aud incorrecto", async () => {
  const k = await key();
  const t = await sign(k, claims(USER_A, "a@ejemplo.test", { aud: "otro-servicio" }));
  assert.deepEqual(await verifyJwt(t, { keys: [k.jwk] }, NOW), { ok: false, reason: "aud" });
});

test("C2 rechaza un JWT con la firma alterada o firmado con otra clave", async () => {
  const k = await key();
  const t = await sign(k, claims(USER_A, "a@ejemplo.test"));
  const [h, , s] = t.split(".");
  const forged = `${h}.${enc(claims(USER_B, "b@ejemplo.test"))}.${s}`;
  assert.deepEqual(await verifyJwt(forged, { keys: [k.jwk] }, NOW), { ok: false, reason: "firma" });
  const flipped = `${t.slice(0, -2)}${t.endsWith("AA") ? "AB" : "AA"}`;
  assert.equal((await verifyJwt(flipped, { keys: [k.jwk] }, NOW)).ok, false);
  const other = await ecKey("kid-sintetico-1"); // mismo kid, otra clave
  assert.deepEqual(await verifyJwt(await sign(other, claims(USER_A, "a@ejemplo.test")), { keys: [k.jwk] }, NOW), { ok: false, reason: "firma" });
});

test("C2 rechaza alg none sin firma y HS256", async () => {
  const k = await key();
  const body = enc(claims(USER_A, "a@ejemplo.test"));
  const none = `${enc({ alg: "none", typ: "JWT" })}.${body}.`;
  assert.equal((await verifyJwt(none, { keys: [k.jwk] }, NOW)).ok, false);
  const noneKid = `${enc({ alg: "none", typ: "JWT", kid: k.kid })}.${body}.`;
  assert.equal((await verifyJwt(noneKid, { keys: [k.jwk] }, NOW)).ok, false);
  const unsignedEs = `${enc({ alg: "ES256", typ: "JWT", kid: k.kid })}.${body}.`;
  assert.deepEqual(await verifyJwt(unsignedEs, { keys: [k.jwk] }, NOW), { ok: false, reason: "sin firma" });
  const hs = `${enc({ alg: "HS256", typ: "JWT" })}.${body}.${enc("firma-hmac-sintetica")}`;
  assert.deepEqual(await verifyJwt(hs, { keys: [k.jwk] }, NOW), { ok: false, reason: "alg HS256" });
});

// ---------- C3 · cada persona, solo su marca ----------

test("C3 con dos marcas y dos usuarios cada uno obtiene solo la suya; otra marca da 403 sin leer sus datos", async () => {
  const { deps, seen, k } = await setup();
  const jwtA = await sign(k, claims(USER_A, "persona.a@ejemplo.test"));
  const jwtB = await sign(k, claims(USER_B, "persona.b@ejemplo.test"));

  const resA = await handle(get(DASH, { Authorization: `Bearer ${jwtA}` }), deps);
  assert.equal(resA.status, 200);
  const dataA = (await resA.json()) as { brand: { id: string } };
  assert.equal(dataA.brand.id, A);
  assert.ok(!seen.includes(B));

  seen.length = 0;
  const resB = await handle(get(`${DASH}&brand=${B}`, { Authorization: `Bearer ${jwtB}` }), deps);
  assert.equal(resB.status, 200);
  assert.equal(((await resB.json()) as { brand: { id: string } }).brand.id, B);
  assert.ok(!seen.includes(A));

  seen.length = 0;
  const cross = await handle(get(`${DASH}&brand=${B}`, { Authorization: `Bearer ${jwtA}` }), deps);
  assert.equal(cross.status, 403);
  assert.ok(!(await cross.text()).includes("777"));
  assert.deepEqual(seen, [], "el repositorio no recibió ninguna llamada");

  const me = await handle(get("/api/me", { Authorization: `Bearer ${jwtA}` }), deps);
  const body = (await me.json()) as { brands: { id: string }[] };
  assert.deepEqual(body.brands.map((b) => b.id), [A]);
});

// ---------- C4 · el email no invitado no se distingue y no crea usuario ----------

test("C4 un email no invitado recibe la misma respuesta que uno invitado y no llega a Supabase Auth", async () => {
  const { deps, gateway } = await setup();
  const invited = await handle(post("/auth/link", { email: "Persona.A@Ejemplo.test", codeChallenge: CHALLENGE }), deps);
  const stranger = await handle(post("/auth/link", { email: "nadie@ejemplo.test", codeChallenge: CHALLENGE }), deps);
  assert.equal(invited.status, 200);
  assert.equal(stranger.status, invited.status);
  const [t1, t2] = [await invited.text(), await stranger.text()];
  assert.equal(t2, t1);
  assert.deepEqual(JSON.parse(t1), LINK_SENT);
  assert.deepEqual(gateway.links, [{ email: "persona.a@ejemplo.test", createUser: true, codeChallenge: CHALLENGE }]);
  assert.ok(!gateway.links.some((l) => l.email === "nadie@ejemplo.test"), "sin pedido a Supabase: no se crea usuario");

  // Si Supabase falla para el invitado, la respuesta sigue siendo la misma.
  const failing: Deps = { ...deps, login: { ...deps.login!, gateway: { ...gateway, sendLink: async () => { throw new Error("429"); } } } };
  const again = await handle(post("/auth/link", { email: "persona.a@ejemplo.test", codeChallenge: CHALLENGE }), failing);
  assert.equal(again.status, 200);
  assert.equal(await again.text(), t1);
});

// ---------- C8 · el token por marca de 010 sigue funcionando ----------

test("C8 con el ingreso por email configurado, el token por marca sigue autenticando", async () => {
  const { deps } = await setup();
  const res = await handle(get(`${DASH}&brand=${B}`, { Authorization: `Bearer ${TOKEN_A}` }), deps);
  assert.equal(res.status, 200);
  assert.equal(((await res.json()) as { brand: { id: string } }).brand.id, A);
  const me = await handle(get("/api/me", { Authorization: `Bearer ${TOKEN_A}` }), deps);
  assert.deepEqual(((await me.json()) as { brands: { id: string }[] }).brands.map((b) => b.id), [A]);
  assert.equal((await handle(get(DASH, { Authorization: "Bearer token-que-no-existe-0000" }), deps)).status, 401);
  const noLogin: Deps = { ...deps, login: undefined };
  assert.equal((await handle(get(DASH, { Authorization: `Bearer ${TOKEN_A}` }), noLogin)).status, 200);
});

// ---------- piezas del ingreso ----------

test("invitación: el primer /api/me pasa la invitación a brand_members y la marca como usada", async () => {
  const { deps, members, k } = await setup();
  const NEW = "33333333-3333-4333-8333-333333333333";
  members.invite("nueva@ejemplo.test", B, "admin");
  const jwt = await sign(k, claims(NEW, "nueva@ejemplo.test"));
  assert.equal((await handle(get(DASH, { Authorization: `Bearer ${jwt}` }), deps)).status, 403);
  const me = await handle(get("/api/me", { Authorization: `Bearer ${jwt}` }), deps);
  assert.deepEqual(((await me.json()) as { brands: unknown[] }).brands, [{ id: B, name: "Marca B sintética", role: "admin" }]);
  assert.equal(members.dump().invites.find((i) => i.email === "nueva@ejemplo.test")?.usedAt, new Date(NOW).toISOString());
  assert.equal((await handle(get(DASH, { Authorization: `Bearer ${jwt}` }), deps)).status, 200);
});

test("varias marcas sin pedir una da 400; un JWT sin ingreso configurado da 401", async () => {
  const { deps, members, k } = await setup();
  members.addMember(USER_A, B);
  const jwt = await sign(k, claims(USER_A, "persona.a@ejemplo.test"));
  assert.equal((await handle(get(DASH, { Authorization: `Bearer ${jwt}` }), deps)).status, 400);
  assert.equal((await handle(get(`${DASH}&brand=${B}`, { Authorization: `Bearer ${jwt}` }), deps)).status, 200);
  assert.equal((await handle(get(DASH, { Authorization: `Bearer ${jwt}` }), { ...deps, login: undefined })).status, 401);
});

test("sesión: canje, renovación y salida pasan por el Worker; un enlace vencido da 401 enlace-vencido", async () => {
  const { deps, gateway } = await setup();
  const verifier = "v".repeat(64);
  const expired = await handle(post("/auth/session", { code: "codigo-sintetico", verifier }), deps);
  assert.equal(expired.status, 401);
  assert.deepEqual(await expired.json(), { error: "enlace-vencido" });
  const ok: Deps = {
    ...deps,
    login: {
      ...deps.login!,
      gateway: { ...gateway, exchange: async () => ({ accessToken: "a.b.c", refreshToken: "rt-sintetico", expiresAt: NOW / 1000 + 3600, email: "a@ejemplo.test" }) },
    },
  };
  const res = await handle(post("/auth/session", { code: "codigo-sintetico", verifier }, { Origin: ORIGIN }), ok);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("Access-Control-Allow-Origin"), ORIGIN);
  assert.equal(((await res.json()) as { refreshToken: string }).refreshToken, "rt-sintetico");
  assert.equal((await handle(post("/auth/session", { code: "x", verifier: "corto" }), deps)).status, 400);
  const out = await handle(new Request("https://api.ejemplo.test/auth/logout", { method: "POST", headers: { Authorization: "Bearer a.b.c" } }), deps);
  assert.equal(out.status, 204);
  assert.deepEqual(gateway.loggedOut, ["a.b.c"]);
  assert.equal((await handle(get("/auth/link"), deps)).status, 405);
});

test("gotrue: rutas y cuerpos de Supabase Auth con fetch falso", async () => {
  const calls: { url: string; init?: RequestInit }[] = [];
  const replies: Response[] = [];
  const f = (async (url: string, init?: RequestInit) => {
    calls.push({ url: String(url), init });
    return replies.shift() ?? new Response("{}", { status: 200 });
  }) as unknown as typeof fetch;
  const gw = supabaseAuthGateway({ url: "https://proyecto.ejemplo.test/", publishableKey: "sb_publishable_sintetica", redirectTo: "https://panel.ejemplo.test/", fetch: f, now: () => NOW });

  await gw.sendLink("a@ejemplo.test", true, CHALLENGE);
  assert.equal(calls[0].url, "https://proyecto.ejemplo.test/auth/v1/otp?redirect_to=https%3A%2F%2Fpanel.ejemplo.test%2F");
  assert.deepEqual(JSON.parse(String(calls[0].init?.body)), { email: "a@ejemplo.test", create_user: true, code_challenge: CHALLENGE, code_challenge_method: "s256", data: {} });
  assert.equal(new Headers(calls[0].init?.headers).get("apikey"), "sb_publishable_sintetica");

  replies.push(new Response(JSON.stringify({ access_token: "a.b.c", refresh_token: "r1", expires_at: 1_900_000_000, user: { email: "a@ejemplo.test" } }), { status: 200 }));
  assert.deepEqual(await gw.exchange("cod", "ver"), { accessToken: "a.b.c", refreshToken: "r1", expiresAt: 1_900_000_000, email: "a@ejemplo.test" });
  assert.equal(calls[1].url, "https://proyecto.ejemplo.test/auth/v1/token?grant_type=pkce");
  assert.deepEqual(JSON.parse(String(calls[1].init?.body)), { auth_code: "cod", code_verifier: "ver" });

  replies.push(new Response(JSON.stringify({ code: 403, error_code: "flow_state_expired", msg: "x" }), { status: 403 }));
  assert.equal(await gw.exchange("cod", "ver"), "vencido");
  replies.push(new Response("{}", { status: 503 }));
  assert.equal(await gw.refresh("r1"), "servicio");
  assert.equal(calls[3].url, "https://proyecto.ejemplo.test/auth/v1/token?grant_type=refresh_token");
  await gw.logout("a.b.c");
  assert.equal(calls[4].url, "https://proyecto.ejemplo.test/auth/v1/logout?scope=local");
  assert.equal(new Headers(calls[4].init?.headers).get("Authorization"), "Bearer a.b.c");
});

test("JWKS en caché por 10 minutos y brand_members por PostgREST", async () => {
  let n = 0;
  let t = NOW;
  const f = (async () => (n++, new Response(JSON.stringify({ keys: [] }), { status: 200 }))) as unknown as typeof fetch;
  const src = cachedJwks("https://proyecto.ejemplo.test/auth/v1/.well-known/jwks.json", f, () => t);
  await src.get();
  await src.get();
  assert.equal(n, 1);
  t += 10 * 60_000;
  await src.get();
  assert.equal(n, 2);

  const calls: { url: string; init?: RequestInit }[] = [];
  const g = (async (url: string, init?: RequestInit) => {
    calls.push({ url: String(url), init });
    const u = String(url);
    if (u.includes("invites?") && (init?.method ?? "GET") === "GET") return new Response(JSON.stringify([{ brand_id: A, role: "member" }]), { status: 200 });
    if (u.includes("brand_members?user_id")) return new Response(JSON.stringify([{ brand_id: A, role: "member" }]), { status: 200 });
    return new Response(null, { status: 201 });
  }) as unknown as typeof fetch;
  const store = supabaseMemberStore({ url: "https://proyecto.ejemplo.test", key: "clave-de-servicio-sintetica", fetch: g });
  assert.deepEqual(await store.listMemberships(USER_A), [{ brandId: A, role: "member" }]);
  assert.deepEqual(await store.listMemberships("no-es-uuid"), []);
  assert.equal(await store.isInvited(" A@Ejemplo.test "), true);
  assert.match(calls[1].url, /invites\?email=eq\.a%40ejemplo\.test&select=brand_id&limit=1$/);
  await store.redeemInvites(USER_A, "a@ejemplo.test", "2026-12-08T15:00:00.000Z");
  const postCall = calls.find((c) => c.init?.method === "POST");
  assert.match(postCall?.url ?? "", /brand_members\?on_conflict=user_id,brand_id$/);
  assert.deepEqual(JSON.parse(String(postCall?.init?.body)), [{ user_id: USER_A, brand_id: A, role: "member" }]);
  const patch = calls.find((c) => c.init?.method === "PATCH");
  assert.match(patch?.url ?? "", /invites\?email=eq\.a%40ejemplo\.test&used_at=is\.null$/);
});

test("invite-user: crea el usuario con email confirmado, guarda la invitación y no expone la clave", async () => {
  assert.equal(typeof parseInviteArgs(["no-es-email", A]), "string");
  assert.equal(typeof parseInviteArgs(["a@ejemplo.test", "no-uuid"]), "string");
  const input = parseInviteArgs([" Nueva@Ejemplo.test ", A, "admin"]);
  assert.deepEqual(input, { email: "nueva@ejemplo.test", brandId: A, role: "admin" });
  if (typeof input === "string") return;
  const calls: { url: string; init?: RequestInit }[] = [];
  const status = [422, 201];
  const f = (async (url: string, init?: RequestInit) => (calls.push({ url: String(url), init }), new Response(null, { status: status.shift() }))) as unknown as typeof fetch;
  const key = "clave-de-servicio-sintetica-canary";
  const r = await inviteUser(input, { url: "https://proyecto.ejemplo.test", key, fetch: f });
  assert.deepEqual(r, { ok: true, email: "nueva@ejemplo.test", userCreated: false });
  assert.equal(calls[0].url, "https://proyecto.ejemplo.test/auth/v1/admin/users");
  assert.deepEqual(JSON.parse(String(calls[0].init?.body)), { email: "nueva@ejemplo.test", email_confirm: true });
  assert.equal(calls[1].url, "https://proyecto.ejemplo.test/rest/v1/invites?on_conflict=email,brand_id");
  assert.deepEqual(JSON.parse(String(calls[1].init?.body)), [{ email: "nueva@ejemplo.test", brand_id: A, role: "admin" }]);
  const bad = (async () => new Response(null, { status: 500 })) as unknown as typeof fetch;
  const r2 = await inviteUser(input, { url: "https://proyecto.ejemplo.test", key, fetch: bad });
  assert.equal(r2.ok, false);
  assert.ok(!JSON.stringify(r2).includes(key));
});
