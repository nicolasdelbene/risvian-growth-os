const enc = new TextEncoder();
const b64u = (u: Uint8Array): string => btoa(String.fromCharCode(...u)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = (s: string): Uint8Array => {
  const p = s.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (s.length % 4)) % 4);
  return Uint8Array.from(atob(p), (c) => c.charCodeAt(0));
};

export const STATE_TTL_MS = 10 * 60 * 1000;

const hmacKey = (secret: string) =>
  crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);

/** `state` = `<payload b64url>.<firma HMAC-SHA256 b64url>`; el payload lleva marca, nonce y vencimiento. */
export async function signState(secret: string, brand: string, now: number, ttlMs = STATE_TTL_MS): Promise<string> {
  const payload = b64u(enc.encode(JSON.stringify({ b: brand, e: now + ttlMs, n: b64u(crypto.getRandomValues(new Uint8Array(12))) })));
  const sig = await crypto.subtle.sign("HMAC", await hmacKey(secret), enc.encode(payload));
  return `${payload}.${b64u(new Uint8Array(sig))}`;
}

/** Devuelve la marca si la firma es válida y no venció; si no, `null`. Nunca lanza. */
export async function verifyState(secret: string, state: string, now: number): Promise<{ brand: string } | null> {
  try {
    const parts = state.split(".");
    if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
    const [payload, sig] = parts;
    const ok = await crypto.subtle.verify("HMAC", await hmacKey(secret), unb64u(sig), enc.encode(payload));
    if (!ok) return null;
    const data = JSON.parse(new TextDecoder().decode(unb64u(payload))) as { b?: unknown; e?: unknown };
    if (typeof data.b !== "string" || typeof data.e !== "number" || now > data.e) return null;
    return { brand: data.b };
  } catch {
    return null;
  }
}
