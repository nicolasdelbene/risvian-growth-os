import { supabaseRepository } from "../../../src/repo/supabase.ts";
import { supabaseDirectory } from "./directory.ts";
import { supabaseSentStore } from "./store.ts";
import { runAllBrands, type RunDeps } from "./run.ts";
import { runWeeklyForAllBrands, type WeeklyDeps } from "./weekly.ts";
import { claudeFromEnv } from "../../../src/llm/claude.ts";

/** Crons de `wrangler.toml`. Cloudflare dispara un evento por expresión con `event.cron` igual a la cadena. */
export const DAILY_CRON = "0 11 * * *";
export const WEEKLY_CRON = "0 11 * * MON";

export type Job = "daily" | "weekly" | null;

/** Qué corrida toca según `event.cron`. Una expresión desconocida no corre nada. */
export function pickJob(cron: string | undefined): Job {
  if (cron === DAILY_CRON) return "daily";
  if (cron === WEEKLY_CRON) return "weekly";
  return null;
}

/** Variables del Worker. Los secretos se cargan con `wrangler secret put`; ver wrangler.toml. */
export interface Env {
  SUPABASE_URL: string;
  SUPABASE_SERVICE_KEY: string;
  CRED_ENC_KEY: string;
  TELEGRAM_BOT_TOKEN?: string;
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
  ANTHROPIC_API_KEY?: string;
  LLM_MODEL?: string;
  LLM_MAX_TOKENS?: string;
}

interface ExecutionContext {
  waitUntil(p: Promise<unknown>): void;
}

export function depsFromEnv(env: Env, f: typeof fetch, log: (line: string) => void): RunDeps {
  const db = { url: env.SUPABASE_URL, key: env.SUPABASE_SERVICE_KEY, fetch: f };
  // Spec 020: los agentes redactan con el mismo cliente que el informe semanal; sin clave, plantilla.
  const llm = env.ANTHROPIC_API_KEY && env.LLM_MODEL ? claudeFromEnv(env as unknown as Record<string, string | undefined>, f) : null;
  return {
    llm,
    secrets: [env.ANTHROPIC_API_KEY ?? ""],
    directory: supabaseDirectory(db),
    repo: supabaseRepository(db),
    sentStore: (brandId) => supabaseSentStore({ ...db, brandId }),
    key: env.CRED_ENC_KEY,
    channels: { TELEGRAM_BOT_TOKEN: env.TELEGRAM_BOT_TOKEN, RESEND_API_KEY: env.RESEND_API_KEY, EMAIL_FROM: env.EMAIL_FROM },
    fetch: f,
    log,
  };
}

/** Sin `ANTHROPIC_API_KEY` o `LLM_MODEL` no hay cliente: el informe sale de la plantilla. */
export function weeklyDepsFromEnv(env: Env, f: typeof fetch, log: (line: string) => void): WeeklyDeps {
  const { directory, repo, key, channels, llm } = depsFromEnv(env, f, log);
  return { directory, repo, key, channels, fetch: f, llm, secrets: [env.ANTHROPIC_API_KEY ?? ""], log };
}

/** Despacha el evento programado a la corrida que le toca. */
export async function runScheduled(
  cron: string | undefined,
  env: Env,
  f: typeof fetch,
  log: (line: string) => void,
  run = { daily: runAllBrands, weekly: runWeeklyForAllBrands },
): Promise<Job> {
  const job = pickJob(cron);
  if (job === "daily") await run.daily(depsFromEnv(env, f, log));
  else if (job === "weekly") await run.weekly(weeklyDepsFromEnv(env, f, log));
  else log(`cron sin corrida asignada: ${cron ?? "(vacío)"}`);
  return job;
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
  async scheduled(event: { cron?: string }, env: Env, ctx: ExecutionContext): Promise<void> {
    const f: typeof fetch = (input, init) => fetch(input, init);
    ctx.waitUntil(runScheduled(event.cron, env, f, (line) => console.log(line)));
  },
};
