import { callback, start, type Deps, type Env } from "./oauth.ts";
import { refreshIfDue } from "./refresh.ts";
import { supabaseTokenStore } from "./store-supabase.ts";
import type { TokenStore } from "./store.ts";

/** Enrutador puro: `Request` -> `Response`, con todo inyectado. */
export async function route(req: Request, env: Env, deps: Deps): Promise<Response> {
  const { pathname } = new URL(req.url);
  if (req.method === "GET" && (pathname === "/health" || pathname === "/oauth/meta/health")) {
    return Response.json({ ok: true, service: "risvian-meta" }, { headers: { "cache-control": "no-store" } });
  }
  if (req.method === "GET" && pathname === "/oauth/meta/start") return start(req, env, deps);
  if (req.method === "GET" && pathname === "/oauth/meta/callback") return callback(req, env, deps);
  return new Response("No encontrado", { status: 404 });
}

/** Variables del Worker: las de OAuth más el acceso a la base. Los secretos van con `wrangler secret put`. */
export interface WorkerEnv extends Env {
  SUPABASE_URL: string;
  SUPABASE_SERVICE_KEY: string;
}

export interface WorkerDeps {
  fetch: typeof fetch;
  now: () => number;
  log: (line: string) => void;
  /** Por defecto, `brand_credentials` en Supabase. */
  storeFor?: (env: WorkerEnv, f: typeof fetch) => TokenStore;
}

const defaultStore = (env: WorkerEnv, f: typeof fetch): TokenStore =>
  supabaseTokenStore({ url: env.SUPABASE_URL, key: env.SUPABASE_SERVICE_KEY, fetch: f });

export function createWorker(d: WorkerDeps) {
  const storeFor = d.storeFor ?? defaultStore;
  return {
    async fetch(req: Request, env: WorkerEnv): Promise<Response> {
      return route(req, env, { fetch: d.fetch, now: d.now, store: storeFor(env, d.fetch) });
    },
    /** Renueva los tokens por vencer. Solo registra conteos: nunca marcas, tokens ni errores de la base. */
    async scheduled(_event: unknown, env: WorkerEnv): Promise<void> {
      try {
        const out = await refreshIfDue(storeFor(env, d.fetch), d.now(), {
          fetch: d.fetch,
          app: { appId: env.META_APP_ID, appSecret: env.META_APP_SECRET },
          key: env.TOKEN_KEY,
        });
        d.log(`meta refresh: renovados=${out.refreshed.length} fallidos=${out.failed.length}`);
      } catch {
        d.log("meta refresh: no se pudo completar la renovación");
      }
    },
  };
}

export default createWorker({ fetch: (...a) => fetch(...a), now: () => Date.now(), log: (l) => console.log(l) });

export { refreshIfDue } from "./refresh.ts";
export { memoryStore } from "./store.ts";
export { supabaseTokenStore } from "./store-supabase.ts";
export type { Deps, Env } from "./oauth.ts";
