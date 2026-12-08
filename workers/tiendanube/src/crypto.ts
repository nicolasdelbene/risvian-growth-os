const enc = new TextEncoder();
const dec = new TextDecoder();

function b64encode(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}
function b64decode(text: string): Uint8Array {
  const s = atob(text);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

// La clave es 32 bytes en base64 (AES-256-GCM).
async function aesKey(key: string): Promise<CryptoKey> {
  const raw = b64decode(key);
  if (raw.length !== 32) throw new Error("clave de cifrado inválida");
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}

// Devuelve base64(iv || ciphertext).
export async function encrypt(plain: string, key: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aesKey(key), enc.encode(plain)));
  const out = new Uint8Array(iv.length + ct.length);
  out.set(iv);
  out.set(ct, iv.length);
  return b64encode(out);
}

export async function decrypt(blob: string, key: string): Promise<string> {
  const raw = b64decode(blob);
  if (raw.length < 13) throw new Error("dato cifrado inválido");
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: raw.slice(0, 12) }, await aesKey(key), raw.slice(12));
  return dec.decode(pt);
}

// Firma: HMAC-SHA256 del cuerpo crudo con el secreto de la app, en hexadecimal.
export async function verifyHmac(body: string, signature: string, secret: string): Promise<boolean> {
  if (!signature || !/^[0-9a-fA-F]{64}$/.test(signature)) return false;
  const k = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  const sig = new Uint8Array(signature.match(/../g)!.map((h) => parseInt(h, 16)));
  return crypto.subtle.verify("HMAC", k, sig, enc.encode(body));
}
