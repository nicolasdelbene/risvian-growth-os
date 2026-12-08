// La sesión del ingreso por email, en `localStorage` de este navegador. Vence a los 7 días sin uso.
// Cerrar sesión la borra (y el Worker revoca su refresh token).

export interface StoredSession {
  accessToken: string;
  refreshToken: string;
  /** Segundos epoch en que vence el access token. */
  expiresAt: number;
  email: string | null;
  /** Milisegundos epoch del último uso. */
  lastActivity: number;
}

export type KV = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export const SESSION_KEY = "risvian.session";
export const VERIFIER_KEY = "risvian.pkce";
export const BRAND_KEY = "risvian.brand";
export const INACTIVITY_MS = 7 * 24 * 60 * 60 * 1000;

export type SessionState = { status: "none" } | { status: "expired" } | { status: "active"; session: StoredSession };

function parse(raw: string | null): StoredSession | null {
  if (!raw) return null;
  try {
    const s = JSON.parse(raw) as Partial<StoredSession>;
    if (typeof s.accessToken !== "string" || typeof s.refreshToken !== "string" || typeof s.lastActivity !== "number") return null;
    return { accessToken: s.accessToken, refreshToken: s.refreshToken, expiresAt: Number(s.expiresAt) || 0, email: s.email ?? null, lastActivity: s.lastActivity };
  } catch {
    return null;
  }
}

/** Lee la sesión; si pasaron 7 días desde el último uso la borra y avisa que venció. */
export function loadSession(storage: KV, now: number): SessionState {
  const s = parse(storage.getItem(SESSION_KEY));
  if (!s) return { status: "none" };
  if (now - s.lastActivity > INACTIVITY_MS) {
    clearSession(storage);
    return { status: "expired" };
  }
  return { status: "active", session: s };
}

export function saveSession(storage: KV, s: Omit<StoredSession, "lastActivity">, now: number): StoredSession {
  const full = { ...s, lastActivity: now };
  storage.setItem(SESSION_KEY, JSON.stringify(full));
  return full;
}

/** Marca un uso: corre de nuevo el plazo de 7 días. */
export function touchSession(storage: KV, now: number): void {
  const s = parse(storage.getItem(SESSION_KEY));
  if (s) storage.setItem(SESSION_KEY, JSON.stringify({ ...s, lastActivity: now }));
}

export function clearSession(storage: KV): void {
  storage.removeItem(SESSION_KEY);
  storage.removeItem(BRAND_KEY);
  storage.removeItem(VERIFIER_KEY);
}

export const readBrand = (storage: KV): string | null => storage.getItem(BRAND_KEY) || null;
export const saveBrand = (storage: KV, brandId: string): void => storage.setItem(BRAND_KEY, brandId);
