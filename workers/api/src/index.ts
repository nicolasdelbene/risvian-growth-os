// Worker del API de la marca: `GET /api/dashboard?from=&to=[&brand=]`, `GET /api/me`, `GET /health`, las
// recomendaciones de los agentes (`GET /api/recommendations`, `POST /api/recommendations/:id`, spec 020) y el
// ingreso por enlace al email (`POST /auth/link`, `/auth/session`, `/auth/refresh`, `/auth/logout`).
// Funciones puras sobre Request/Response; acceso, repositorio, Supabase Auth, fetch y reloj se inyectan.
import {
  authenticate,
  cachedJwks,
  isEmail,
  looksLikeJwt,
  normalizeEmail,
  resolveBrand,
  verifyJwt,
  type AccessStore,
  type JwksSource,
  type MemberStore,
} from "./auth.ts";
import { buildDashboard, isValidRange } from "./dashboard.ts";
import { supabaseAuthGateway, type AuthGateway, type Session } from "./gotrue.ts";
import { currentRecommendations, isDecision, isStatus, parseRecommendationId } from "./recommendations.ts";
import { brandNames, supabaseAccessStore, supabaseApiRepository, supabaseMemberStore, type ApiRepository } from "./repo.ts";

/** Lo que hace falta para el ingreso por email (spec 011). Sin esto, solo funciona el token por marca. */
export interface LoginDeps {
  jwks: JwksSource;
  members: MemberStore;
  gateway: AuthGateway;
  /** Milisegundos epoch. */
  now: () => number;
}

export interface Deps {
  access: AccessStore;
  repo: ApiRepository;
  /** El único origen que recibe `Access-Control-Allow-Origin`. */
  allowedOrigin: string;
  login?: LoginDeps;
}

export interface Env {
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_KEY?: string;
  SUPABASE_PUBLISHABLE_KEY?: string;
  ALLOWED_ORIGIN?: string;
  /** La URL del panel adonde vuelve el enlace del email. */
  AUTH_REDIRECT_URL?: string;
}

/** Cabeceras CORS solo para el origen configurado; para cualquier otro, ninguna. */
export function corsHeaders(req: Request, allowedOrigin: string): Record<string, string> {
  const origin = req.headers.get("Origin");
  if (!origin || !allowedOrigin || origin !== allowedOrigin) return { Vary: "Origin" };
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Max-Age": "600",
    Vary: "Origin",
  };
}

function json(status: number, body: unknown, cors: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...cors },
  });
}

/** La respuesta a pedir un enlace: idéntica exista o no el email. */
export const LINK_SENT = { ok: true, message: "Si ese email tiene acceso, te llega un enlace para entrar." } as const;

type Who = { kind: "token"; brandId: string } | { kind: "user"; userId: string; email: string | null };

function bearer(req: Request): string | null {
  const m = /^Bearer\s+(\S+)$/i.exec(req.headers.get("Authorization")?.trim() ?? "");
  return m ? m[1] : null;
}

/** JWT de Supabase si tiene forma de JWT y el ingreso está configurado; si no, el token por marca de 010. */
async function identify(req: Request, deps: Deps): Promise<Who | null> {
  const raw = bearer(req);
  if (raw && looksLikeJwt(raw)) {
    if (!deps.login) return null;
    const r = await verifyJwt(raw, await deps.login.jwks.get(), deps.login.now());
    if (!r.ok) return null;
    return { kind: "user", userId: r.claims.sub, email: typeof r.claims.email === "string" ? r.claims.email : null };
  }
  const t = await authenticate(req, deps.access);
  return t ? { kind: "token", brandId: t.brandId } : null;
}

