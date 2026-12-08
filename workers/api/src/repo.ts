// Lo que el API lee de la base. Todo método de datos lleva brandId; el acceso va aparte (auth.ts).
import type { Repository } from "../../../src/repo/repository.ts";
import { supabaseRepository } from "../../../src/repo/supabase.ts";
import type { AccessStore } from "./auth.ts";

export type ApiRepository = Pick<Repository, "listOrders" | "listAdDays" | "listAlerts"> & {
  getBrand(brandId: string): Promise<{ id: string; name: string } | null>;
};

/** Sobre el repositorio en memoria del núcleo, más los nombres de marca. */
export function memoryApiRepository(repo: Repository, brands: Record<string, string>): ApiRepository {
  return {
    listOrders: (b) => repo.listOrders(b),
    listAdDays: (b) => repo.listAdDays(b),
    listAlerts: (b) => repo.listAlerts(b),
    async getBrand(brandId) {
      return brandId in brands ? { id: brandId, name: brands[brandId] } : null;
    },
  };
}

type Opts = { url: string; key: string; fetch: typeof fetch };

async function get(opts: Opts, path: string, what: string): Promise<Record<string, unknown>[]> {
  const url = `${opts.url.replace(/\/+$/, "")}/rest/v1/${path}`;
  let res: Response;
  try {
    res = await opts.fetch(url, { method: "GET", headers: { apikey: opts.key, Authorization: `Bearer ${opts.key}` } });
  } catch {
    throw new Error(`Supabase no respondió (${what})`);
  }
  if (!res.ok) throw new Error(`Supabase respondió ${res.status} (${what})`);
  return (await res.json()) as Record<string, unknown>[];
}

/** PostgREST con la clave de servicio. La clave vive solo en el Worker. */
export function supabaseApiRepository(opts: Opts): ApiRepository {
  const core = supabaseRepository(opts);
  return {
    listOrders: (b) => core.listOrders(b),
    listAdDays: (b) => core.listAdDays(b),
    listAlerts: (b) => core.listAlerts(b),
    async getBrand(brandId) {
      const rows = await get(opts, `brands?brand_id=eq.${encodeURIComponent(brandId)}&select=brand_id,name&limit=1`, "brands");
      return rows[0] ? { id: String(rows[0].brand_id), name: String(rows[0].name) } : null;
    },
  };
}

export function supabaseAccessStore(opts: Opts): AccessStore {
  return {
    async findByHash(tokenHash) {
      if (!/^[0-9a-f]{64}$/.test(tokenHash)) return null;
      const rows = await get(opts, `brand_access?token_hash=eq.${tokenHash}&select=brand_id,revoked_at&limit=1`, "brand_access");
      return rows[0] ? { brandId: String(rows[0].brand_id), revokedAt: rows[0].revoked_at == null ? null : String(rows[0].revoked_at) } : null;
    },
  };
}
