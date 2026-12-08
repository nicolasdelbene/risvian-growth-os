import { decryptCredential, encryptCredential } from "../../../src/crypto/credentials.ts";
import { extendToken, type MetaApp } from "./meta-api.ts";
import type { TokenStore } from "./store.ts";

export const REFRESH_WINDOW_MS = 10 * 24 * 3600 * 1000;
const DEFAULT_LIFETIME_S = 60 * 24 * 3600;

export interface RefreshDeps {
  fetch: typeof fetch;
  app: MetaApp;
  /** Clave de cifrado en base64. */
  key: string;
}

/** Extiende los tokens que vencen en menos de 10 días; ante una falla marca `needsReconnect`. Devuelve solo marcas. */
export async function refreshIfDue(store: TokenStore, now: number, deps: RefreshDeps): Promise<{ refreshed: string[]; failed: string[] }> {
  const out = { refreshed: [] as string[], failed: [] as string[] };
  for (const r of await store.list()) {
    if (r.needsReconnect || r.expiresAt - now >= REFRESH_WINDOW_MS) continue;
    try {
      const next = await extendToken(deps.fetch, deps.app, await decryptCredential(r.ciphertext, deps.key));
      await store.put({
        brand: r.brand,
        ciphertext: await encryptCredential(next.accessToken, deps.key, "dotted"),
        expiresAt: now + (next.expiresIn ?? DEFAULT_LIFETIME_S) * 1000,
        needsReconnect: false,
      });
      out.refreshed.push(r.brand);
    } catch {
      await store.put({ ...r, needsReconnect: true });
      out.failed.push(r.brand);
    }
  }
  return out;
}
