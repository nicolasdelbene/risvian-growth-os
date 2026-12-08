// Carga cifradas las credenciales de Tiendanube y Meta de una marca en `brand_credentials`.
// Uso: node --experimental-strip-types scripts/seed-brand-credentials.ts --brand <uuid> [--env-file .env]
// Lee el .env local; no imprime ningún valor. La migración 0002 tiene que estar aplicada.
import { readFileSync } from "node:fs";
import { parseEnv, seedBrandCredentials } from "../workers/daily/src/seed.ts";

const arg = (name: string) => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
};

const brandId = arg("--brand");
if (!brandId || !/^[0-9a-f-]{36}$/i.test(brandId)) {
  console.error("Falta --brand <uuid de la marca>");
  process.exit(2);
}

let text: string;
try {
  text = readFileSync(arg("--env-file") ?? ".env", "utf8");
} catch {
  console.error("No se pudo leer el archivo de variables");
  process.exit(1);
}

try {
  const r = await seedBrandCredentials({ env: parseEnv(text), brandId, fetch });
  if (r.missing.length > 0) {
    console.error(`Faltan variables: ${r.missing.join(", ")}`);
    process.exit(1);
  }
  console.log(`Credenciales cargadas (${r.loaded.join(", ")}) para la marca ${brandId}.`);
} catch (e) {
  console.error(`No se pudieron cargar: ${(e as Error).message}`);
  process.exit(1);
}
