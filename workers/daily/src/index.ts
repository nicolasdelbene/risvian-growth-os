import { supabaseRepository } from "../../../src/repo/supabase.ts";
import { supabaseDirectory } from "./directory.ts";
import { supabaseSentStore } from "./store.ts";
import { runAllBrands, type RunDeps } from "./run.ts";

/** Variables del Worker. Los secretos se cargan con `wrangler secret put`; ver wrangler.toml. */
export interface Env {
  SUPABASE_URL: string;
  SUPABASE_SERVICE_KEY: string;
  CRED_ENC_KEY: string;
  TELEGRAM_BOT_TOKEN?: string;
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
}

interface ExecutionContext {
  waitUntil(p: Promise<unknown>): void;
}

export function depsFromEnv(env: Env, f: typeof fetch, log: (line: string) => void): RunDeps {
  const db = { url: env.SUPABASE_URL, key: env.SUPABASE_SERVICE_KEY, fetch: f };
  return {
    directory: supabaseDirectory(db),
    repo: supabaseRepository(db),
    sentStore: (brandId) => supabaseSentStore({ ...db, brandId }),
    key: env.CRED_ENC_KEY,
    channels: { TELEGRAM_BOT_TOKEN: env.TELEGRAM_BOT_TOKEN, RESEND_API_KEY: env.RESEND_API_KEY, EMAIL_FROM: env.EMAIL_FROM },
    fetch: f,
    log,
  };
}

/** `GET /health`: sin datos de marcas ni de configuración. Todo lo demás, 404. */
export function handleRequest(req: Request): Response {
  const url = new URL(req.url);
  if (req.method === "GET" && url.pathname === "/health") {
    return new Response(JSON.stringify({ ok: true, service: "risvian-daily" }), {
      headers: { "Content-Type": "application/json" },
    });
  }
  return new Response("not found", { status: 404 });
}

export default {
  async fetch(req: Request): Promise<Response> {
    return handleRequest(req);
  },
  async scheduled(_event: unknown, env: Env, ctx: ExecutionContext): Promise<void> {
    const f: typeof fetch = (input, init) => fetch(input, init);
    ctx.waitUntil(runAllBrands(depsFromEnv(env, f, (line) => console.log(line))));
  },
};
