import { verifyHmac } from "./crypto.ts";
import type { TokenStore } from "./store.ts";

export const SIGNATURE_HEADER = "x-linkedstore-hmac-sha256";

export interface WebhookDeps {
  store: TokenStore;
  appSecret: string;
}

export type WebhookKind = "store-redact" | "customers-redact" | "customers-data-request";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

// Verifica la firma sobre el cuerpo crudo antes de hacer nada.
export async function handleWebhook(req: Request, kind: WebhookKind, deps: WebhookDeps): Promise<Response> {
  const body = await req.text();
  if (!(await verifyHmac(body, req.headers.get(SIGNATURE_HEADER) ?? "", deps.appSecret))) return json(401, { error: "firma inválida" });
  if (kind === "store-redact") {
    let storeId: unknown;
    try { storeId = (JSON.parse(body) as { store_id?: unknown }).store_id; } catch { return json(400, { error: "cuerpo inválido" }); }
    if (storeId === undefined || storeId === null) return json(400, { error: "cuerpo inválido" });
    // Si la base falla, 500 genérico: Tiendanube reintenta y el borrado no se da por hecho.
    try { await deps.store.remove(String(storeId)); } catch { return json(500, { error: "no se pudo procesar" }); }
  }
  // customers-*: no guardamos datos personales de clientes finales; solo confirmamos recepción.
  return json(200, { ok: true });
}
