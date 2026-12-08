// Prueba descartable: canjea el código de autorización de Tiendanube por un token y lo guarda en .env.
// Uso: node --env-file=.env scripts/spike/tn-exchange.mjs <code>
// No imprime el token. El código vale 5 minutos y se usa una sola vez.
import { appendFileSync } from "node:fs";
const code = process.argv[2];
if (!code) { console.error("Falta el código: node --env-file=.env scripts/spike/tn-exchange.mjs <code>"); process.exit(1); }
const r = await fetch("https://www.tiendanube.com/apps/authorize/token", {
  method: "POST",
  headers: { "Content-Type": "application/json", "User-Agent": "Risvian Growth OS dev (contacto en el panel de partners)" },
  body: JSON.stringify({ client_id: process.env.TN_CLIENT_ID, client_secret: process.env.TN_CLIENT_SECRET, grant_type: "authorization_code", code }),
});
const j = await r.json();
if (!r.ok || !j.access_token) { console.error("Error:", j.error_description ?? j.error ?? r.status); process.exit(1); }
appendFileSync(".env", `TN_ACCESS_TOKEN=${j.access_token}\nTN_STORE_ID=${j.user_id}\n`);
console.log(`Token guardado en .env. Tienda ${j.user_id}. Permisos: ${j.scope}`);
