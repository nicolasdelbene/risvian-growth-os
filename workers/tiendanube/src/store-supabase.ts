import { eq, rest, type RestConfig } from "../../daily/src/rest.ts";
import type { TokenStore } from "./store.ts";

const SOURCE = "tiendanube";

/** Guarda en `brand_credentials` (una fila por marca y fuente). El token llega ya cifrado, en el formato que lee `workers/daily`. */
export function supabaseStore(cfg: RestConfig, now: () => Date = () => new Date()): TokenStore {
  const call = rest(cfg);
  return {
    async save(storeId, token, brandId) {
      if (!brandId) throw new Error("falta la marca");
      await call("brand_credentials", "?on_conflict=brand_id,source", {
        method: "POST",
        body: { brand_id: brandId, source: SOURCE, ciphertext: token, store_or_account_id: storeId, status: "ok", updated_at: now().toISOString() },
        prefer: "resolution=merge-duplicates,return=minimal",
      });
    },
    async get(storeId) {
      const res = await call("brand_credentials", `?source=${eq(SOURCE)}&store_or_account_id=${eq(storeId)}&select=ciphertext`, { method: "GET" });
      const rows = (await res.json()) as { ciphertext?: unknown }[];
      return rows.length && typeof rows[0].ciphertext === "string" ? rows[0].ciphertext : null;
    },
    // Idempotente: borrar una tienda que no está (o ya borrada) no es un error, así el orden de llegada de los eventos no importa.
    async remove(storeId) {
      await call("brand_credentials", `?source=${eq(SOURCE)}&store_or_account_id=${eq(storeId)}`, { method: "DELETE", prefer: "return=minimal" });
    },
  };
}
