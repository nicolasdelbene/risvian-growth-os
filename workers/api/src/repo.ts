// Lo que el API lee de la base. Todo método de datos lleva brandId; el acceso va aparte (auth.ts).
import type { Repository } from "../../../src/repo/repository.ts";
import { supabaseRepository } from "../../../src/repo/supabase.ts";
import { normalizeEmail, type AccessStore, type MemberStore } from "./auth.ts";

export type ApiRepository = Pick<Repository, "listOrders" | "listAdDays" | "listAlerts" | "listRecommendations" | "decideRecommendation" | "listReports"> & {
  getBrand(brandId: string): Promise<{ id: string; name: string } | null>;
};

/** Sobre el repositorio en memoria del núcleo, más los nombres de marca. */
export function memoryApiRepository(repo: Repository, brands: Record<string, string>): ApiRepository {
  return {
    listOrders: (b) => repo.listOrders(b),
    listAdDays: (b) => repo.listAdDays(b),
    listAlerts: (b) => repo.listAlerts(b),
    listRecommendations: (b) => repo.listRecommendations(b),
    decideRecommendation: (b, id, s) => repo.decideRecommendation(b, id, s),
    listReports: (b) => repo.listReports(b),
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
    listRecommendations: (b) => core.listRecommendations(b),
    decideRecommendation: (b, id, s) => core.decideRecommendation(b, id, s),
    listReports: (b) => core.listReports(b),
    async getBrand(brandId) {
      const rows = await get(opts, `brands?brand_id=eq.${encodeURIComponent(brandId)}&select=brand_id,name&limit=1`, "brands");
      return rows[0] ? { id: String(rows[0].brand_id), name: String(rows[0].name) } : null;
    },
  };
}

async function write(opts: Opts, method: "POST" | "PATCH", path: string, body: unknown, what: string, prefer: string): Promise<void> {
  const url = `${opts.url.replace(/\/+$/, "")}/rest/v1/${path}`;
  let res: Response;
  try {
    res = await opts.fetch(url, {
      method,
      headers: { apikey: opts.key, Authorization: `Bearer ${opts.key}`, "Content-Type": "application/json", Prefer: prefer },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error(`Supabase no respondió (${what})`);
  }
  if (!res.ok) throw new Error(`Supabase respondió ${res.status} (${what})`);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** `brand_members` e `invites` por PostgREST con la clave de servicio (spec 011). */
export function supabaseMemberStore(opts: Opts): MemberStore {
  const eqEmail = (email: string) => `email=eq.${encodeURIComponent(normalizeEmail(email))}`;
  return {
    async listMemberships(userId) {
      if (!UUID.test(userId)) return [];
      const rows = await get(opts, `brand_members?user_id=eq.${userId}&select=brand_id,role`, "brand_members");
      return rows.map((r) => ({ brandId: String(r.brand_id), role: r.role === "admin" ? "admin" : "member" }));
    },
    async isInvited(email) {
      const rows = await get(opts, `invites?${eqEmail(email)}&select=brand_id&limit=1`, "invites");
      return rows.length > 0;
    },
    async redeemInvites(userId, email, at) {
      if (!UUID.test(userId)) return;
      const open = await get(opts, `invites?${eqEmail(email)}&used_at=is.null&select=brand_id,role`, "invites");
      if (open.length === 0) return;
      const rows = open.map((r) => ({ user_id: userId, brand_id: String(r.brand_id), role: r.role === "admin" ? "admin" : "member" }));
      await write(opts, "POST", "brand_members?on_conflict=user_id,brand_id", rows, "brand_members", "resolution=ignore-duplicates,return=minimal");
      await write(opts, "PATCH", `invites?${eqEmail(email)}&used_at=is.null`, { used_at: at }, "invites", "return=minimal");
    },
  };
}

/** Nombres de varias marcas, para el selector. */
export async function brandNames(repo: Pick<ApiRepository, "getBrand">, ids: string[]): Promise<{ id: string; name: string }[]> {
  const out: { id: string; name: string }[] = [];
  for (const id of ids) {
    const b = await repo.getBrand(id);
    if (b) out.push(b);
  }
  return out;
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
