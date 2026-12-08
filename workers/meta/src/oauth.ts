import { encryptCredential } from "../../../src/crypto/credentials.ts";
import { DIALOG_URL, exchangeCode, extendToken } from "./meta-api.ts";
import { signState, verifyState } from "./state.ts";
import type { TokenStore } from "./store.ts";

export interface Env {
  META_APP_ID: string;
  META_APP_SECRET: string;
  /** Secreto del HMAC de `state`. */
  STATE_SECRET: string;
  /** Clave de cifrado de 32 bytes en base64. */
  TOKEN_KEY: string;
  /** URL pública exacta del callback, registrada en Meta. */
  REDIRECT_URI: string;
}

export interface Deps {
  fetch: typeof fetch;
  store: TokenStore;
  now: () => number;
}

/** Sin esto, un valor de `brand` podría terminar en el `state` o en una clave de almacenamiento. */
const BRAND = /^[a-z0-9_-]{1,64}$/;
const DEFAULT_LIFETIME_S = 60 * 24 * 3600;

const html = (status: number, title: string, body: string): Response =>
  new Response(`<!doctype html><html lang="es"><meta charset="utf-8"><title>${title}</title><body><h1>${title}</h1><p>${body}</p></body></html>`, {
    status,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
  });

export async function start(req: Request, env: Env, deps: Deps): Promise<Response> {
  const brand = new URL(req.url).searchParams.get("brand") ?? "";
  if (!BRAND.test(brand)) return html(400, "Solicitud inválida", "Falta la marca o no es válida.");
  const state = await signState(env.STATE_SECRET, brand, deps.now());
  const url = new URL(DIALOG_URL);
  url.searchParams.set("client_id", env.META_APP_ID);
  url.searchParams.set("redirect_uri", env.REDIRECT_URI);
  url.searchParams.set("state", state);
  url.searchParams.set("scope", "ads_read");
  return new Response(null, { status: 302, headers: { location: url.toString(), "cache-control": "no-store" } });
}

export async function callback(req: Request, env: Env, deps: Deps): Promise<Response> {
  const q = new URL(req.url).searchParams;
  const code = q.get("code");
  const verified = await verifyState(env.STATE_SECRET, q.get("state") ?? "", deps.now());
  if (!verified || !code || q.get("error")) {
    return html(400, "No se pudo conectar", "El enlace no es válido o venció. Volvé a empezar desde el botón de conexión.");
  }
  try {
    const app = { appId: env.META_APP_ID, appSecret: env.META_APP_SECRET };
    const short = await exchangeCode(deps.fetch, app, env.REDIRECT_URI, code);
    const long = await extendToken(deps.fetch, app, short.accessToken);
    await deps.store.put({
      brand: verified.brand,
      ciphertext: await encryptCredential(long.accessToken, env.TOKEN_KEY, "dotted"),
      expiresAt: deps.now() + (long.expiresIn ?? DEFAULT_LIFETIME_S) * 1000,
      needsReconnect: false,
    });
  } catch {
    return html(502, "No se pudo conectar", "Meta no respondió como esperábamos. Probá de nuevo en unos minutos.");
  }
  return html(200, "Cuenta conectada", "Tu cuenta publicitaria de Meta quedó conectada. Ya podés cerrar esta página.");
}
