import { decryptCredential } from "../../../src/crypto/credentials.ts";
import type { BrandDirectory, CredentialStatus, Source } from "./directory.ts";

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
