import { handleCallback, handleStart } from "./oauth.ts";
import { handleWebhook, type WebhookKind } from "./webhooks.ts";
import type { TokenStore } from "./store.ts";
import { supabaseStore } from "./store-supabase.ts";

export interface Env {
  TN_CLIENT_ID: string;
  TN_CLIENT_SECRET: string;
  TOKEN_ENC_KEY: string;
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_KEY?: string;
}

export interface Deps {
  fetch?: typeof fetch;
  store?: TokenStore;
  now?: () => number;
}

const ROUTES: Record<string, WebhookKind> = {
  "/webhooks/tiendanube/store-redact": "store-redact",
  "/webhooks/tiendanube/customers-redact": "customers-redact",
  "/webhooks/tiendanube/customers-data-request": "customers-data-request",
};

const text = (status: number, body: string) => new Response(body, { status, headers: { "cache-control": "no-store" } });

export default {
  async fetch(req: Request, env: Env, deps: Deps = {}): Promise<Response> {
    const { pathname } = new URL(req.url);
    if (req.method === "GET" && pathname === "/health") {
      return new Response(JSON.stringify({ ok: true }), { headers: { "content-type": "application/json", "cache-control": "no-store" } });
    }
    const f = deps.fetch ?? fetch;
    const now = deps.now ?? Date.now;
    const oauth = { clientId: env.TN_CLIENT_ID, clientSecret: env.TN_CLIENT_SECRET, now };
    if (req.method === "GET" && pathname === "/oauth/tiendanube/start") return handleStart(req, oauth);
    const isCallback = req.method === "GET" && pathname === "/oauth/tiendanube/callback";
    const isHook = req.method === "POST" && ROUTES[pathname] !== undefined;
    if (!isCallback && !isHook) return text(404, "not found");
    const store = deps.store ?? (env.SUPABASE_URL && env.SUPABASE_SERVICE_KEY ? supabaseStore({ url: env.SUPABASE_URL, key: env.SUPABASE_SERVICE_KEY, fetch: f }) : null);
    if (!store) return text(503, "configuración incompleta");
    if (isCallback) return handleCallback(req, { ...oauth, fetch: f, store, encKey: env.TOKEN_ENC_KEY });
    return handleWebhook(req, ROUTES[pathname], { store, appSecret: env.TN_CLIENT_SECRET });
  },
};
