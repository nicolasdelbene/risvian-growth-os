// TokenStore sobre `brand_credentials` (source = 'meta') por PostgREST, sin librería.
// `brand` es el `brand_id` de la marca (el valor de `?brand=` del botón). El token se guarda con el cifrado
// común, igual que lo lee `workers/daily`. La tabla no tiene columna de vencimiento: se guarda en
// `updated_at` como `vencimiento - 60 días`, y `list` lo reconstruye (ver decisions.md).
import { eq, rest, type RestConfig } from "../../daily/src/rest.ts";
import type { TokenRecord, TokenStore } from "./store.ts";

export const TOKEN_LIFETIME_MS = 60 * 24 * 3600 * 1000;

const toRecord = (r: Record<string, unknown>): TokenRecord => ({
  brand: String(r.brand_id),
  ciphertext: String(r.ciphertext),
  expiresAt: Date.parse(String(r.updated_at)) + TOKEN_LIFETIME_MS,
  needsReconnect: r.status === "needs_reconnect",
});

export function supabaseTokenStore(cfg: RestConfig): TokenStore {
  const call = rest(cfg);
  const select = "select=brand_id,ciphertext,status,updated_at";
  return {
    async get(brand) {
      const res = await call("brand_credentials", `?brand_id=${eq(brand)}&source=eq.meta&${select}`, { method: "GET" });
      const rows = (await res.json()) as Record<string, unknown>[];
      return rows[0] ? toRecord(rows[0]) : undefined;
    },
    async put(r) {
      const fields = {
        ciphertext: r.ciphertext,
        status: r.needsReconnect ? "needs_reconnect" : "ok",
        updated_at: new Date(r.expiresAt - TOKEN_LIFETIME_MS).toISOString(),
      };
      // Si la fila ya existe se conserva `store_or_account_id` (lo carga otro paso); si no, queda vacío.
      const found = await call("brand_credentials", `?brand_id=${eq(r.brand)}&source=eq.meta&select=brand_id`, { method: "GET" });
      if (((await found.json()) as unknown[]).length) {
        await call("brand_credentials", `?brand_id=${eq(r.brand)}&source=eq.meta`, { method: "PATCH", body: fields, prefer: "return=minimal" });
      } else {
        await call("brand_credentials", "", {
          method: "POST",
          body: { brand_id: r.brand, source: "meta", store_or_account_id: "", ...fields },
          prefer: "return=minimal",
        });
      }
    },
    async list() {
      const res = await call("brand_credentials", `?source=eq.meta&${select}&order=brand_id`, { method: "GET" });
      return ((await res.json()) as Record<string, unknown>[]).map(toRecord);
    },
  };
}
