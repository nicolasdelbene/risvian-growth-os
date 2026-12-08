// Genera un token de acceso para una marca e imprime el token (para pegarlo en el panel) y el SQL
// que guarda solo su hash. No escribe en ninguna base: el SQL lo corre la persona.
// Uso: node --experimental-strip-types workers/api/scripts/new-token.ts <brand_id uuid>
import { hashToken } from "../src/auth.ts";

const brandId = process.argv[2] ?? "";
if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(brandId)) {
  console.error("Uso: new-token.ts <brand_id uuid>");
  process.exit(2);
}
const token = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url");
console.log(`Token (se muestra una sola vez; pegalo en la pantalla de acceso del panel):\n${token}\n`);
console.log("SQL para la base:");
console.log(`insert into brand_access (brand_id, token_hash) values ('${brandId}', '${await hashToken(token)}');`);
