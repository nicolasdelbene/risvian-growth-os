// AES-GCM con WebCrypto. Misma interfaz que se espera de workers/tiendanube/ (spec 004) para unificar después.
const b64 = (u: Uint8Array): string => btoa(String.fromCharCode(...u));
const unb64 = (s: string): Uint8Array => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function importKey(keyB64: string): Promise<CryptoKey> {
  const raw = unb64(keyB64);
  if (raw.length !== 32) throw new Error("clave inválida");
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}

/** Devuelve `<iv>.<cifrado>` en base64. La clave es de 32 bytes en base64. */
export async function encrypt(keyB64: string, plaintext: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await importKey(keyB64), new TextEncoder().encode(plaintext));
  return `${b64(iv)}.${b64(new Uint8Array(ct))}`;
}

export async function decrypt(keyB64: string, payload: string): Promise<string> {
  const [iv, ct] = payload.split(".");
  if (!iv || !ct) throw new Error("payload inválido");
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv) }, await importKey(keyB64), unb64(ct));
  return new TextDecoder().decode(pt);
}
