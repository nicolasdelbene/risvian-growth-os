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

// ---------- Spec 011 · JWT de Supabase Auth y marcas de cada persona ----------

/** Una clave pública del JWKS del proyecto (`/auth/v1/.well-known/jwks.json`). */
export interface Jwk {
  kty: string;
  kid?: string;
  alg?: string;
  crv?: string;
  x?: string;
  y?: string;
  n?: string;
  e?: string;
}
export interface Jwks {
  keys: Jwk[];
}

export interface JwtClaims {
  sub: string;
  email?: string;
  aud: string | string[];
  exp: number;
  [k: string]: unknown;
}

export type JwtResult = { ok: true; claims: JwtClaims } | { ok: false; reason: string };

/** El `aud` de las sesiones de Supabase Auth. */
export const JWT_AUDIENCE = "authenticated";

/** Algoritmos asimétricos que publica el JWKS. HS256 y `none` se rechazan siempre. */
const ALGS: Record<string, { kty: "EC" | "RSA"; importAlg: EcKeyImportParams | RsaHashedImportParams; verifyAlg: EcdsaParams | AlgorithmIdentifier }> = {
  ES256: {
    kty: "EC",
    importAlg: { name: "ECDSA", namedCurve: "P-256" },
    verifyAlg: { name: "ECDSA", hash: "SHA-256" },
  },
  RS256: {
    kty: "RSA",
    importAlg: { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    verifyAlg: { name: "RSASSA-PKCS1-v1_5" },
  },
};

function b64urlBytes(s: string): Uint8Array<ArrayBuffer> {
  if (!/^[A-Za-z0-9_-]*$/.test(s)) throw new Error("base64url inválido");
  const pad = s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);
  const bin = atob(pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function b64urlJson(s: string): Record<string, unknown> | null {
  try {
    const v: unknown = JSON.parse(new TextDecoder().decode(b64urlBytes(s)));
    return typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Forma de JWT: tres segmentos base64url separados por punto. El token de marca (010) no tiene puntos. */
export function looksLikeJwt(token: string): boolean {
  return /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*$/.test(token);
}

/**
 * Verifica un JWT de Supabase Auth: firma con una clave del JWKS (ES256 o RS256), `aud` igual a
 * `authenticated` y `exp` posterior a `now` (milisegundos). `none` y HS256 se rechazan siempre: el
 * `alg` del encabezado solo elige entre las dos familias asimétricas.
 */
export async function verifyJwt(token: string, jwks: Jwks, now: number, audience = JWT_AUDIENCE): Promise<JwtResult> {
  if (!looksLikeJwt(token)) return { ok: false, reason: "forma" };
  const [h, p, s] = token.split(".");
  const header = b64urlJson(h);
  const payload = b64urlJson(p);
  if (!header || !payload) return { ok: false, reason: "forma" };
  const alg = typeof header.alg === "string" ? header.alg : "";
  const spec = ALGS[alg];
  if (!spec) return { ok: false, reason: `alg ${alg || "ausente"}` };
  if (!s) return { ok: false, reason: "sin firma" };

  const kid = typeof header.kid === "string" ? header.kid : undefined;
  const candidates = jwks.keys.filter((k) => k.kty === spec.kty && (!k.alg || k.alg === alg) && (kid === undefined || k.kid === kid));
  if (candidates.length === 0) return { ok: false, reason: "clave desconocida" };

  let sig: Uint8Array<ArrayBuffer>;
  try {
    sig = b64urlBytes(s);
  } catch {
    return { ok: false, reason: "forma" };
  }
  const data = new TextEncoder().encode(`${h}.${p}`);
  let valid = false;
  for (const k of candidates) {
    const jwk: JsonWebKey = spec.kty === "EC" ? { kty: "EC", crv: k.crv, x: k.x, y: k.y } : { kty: "RSA", n: k.n, e: k.e };
    try {
      const key = await crypto.subtle.importKey("jwk", jwk, spec.importAlg, false, ["verify"]);
      if (await crypto.subtle.verify(spec.verifyAlg, key, sig, data)) {
        valid = true;
        break;
      }
    } catch {
      // clave mal formada: se prueba la siguiente
    }
  }
  if (!valid) return { ok: false, reason: "firma" };

  const aud = payload.aud;
  const audOk = typeof aud === "string" ? aud === audience : Array.isArray(aud) && aud.includes(audience);
  if (!audOk) return { ok: false, reason: "aud" };
  if (typeof payload.exp !== "number" || payload.exp * 1000 <= now) return { ok: false, reason: "vencido" };
  if (typeof payload.sub !== "string" || !payload.sub) return { ok: false, reason: "sin sub" };
  return { ok: true, claims: payload as JwtClaims };
}

/** De dónde sale el JWKS. La versión real lo pide al proyecto y lo guarda unos minutos. */
export interface JwksSource {
  get(): Promise<Jwks>;
}

/** JWKS por `fetch`, con caché de `ttlMs` (10 minutos por defecto, el plazo de la caché de Supabase). */
export function cachedJwks(url: string, f: typeof fetch, now: () => number, ttlMs = 10 * 60_000): JwksSource {
  let cache: { at: number; jwks: Jwks } | null = null;
  return {
    async get() {
      if (cache && now() - cache.at < ttlMs) return cache.jwks;
      const res = await f(url, { method: "GET" });
      if (!res.ok) throw new Error(`JWKS respondió ${res.status}`);
      const body = (await res.json()) as Jwks;
      if (!body || !Array.isArray(body.keys)) throw new Error("JWKS sin keys");
      cache = { at: now(), jwks: body };
      return body;
    },
  };
}

export type Role = "admin" | "member";
export interface Membership {
  brandId: string;
  role: Role;
}

/** Las marcas de cada persona (`brand_members`) y las invitaciones (`invites`). */
export interface MemberStore {
  listMemberships(userId: string): Promise<Membership[]>;
  /** ¿El email tiene alguna invitación? Decide si se manda el enlace y si se permite crear el usuario. */
  isInvited(email: string): Promise<boolean>;
  /** Pasa las invitaciones sin usar del email a `brand_members` del usuario y les pone `used_at`. */
  redeemInvites(userId: string, email: string, at: string): Promise<void>;
}

export type BrandResolution = { ok: true; brandId: string } | { ok: false; status: 400 | 403; error: string };

/**
 * La marca activa de la persona: la pedida, si es miembro; sin pedido, la única que tiene. Pedir una
 * marca ajena da 403 sin leer nada de ella; varias marcas sin pedido, 400.
 */
export async function resolveBrand(
  store: Pick<MemberStore, "listMemberships">,
  userId: string,
  requestedBrand: string | null,
): Promise<BrandResolution> {
  const mine = await store.listMemberships(userId);
  if (requestedBrand) {
    return mine.some((m) => m.brandId === requestedBrand)
      ? { ok: true, brandId: requestedBrand }
      : { ok: false, status: 403, error: "sin acceso a esa marca" };
  }
  if (mine.length === 1) return { ok: true, brandId: mine[0].brandId };
  return mine.length === 0
    ? { ok: false, status: 403, error: "sin marcas asignadas" }
    : { ok: false, status: 400, error: "elegí una marca" };
}

export const normalizeEmail = (email: string): string => email.trim().toLowerCase();
export const isEmail = (email: string): boolean => email.length <= 254 && /^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/.test(email);

/** En memoria, para tests y el servidor local. */
export function memoryMemberStore(): MemberStore & {
  invite(email: string, brandId: string, role?: Role): void;
  addMember(userId: string, brandId: string, role?: Role): void;
  dump(): {
    members: { userId: string; brandId: string; role: Role }[];
    invites: { email: string; brandId: string; role: Role; usedAt: string | null }[];
  };
} {
  const members: { userId: string; brandId: string; role: Role }[] = [];
  const invites: { email: string; brandId: string; role: Role; usedAt: string | null }[] = [];
  const add = (userId: string, brandId: string, role: Role) => {
    if (!members.some((m) => m.userId === userId && m.brandId === brandId)) members.push({ userId, brandId, role });
  };
  return {
    invite(email, brandId, role = "member") {
      invites.push({ email: normalizeEmail(email), brandId, role, usedAt: null });
    },
    addMember(userId, brandId, role = "member") {
      add(userId, brandId, role);
    },
    async listMemberships(userId) {
      return members.filter((m) => m.userId === userId).map((m) => ({ brandId: m.brandId, role: m.role }));
    },
    async isInvited(email) {
      return invites.some((i) => i.email === normalizeEmail(email));
    },
    async redeemInvites(userId, email, at) {
      for (const i of invites) {
        if (i.email !== normalizeEmail(email) || i.usedAt) continue;
        add(userId, i.brandId, i.role);
        i.usedAt = at;
      }
    },
    dump: () => ({ members: members.map((m) => ({ ...m })), invites: invites.map((i) => ({ ...i })) }),
  };
}