async function readBody(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const text = await req.text();
    if (text.length > 4096) return null;
    const v: unknown = JSON.parse(text);
    return typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

const sessionBody = (s: Session) => ({ accessToken: s.accessToken, refreshToken: s.refreshToken, expiresAt: s.expiresAt, email: s.email });
const PKCE = /^[A-Za-z0-9_-]{43,128}$/;

async function handleAuth(req: Request, path: string, login: LoginDeps, cors: Record<string, string>): Promise<Response> {
  if (path === "/auth/logout") {
    const raw = bearer(req);
    if (raw && looksLikeJwt(raw)) {
      try {
        await login.gateway.logout(raw);
      } catch {
        // la sesión se borra en el navegador igual
      }
    }
    return new Response(null, { status: 204, headers: cors });
  }
  const body = await readBody(req);
  if (!body) return json(400, { error: "pedido inválido" }, cors);

  if (path === "/auth/link") {
    const email = typeof body.email === "string" ? normalizeEmail(body.email) : "";
    const challenge = typeof body.codeChallenge === "string" ? body.codeChallenge : "";
    if (!isEmail(email) || !PKCE.test(challenge)) return json(400, { error: "pedido inválido" }, cors);
    try {
      // Solo se habla con Supabase Auth si el email está invitado; solo así puede crearse el usuario.
      if (await login.members.isInvited(email)) await login.gateway.sendLink(email, true, challenge);
    } catch {
      // Ni la base ni Supabase cambian la respuesta: eso revelaría si el email existe.
    }
    return json(200, LINK_SENT, cors);
  }
  if (path === "/auth/session" || path === "/auth/refresh") {
    let r: Session | string;
    if (path === "/auth/session") {
      const code = typeof body.code === "string" ? body.code : "";
      const verifier = typeof body.verifier === "string" ? body.verifier : "";
      if (!code || code.length > 512 || !PKCE.test(verifier)) return json(400, { error: "pedido inválido" }, cors);
      r = await login.gateway.exchange(code, verifier);
    } else {
      const rt = typeof body.refreshToken === "string" ? body.refreshToken : "";
      if (!rt || rt.length > 1024) return json(400, { error: "pedido inválido" }, cors);
      r = await login.gateway.refresh(rt);
    }
    if (typeof r !== "string") return json(200, sessionBody(r), cors);
    if (r === "servicio") return json(502, { error: "no pudimos validar el ingreso" }, cors);
    return json(401, { error: r === "vencido" ? "enlace-vencido" : "rechazado" }, cors);
  }
  return json(404, { error: "no encontrado" }, cors);
}

export async function handle(req: Request, deps: Deps): Promise<Response> {
  const url = new URL(req.url);
  const cors = corsHeaders(req, deps.allowedOrigin);

  if (req.method === "OPTIONS") {
    return new Response(null, { status: "Access-Control-Allow-Origin" in cors ? 204 : 403, headers: cors });
  }
  if (url.pathname.startsWith("/auth/")) {
    if (req.method !== "POST") return json(405, { error: "método no permitido" }, cors);
    if (!deps.login) return json(404, { error: "no encontrado" }, cors);
    return handleAuth(req, url.pathname, deps.login, cors);
  }
  const recPath = /^\/api\/recommendations(?:\/([^/]+))?$/.exec(url.pathname);
  if (recPath) {
    if (req.method !== (recPath[1] === undefined ? "GET" : "POST")) return json(405, { error: "método no permitido" }, cors);
  } else {
    if (req.method !== "GET") return json(405, { error: "método no permitido" }, cors);
    if (url.pathname === "/health") return json(200, { ok: true }, cors);
    if (url.pathname !== "/api/dashboard" && url.pathname !== "/api/me") return json(404, { error: "no encontrado" }, cors);
  }

  let who: Who | null;
  try {
    who = await identify(req, deps);
  } catch {
    return json(502, { error: "no pudimos validar el acceso" }, cors);
  }
  if (!who) return json(401, { error: "acceso inválido" }, cors);

  if (url.pathname === "/api/me") {
    try {
      if (who.kind === "token") {
        const b = await deps.repo.getBrand(who.brandId);
        return json(200, { email: null, brands: b ? [{ ...b, role: "token" }] : [] }, cors);
      }
      const login = deps.login as LoginDeps;
      if (who.email) await login.members.redeemInvites(who.userId, who.email, new Date(login.now()).toISOString());
      const mine = await login.members.listMemberships(who.userId);
      const names = await brandNames(deps.repo, mine.map((m) => m.brandId));
      const brands = names.map((b) => ({ ...b, role: mine.find((m) => m.brandId === b.id)?.role ?? "member" }));
      return json(200, { email: who.email, brands }, cors);
    } catch {
      return json(502, { error: "no pudimos leer tus marcas" }, cors);
    }
  }

  // La marca sale siempre del acceso: del token, o de `brand_members` para la persona (`brand` solo elige entre las suyas).
  let brandId: string;
  if (who.kind === "token") {
    brandId = who.brandId; // 010: la marca sale del token y se ignora cualquier marca pedida.
  } else {
    let r;
    try {
      r = await resolveBrand((deps.login as LoginDeps).members, who.userId, url.searchParams.get("brand"));
    } catch {
      return json(502, { error: "no pudimos validar el acceso" }, cors);
    }
    if (!r.ok) return json(r.status, { error: r.error }, cors);
    brandId = r.brandId;
  }

  if (recPath) return recommendations(req, url, recPath[1], brandId, deps, cors);

  const range = { from: url.searchParams.get("from") ?? "", to: url.searchParams.get("to") ?? "" };
  if (!isValidRange(range)) return json(400, { error: "período inválido" }, cors);

  try {
    const data = await buildDashboard(deps.repo, brandId, range);
    return data ? json(200, data, cors) : json(404, { error: "marca no encontrada" }, cors);
  } catch {
    return json(502, { error: "no pudimos leer los datos" }, cors);
  }
}

/**
 * Spec 020. `GET`: las vigentes de la marca del acceso, `?status=` opcional. `POST /:id` con
 * `{status: "approved"|"rejected"}`: solo desde `proposed` (si no, 409); un id de otra marca es 404.
 * Solo cambia el estado guardado: no llama a Meta ni a Tiendanube.
 */
async function recommendations(
  req: Request,
  url: URL,
  segment: string | undefined,
  brandId: string,
  deps: Deps,
  cors: Record<string, string>,
): Promise<Response> {
  if (segment === undefined) {
    const status = url.searchParams.get("status");
    if (status !== null && !isStatus(status)) return json(400, { error: "estado inválido" }, cors);
    try {
      const recs = currentRecommendations(await deps.repo.listRecommendations(brandId), status ?? undefined);
      return json(200, { recommendations: recs }, cors);
    } catch {
      return json(502, { error: "no pudimos leer las recomendaciones" }, cors);
    }
  }
  const id = parseRecommendationId(segment);
  if (!id) return json(404, { error: "recomendación no encontrada" }, cors);
  const body = await readBody(req);
  if (!body || !isDecision(body.status)) return json(400, { error: "pedido inválido" }, cors);
  try {
    const r = await deps.repo.decideRecommendation(brandId, id, body.status);
    if (r.result === "not-found") return json(404, { error: "recomendación no encontrada" }, cors);
    if (r.result === "conflict") return json(409, { error: "la recomendación ya no está propuesta", recommendation: r.record }, cors);
    return json(200, { recommendation: r.record }, cors);
  } catch {
    return json(502, { error: "no pudimos guardar la decisión" }, cors);
  }
}

/** Arma las dependencias reales desde las variables del Worker. Nunca devuelve sus valores. */
export function depsFromEnv(env: Env, f: typeof fetch, now: () => number = Date.now): Deps | null {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_KEY || !env.ALLOWED_ORIGIN) return null;
  const opts = { url: env.SUPABASE_URL, key: env.SUPABASE_SERVICE_KEY, fetch: f };
  const deps: Deps = { access: supabaseAccessStore(opts), repo: supabaseApiRepository(opts), allowedOrigin: env.ALLOWED_ORIGIN };
  if (env.SUPABASE_PUBLISHABLE_KEY && env.AUTH_REDIRECT_URL) {
    const url = env.SUPABASE_URL.replace(/\/+$/, "");
    deps.login = {
      jwks: cachedJwks(`${url}/auth/v1/.well-known/jwks.json`, f, now),
      members: supabaseMemberStore(opts),
      gateway: supabaseAuthGateway({ url, publishableKey: env.SUPABASE_PUBLISHABLE_KEY, redirectTo: env.AUTH_REDIRECT_URL, fetch: f, now }),
      now,
    };
  }
  return deps;
}

// La caché del JWKS vive entre pedidos del mismo isolate.
let cached: { env: Env; deps: Deps | null } | null = null;

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    if (!cached || cached.env !== env) cached = { env, deps: depsFromEnv(env, (input, init) => fetch(input, init)) };
    if (!cached.deps) return json(500, { error: "falta configuración del Worker" }, {});
    return handle(req, cached.deps);
  },
};
