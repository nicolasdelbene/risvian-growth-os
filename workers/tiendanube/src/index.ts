import { handleCallback } from "./oauth.ts";
import { handleWebhook, type WebhookKind } from "./webhooks.ts";
import { memoryStore, type TokenStore } from "./store.ts";

export interface Env {
  TN_CLIENT_ID: string;
  TN_CLIENT_SECRET: string;
  TOKEN_ENC_KEY: string;
}

const ROUTES: Record<string, WebhookKind> = {
  "/webhooks/tiendanube/store-redact": "store-redact",
  "/webhooks/tiendanube/customers-redact": "customers-redact",
  "/webhooks/tiendanube/customers-data-request": "customers-data-request",
};

// Hoy en memoria; luego Supabase detrás de la misma interfaz.
const defaultStore: TokenStore = memoryStore();

export default {
  async fetch(req: Request, env: Env, deps?: { fetch?: typeof fetch; store?: TokenStore }): Promise<Response> {
    const { pathname } = new URL(req.url);
    const store = deps?.store ?? defaultStore;
    if (req.method === "GET" && pathname === "/oauth/tiendanube/callback") {
      return handleCallback(req, { fetch: deps?.fetch ?? fetch, store, clientId: env.TN_CLIENT_ID, clientSecret: env.TN_CLIENT_SECRET, encKey: env.TOKEN_ENC_KEY });
    }
    if (req.method === "POST" && ROUTES[pathname]) {
      return handleWebhook(req, ROUTES[pathname], { store, appSecret: env.TN_CLIENT_SECRET });
    }
    return new Response("not found", { status: 404 });
  },
};
