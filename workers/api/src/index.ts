// Worker del API de la marca: `GET /api/dashboard?from=&to=` y `GET /health`.
// Funciones puras sobre Request/Response; acceso, repositorio y fetch se inyectan.
import { authenticate, type AccessStore } from "./auth.ts";
import { buildDashboard, isValidRange } from "./dashboard.ts";
import { supabaseAccessStore, supabaseApiRepository, type ApiRepository } from "./repo.ts";

export interface Deps {
  access: AccessStore;
  repo: ApiRepository;
  /** El único origen que recibe `Access-Control-Allow-Origin`. */
  allowedOrigin: string;
}

export interface Env {
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_KEY?: string;
  ALLOWED_ORIGIN?: string;
}

/** Cabeceras CORS solo para el origen configurado; para cualquier otro, ninguna. */
export function corsHeaders(req: Request, allowedOrigin: string): Record<string, string> {
  const origin = req.headers.get("Origin");
  if (!origin || !allowedOrigin || origin !== allowedOrigin) return { Vary: "Origin" };
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization",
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

export async function handle(req: Request, deps: Deps): Promise<Response> {
  const url = new URL(req.url);
  const cors = corsHeaders(req, deps.allowedOrigin);

  if (req.method === "OPTIONS") {
    return new Response(null, { status: "Access-Control-Allow-Origin" in cors ? 204 : 403, headers: cors });
  }
  if (req.method !== "GET") return json(405, { error: "método no permitido" }, cors);
  if (url.pathname === "/health") return json(200, { ok: true }, cors);
  if (url.pathname !== "/api/dashboard") return json(404, { error: "no encontrado" }, cors);

  let who: { brandId: string } | null;
  try {
    who = await authenticate(req, deps.access);
  } catch {
    return json(502, { error: "no pudimos validar el acceso" }, cors);
  }
  if (!who) return json(401, { error: "acceso inválido" }, cors);

  const range = { from: url.searchParams.get("from") ?? "", to: url.searchParams.get("to") ?? "" };
  if (!isValidRange(range)) return json(400, { error: "período inválido" }, cors);

  try {
    const data = await buildDashboard(deps.repo, who.brandId, range);
    return data ? json(200, data, cors) : json(404, { error: "marca no encontrada" }, cors);
  } catch {
    return json(502, { error: "no pudimos leer los datos" }, cors);
  }
}

/** Arma las dependencias reales desde las variables del Worker. Nunca devuelve sus valores. */
export function depsFromEnv(env: Env, f: typeof fetch): Deps | null {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_KEY || !env.ALLOWED_ORIGIN) return null;
  const opts = { url: env.SUPABASE_URL, key: env.SUPABASE_SERVICE_KEY, fetch: f };
  return { access: supabaseAccessStore(opts), repo: supabaseApiRepository(opts), allowedOrigin: env.ALLOWED_ORIGIN };
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const deps = depsFromEnv(env, (input, init) => fetch(input, init));
    if (!deps) return json(500, { error: "falta configuración del Worker" }, {});
    return handle(req, deps);
  },
};
