// Invita a una persona a una marca: crea su usuario de Supabase Auth (email confirmado) y la fila de `invites`.
// Lee SUPABASE_URL y SUPABASE_SERVICE_KEY del entorno; no imprime claves.
// Uso: node --experimental-strip-types --env-file=.env scripts/invite-user.ts <email> <brand_id uuid> [admin|member]
import { inviteUser, parseInviteArgs } from "../workers/api/src/invite.ts";

const input = parseInviteArgs(process.argv.slice(2));
if (typeof input === "string") {
  console.error(`Uso: invite-user.ts <email> <brand_id uuid> [admin|member] — ${input}`);
  process.exit(2);
}
const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_KEY;
if (!url || !key) {
  console.error("Faltan SUPABASE_URL o SUPABASE_SERVICE_KEY en el entorno.");
  process.exit(2);
}
const r = await inviteUser(input, { url, key, fetch: (i, init) => fetch(i, init) });
if (!r.ok) {
  console.error(`No se pudo invitar: ${r.error}`);
  process.exit(1);
}
console.log(`Invitación lista para ${r.email} (${r.userCreated ? "usuario creado" : "el usuario ya existía"}). Ya puede pedir su enlace en el panel.`);
