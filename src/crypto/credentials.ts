// AES-256-GCM con Web Crypto: la única implementación de cifrado de credenciales del repo.
// La clave llega por parámetro (`CRED_ENC_KEY`, `TOKEN_ENC_KEY` o `TOKEN_KEY`): son 32 bytes en base64.
// Formatos guardados (no cambian):
//   "concat": base64(iv de 12 bytes || cifrado), el de workers/daily y workers/tiendanube.
//   "dotted": `<iv en base64>.<cifrado en base64>`, el de workers/meta.
// El descifrado reconoce los dos: el punto no existe en el alfabeto base64.
const enc = new TextEncoder();
const dec = new TextDecoder();

export type CredentialFormat = "concat" | "dotted";

function b64encode(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}
function b64decode(text: string): Uint8Array<ArrayBuffer> {
  const s = atob(text);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

async function aesKey(key: string): Promise<CryptoKey> {
  let raw: Uint8Array<ArrayBuffer>;
  try {
    raw = b64decode(key);
  } catch {
    throw new Error("clave de cifrado inválida");
  }
  if (raw.length !== 32) throw new Error("clave de cifrado inválida");
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function encryptCredential(plain: string, key: string, format: CredentialFormat = "concat"): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aesKey(key), enc.encode(plain)));
  if (format === "dotted") return `${b64encode(iv)}.${b64encode(ct)}`;
  const out = new Uint8Array(iv.length + ct.length);
  out.set(iv);
  out.set(ct, iv.length);
  return b64encode(out);
}

/** Lanza un error genérico si la clave no es la correcta o el dato fue alterado. */
export async function decryptCredential(blob: string, key: string): Promise<string> {
  const k = await aesKey(key);
  try {
    let iv: Uint8Array<ArrayBuffer>;
    let ct: Uint8Array<ArrayBuffer>;
    if (blob.includes(".")) {
      const [a, b, ...rest] = blob.split(".");
      if (!a || !b || rest.length) throw new Error();
      iv = b64decode(a);
      ct = b64decode(b);
    } else {
      const raw = b64decode(blob);
      if (raw.length < 13) throw new Error();
      iv = raw.slice(0, 12);
      ct = raw.slice(12);
    }
    return dec.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv }, k, ct));
  } catch {
    throw new Error("no se pudo descifrar la credencial");
  }
}
