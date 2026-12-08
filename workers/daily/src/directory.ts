import { eq, rest, type RestConfig } from "./rest.ts";

export type Source = "tiendanube" | "meta";
export type CredentialStatus = "ok" | "needs_reconnect";

/** `brands.notify`. Cada canal es opcional; destinos por marca, claves de los canales en el entorno del Worker. */
export interface NotifyConfig {
  telegram?: { chatId: string };
  email?: { to: string };
}

export interface ActiveBrand {
  brandId: string;
  name: string;
  notify: NotifyConfig;
}

export interface CredentialRow {
  source: Source;
  ciphertext: string;
  storeOrAccountId: string;
  status: CredentialStatus;
}

// Lecturas de servicio que cruzan marcas. Viven fuera de `Repository`, donde todo método lleva brandId.
export interface BrandDirectory {
  listActiveBrands(): Promise<ActiveBrand[]>;
  listCredentials(brandId: string): Promise<CredentialRow[]>;
  setCredentialStatus(brandId: string, source: Source, status: CredentialStatus, at: string): Promise<void>;
}

export function memoryDirectory(seed: { brands: (ActiveBrand & { active?: boolean })[]; credentials: Record<string, CredentialRow[]> }) {
  const brands = structuredClone(seed.brands);
  const creds = structuredClone(seed.credentials);
  const dir: BrandDirectory & { credentials: Record<string, CredentialRow[]> } = {
    credentials: creds,
    async listActiveBrands() {
      return brands.filter((b) => b.active !== false).map(({ active: _a, ...b }) => structuredClone(b));
    },
    async listCredentials(brandId) {
      return structuredClone(creds[brandId] ?? []);
    },
    async setCredentialStatus(brandId, source, status) {
      for (const c of creds[brandId] ?? []) if (c.source === source) c.status = status;
    },
  };
  return dir;
}

function toNotify(raw: unknown): NotifyConfig {
  const n = (raw && typeof raw === "object" ? raw : {}) as Record<string, Record<string, unknown> | undefined>;
  const out: NotifyConfig = {};
  if (typeof n.telegram?.chatId === "string" && n.telegram.chatId) out.telegram = { chatId: n.telegram.chatId };
  if (typeof n.email?.to === "string" && n.email.to) out.email = { to: n.email.to };
  return out;
}

export function supabaseDirectory(cfg: RestConfig): BrandDirectory {
  const call = rest(cfg);
  return {
    async listActiveBrands() {
      const res = await call("brands", "?active=is.true&select=brand_id,name,notify&order=brand_id", { method: "GET" });
      return ((await res.json()) as Record<string, unknown>[]).map((r) => ({
        brandId: String(r.brand_id),
        name: String(r.name),
        notify: toNotify(r.notify),
      }));
    },
    async listCredentials(brandId) {
      const res = await call(
        "brand_credentials",
        `?brand_id=${eq(brandId)}&select=source,ciphertext,store_or_account_id,status`,
        { method: "GET" },
      );
      return ((await res.json()) as Record<string, unknown>[]).map((r) => ({
        source: r.source as Source,
        ciphertext: String(r.ciphertext),
        storeOrAccountId: String(r.store_or_account_id),
        status: r.status as CredentialStatus,
      }));
    },
    async setCredentialStatus(brandId, source, status, at) {
      await call("brand_credentials", `?brand_id=${eq(brandId)}&source=${eq(source)}`, {
        method: "PATCH",
        body: { status, updated_at: at },
        prefer: "return=minimal",
      });
    },
  };
}
