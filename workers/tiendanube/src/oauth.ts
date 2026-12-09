import { encryptCredential } from "../../../src/crypto/credentials.ts";
import { signState, verifyState } from "./state.ts";
import type { TokenStore } from "./store.ts";

export const TOKEN_URL = "https://www.tiendanube.com/apps/authorize/token";

export interface OAuthDeps {
  fetch: typeof fetch;
  store: TokenStore;
  clientId: string;
  clientSecret: string;
  encKey: string;
  now: () => number;
}

export const DIALOG_BASE = "https://www.tiendanube.com/apps";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const html = (status: number, title: string, msg: string) =>
  new Response(`<!doctype html><html lang="es"><meta charset="utf-8"><title>${title}</title><body><h1>${title}</h1><p>${msg}</p></body></html>`, {
    status,
    headers: { "content-type": "text/html; charset=utf-8" },
  });

export async function handleStart(req: Request, deps: Pick<OAuthDeps, "clientId" | "clientSecret" | "now">): Promise<Response> {
  const brand = new URL(req.url).searchParams.get("brand") ?? "";
  if (!UUID.test(brand)) return html(400, "Solicitud inválida", "Falta la marca o no es válida.");
  const url = new URL(`${DIALOG_BASE}/${encodeURIComponent(deps.clientId)}/authorize`);
  url.searchParams.set("state", await signState(deps.clientSecret, brand.toLowerCase(), deps.now()));
  return new Response(null, { status: 302, headers: { location: url.toString(), "cache-control": "no-store" } });
}

export async function handleCallback(req: Request, deps: OAuthDeps): Promise<Response> {
  const q = new URL(req.url).searchParams;
  // Sin `state` válido no se llama a Tiendanube: el código solo se canjea para una marca que pidió la conexión.
  const verified = await verifyState(deps.clientSecret, q.get("state") ?? "", deps.now());
  if (!verified) return html(400, "Enlace inválido", "El enlace no es válido o venció. Volvé a empezar desde el botón de conexión.");
  const code = q.get("code");
  if (!code) return html(400, "Falta el código", "No recibimos el código de autorización. Volvé a intentar la conexión.");
  try {
    const res = await deps.fetch(TOKEN_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ client_id: deps.clientId, client_secret: deps.clientSecret, grant_type: "authorization_code", code }),
    });
    if (!res.ok) throw new Error("exchange");
    const data = (await res.json()) as { access_token?: string; user_id?: string | number };
    if (!data.access_token || data.user_id === undefined) throw new Error("exchange");
    await deps.store.save(String(data.user_id), await encryptCredential(data.access_token, deps.encKey), verified.brand);
  } catch {
    return html(502, "No pudimos conectar", "Tiendanube no completó la conexión. Probá de nuevo en unos minutos.");
  }
  return html(200, "Tienda conectada", "Listo, tu tienda quedó conectada. Ya podés cerrar esta ventana.");
}
