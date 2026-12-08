import type { BrandDirectory, CredentialStatus, Source } from "./directory.ts";

// AES-256-GCM con Web Crypto. Formato guardado: base64(iv de 12 bytes || cifrado), igual que workers/tiendanube.
const enc = new TextEncoder();
const dec = new TextDecoder();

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

/** La clave (`CRED_ENC_KEY`) son 32 bytes en base64. */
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

export async function encryptCredential(plain: string, key: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aesKey(key), enc.encode(plain)));
  const out = new Uint8Array(iv.length + ct.length);
  out.set(iv);
  out.set(ct, iv.length);
  return b64encode(out);
}

/** Lanza un error genérico si la clave no es la correcta o el dato fue alterado. */
export async function decryptCredential(blob: string, key: string): Promise<string> {
  const k = await aesKey(key);
  try {
    const raw = b64decode(blob);
    if (raw.length < 13) throw new Error();
    return dec.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: raw.slice(0, 12) }, k, raw.slice(12)));
  } catch {
    throw new Error("no se pudo descifrar la credencial");
  }
}

export interface Credential {
  id: string;
  token: string;
  status: CredentialStatus;
}

export interface BrandCredentials {
  tiendanube?: Credential;
  meta?: Credential;
  /** Fuentes sin credencial usable, con el motivo. Nunca lleva valores. */
  problems: string[];
}

const LABEL: Record<Source, string> = { tiendanube: "Tiendanube", meta: "Meta" };

/** Lee y descifra las credenciales de una marca. Una fuente que falta o no se descifra queda en `problems`. */
export async function loadBrandCredentials(client: BrandDirectory, key: string, brandId: string): Promise<BrandCredentials> {
  const rows = await client.listCredentials(brandId);
  const out: BrandCredentials = { problems: [] };
  for (const source of ["tiendanube", "meta"] as const) {
    const row = rows.find((r) => r.source === source);
    if (!row) {
      out.problems.push(`faltan credenciales de ${LABEL[source]}`);
      continue;
    }
    try {
      out[source] = { id: row.storeOrAccountId, token: await decryptCredential(row.ciphertext, key), status: row.status };
    } catch {
      out.problems.push(`no se pudieron descifrar las credenciales de ${LABEL[source]}`);
    }
  }
  return out;
}
