// Alta de una invitación (spec 011): crea el usuario de Supabase Auth con el email ya confirmado, si no
// existe, y guarda la fila de `invites`. Usa la clave de servicio; nunca la devuelve ni la imprime.
import { isEmail, normalizeEmail, type Role } from "./auth.ts";

export interface InviteInput {
  email: string;
  brandId: string;
  role: Role;
}

export type InviteResult = { ok: true; email: string; userCreated: boolean } | { ok: false; error: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseInviteArgs(args: string[]): InviteInput | string {
  const [email = "", brandId = "", role = "member"] = args;
  if (!isEmail(normalizeEmail(email))) return "email inválido";
  if (!UUID.test(brandId)) return "brand_id tiene que ser un uuid";
  if (role !== "admin" && role !== "member") return "rol: admin o member";
  return { email: normalizeEmail(email), brandId, role };
}

export async function inviteUser(input: InviteInput, opts: { url: string; key: string; fetch: typeof fetch }): Promise<InviteResult> {
  const base = opts.url.replace(/\/+$/, "");
  const headers = { apikey: opts.key, Authorization: `Bearer ${opts.key}`, "Content-Type": "application/json" };

  // 1. Usuario de Auth con el email confirmado. 422 (email_exists) significa que ya existía.
  let userCreated = false;
  try {
    const res = await opts.fetch(`${base}/auth/v1/admin/users`, {
      method: "POST",
      headers,
      body: JSON.stringify({ email: input.email, email_confirm: true }),
    });
    if (res.ok) userCreated = true;
    else if (res.status !== 422) return { ok: false, error: `Supabase Auth respondió ${res.status} al crear el usuario` };
  } catch {
    return { ok: false, error: "Supabase Auth no respondió" };
  }

  // 2. La invitación. Repetirla para la misma marca no duplica.
  try {
    const res = await opts.fetch(`${base}/rest/v1/invites?on_conflict=email,brand_id`, {
      method: "POST",
      headers: { ...headers, Prefer: "resolution=ignore-duplicates,return=minimal" },
      body: JSON.stringify([{ email: input.email, brand_id: input.brandId, role: input.role }]),
    });
    if (!res.ok) return { ok: false, error: `la base respondió ${res.status} al guardar la invitación` };
  } catch {
    return { ok: false, error: "la base no respondió" };
  }
  return { ok: true, email: input.email, userCreated };
}
