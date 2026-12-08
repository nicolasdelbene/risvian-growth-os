import type { SentStore } from "../../../src/delivery/store.ts";
import { eq, rest, type RestConfig } from "./rest.ts";

/** SHA-256 en hexadecimal con Web Crypto: el mismo hash que `fileStore` (spec 002). */
export async function textHash(text: string): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  return [...d].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** `sent_alerts (brand_id, day, hash)`: un aviso por texto, marca y día. */
export function supabaseSentStore(cfg: RestConfig & { brandId: string }): SentStore {
  const call = rest(cfg);
  return {
    async has(day, text) {
      const res = await call(
        "sent_alerts",
        `?brand_id=${eq(cfg.brandId)}&day=${eq(day)}&hash=${eq(await textHash(text))}&select=hash&limit=1`,
        { method: "GET" },
      );
      return ((await res.json()) as unknown[]).length > 0;
    },
    async add(day, text) {
      await call("sent_alerts", "?on_conflict=brand_id,day,hash", {
        method: "POST",
        body: [{ brand_id: cfg.brandId, day, hash: await textHash(text) }],
        prefer: "resolution=ignore-duplicates,return=minimal",
      });
    },
  };
}

/** Igual que la tabla, en memoria: filas `(brand, día, hash)` sin duplicados. Para tests. */
export function memorySentStores() {
  const rows = new Set<string>();
  return {
    rows,
    for(brandId: string): SentStore {
      return {
        async has(day, text) {
          return rows.has(`${brandId}|${day}|${await textHash(text)}`);
        },
        async add(day, text) {
          rows.add(`${brandId}|${day}|${await textHash(text)}`);
        },
      };
    },
  };
}
