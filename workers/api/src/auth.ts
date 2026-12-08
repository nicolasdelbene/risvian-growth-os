// Acceso por marca: un token propio de cada marca, guardado solo como hash SHA-256 en `brand_access`.

export interface AccessRow {
  brandId: string;
  /** ISO; `null` mientras el token esté vigente. */
  revokedAt: string | null;
}

/** Busca un token por su hash. Nunca recibe ni guarda el token en claro. */
export interface AccessStore {
  findByHash(tokenHash: string): Promise<AccessRow | null>;
}

/** SHA-256 del token, en hexadecimal (64 caracteres). */
export async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const BEARER = /^Bearer\s+([A-Za-z0-9._~+/=-]{16,256})$/i;

/** La marca del token de la cabecera `Authorization: Bearer`, o `null` si falta, es inválido o está revocado. */
export async function authenticate(req: Request, store: AccessStore): Promise<{ brandId: string } | null> {
  const m = BEARER.exec(req.headers.get("Authorization")?.trim() ?? "");
  if (!m) return null;
  const row = await store.findByHash(await hashToken(m[1]));
  if (!row || row.revokedAt !== null) return null;
  return { brandId: row.brandId };
}

/** Para tests y para el script de alta: guarda solo el hash. */
export function memoryAccessStore(): AccessStore & {
  add(brandId: string, token: string): Promise<void>;
  revoke(token: string, at: string): Promise<void>;
  rows(): { brandId: string; tokenHash: string; revokedAt: string | null }[];
} {
  const byHash = new Map<string, { brandId: string; tokenHash: string; revokedAt: string | null }>();
  return {
    async add(brandId, token) {
      const tokenHash = await hashToken(token);
      byHash.set(tokenHash, { brandId, tokenHash, revokedAt: null });
    },
    async revoke(token, at) {
      const row = byHash.get(await hashToken(token));
      if (row) row.revokedAt = at;
    },
    async findByHash(tokenHash) {
      const row = byHash.get(tokenHash);
      return row ? { brandId: row.brandId, revokedAt: row.revokedAt } : null;
    },
    rows: () => [...byHash.values()].map((r) => ({ ...r })),
  };
}
