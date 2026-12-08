import { encryptCredential } from "../../../src/crypto/credentials.ts";
import { rest } from "./rest.ts";

export const SEED_VARS = [
  "SUPABASE_URL",
  "SUPABASE_SERVICE_KEY",
  "CRED_ENC_KEY",
  "TN_STORE_ID",
  "TN_ACCESS_TOKEN",
  "META_AD_ACCOUNT_ID",
  "META_ACCESS_TOKEN",
] as const;

/** `KEY=valor` por línea; ignora comentarios y comillas externas. */
export function parseEnv(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!m) continue;
    out[m[1]] = m[2].replace(/^(["'])(.*)\1$/, "$2");
  }
  return out;
}

/**
 * Cifra y guarda (upsert) las credenciales de Tiendanube y Meta de una marca, con estado `ok`.
 * Devuelve solo nombres: las variables que faltan o las fuentes cargadas. Nunca valores.
 */
export async function seedBrandCredentials(args: {
  env: Record<string, string | undefined>;
  brandId: string;
  fetch: typeof fetch;
  now?: () => Date;
}): Promise<{ missing: string[]; loaded: string[] }> {
  const missing = SEED_VARS.filter((k) => !args.env[k]);
  if (missing.length > 0) return { missing, loaded: [] };
  const e = args.env as Record<(typeof SEED_VARS)[number], string>;
  const at = (args.now ?? (() => new Date()))().toISOString();
  const rows = [
    { source: "tiendanube", token: e.TN_ACCESS_TOKEN, id: e.TN_STORE_ID },
    { source: "meta", token: e.META_ACCESS_TOKEN, id: e.META_AD_ACCOUNT_ID },
  ];
  const body = [];
  for (const r of rows) {
    body.push({
      brand_id: args.brandId,
      source: r.source,
      ciphertext: await encryptCredential(r.token, e.CRED_ENC_KEY),
      store_or_account_id: r.id,
      status: "ok",
      updated_at: at,
    });
  }
  const call = rest({ url: e.SUPABASE_URL, key: e.SUPABASE_SERVICE_KEY, fetch: args.fetch });
  await call("brand_credentials", "?on_conflict=brand_id,source", {
    method: "POST",
    body,
    prefer: "resolution=merge-duplicates,return=minimal",
  });
  return { missing: [], loaded: ["tiendanube", "meta"] };
}
