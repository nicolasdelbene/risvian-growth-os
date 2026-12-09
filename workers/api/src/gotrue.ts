// Los endpoints de Supabase Auth (GoTrue) que usa el ingreso por enlace al email. Solo `fetch` inyectado,
// sin librería. Fuentes de cada ruta y cuerpo: docs/research/2026-12-08-supabase-auth-otp-pkce-jwks.md
// La clave que viaja acá es la publicable (`SUPABASE_PUBLISHABLE_KEY`); la de servicio no se usa para el login.

export interface Session {
  accessToken: string;
  refreshToken: string;
  /** Segundos epoch en que vence el access token. */
  expiresAt: number;
  email: string | null;
}

export type AuthFailure = "vencido" | "rechazado" | "servicio";

export interface AuthGateway {
  /** POST /auth/v1/otp con PKCE. `createUser` solo es `true` para emails invitados. */
  sendLink(email: string, createUser: boolean, codeChallenge: string): Promise<void>;
  /** POST /auth/v1/token?grant_type=pkce */
  exchange(code: string, verifier: string): Promise<Session | AuthFailure>;
  /** POST /auth/v1/token?grant_type=refresh_token */
  refresh(refreshToken: string): Promise<Session | AuthFailure>;
  /** POST /auth/v1/logout?scope=local: revoca el refresh token de esta sesión. */
  logout(accessToken: string): Promise<void>;
}

/** Códigos de GoTrue que significan "el enlace o el flujo ya no sirve": se pide uno nuevo. */
const EXPIRED = new Set(["otp_expired", "flow_state_expired", "flow_state_not_found", "bad_code_verifier", "refresh_token_not_found", "refresh_token_already_used", "session_expired", "session_not_found"]);

function toSession(body: Record<string, unknown>, now: number): Session | null {
  const at = body.access_token;
  const rt = body.refresh_token;
  if (typeof at !== "string" || typeof rt !== "string") return null;
  const expiresAt = typeof body.expires_at === "number" ? body.expires_at : Math.floor(now / 1000) + (typeof body.expires_in === "number" ? body.expires_in : 3600);
  const user = body.user as Record<string, unknown> | undefined;
  return { accessToken: at, refreshToken: rt, expiresAt, email: typeof user?.email === "string" ? user.email : null };
}

export function supabaseAuthGateway(opts: {
  url: string;
  publishableKey: string;
  /** Adónde vuelve el enlace del email: la URL del panel, cargada en la lista de redirecciones de Supabase. */
  redirectTo: string;
  fetch: typeof fetch;
  now: () => number;
}): AuthGateway {
  const base = `${opts.url.replace(/\/+$/, "")}/auth/v1`;
  const headers = (extra: Record<string, string> = {}) => ({ apikey: opts.publishableKey, "Content-Type": "application/json", ...extra });

  async function token(grant: "pkce" | "refresh_token", body: unknown): Promise<Session | AuthFailure> {
    let res: Response;
    try {
      res = await opts.fetch(`${base}/token?grant_type=${grant}`, { method: "POST", headers: headers(), body: JSON.stringify(body) });
    } catch {
      return "servicio";
    }
    let json: Record<string, unknown> = {};
    try {
      json = (await res.json()) as Record<string, unknown>;
    } catch {
      // cuerpo vacío o no JSON
    }
    if (res.ok) return toSession(json, opts.now()) ?? "servicio";
    if (res.status >= 500) return "servicio";
    const code = typeof json.error_code === "string" ? json.error_code : typeof json.code === "string" ? json.code : "";
    return EXPIRED.has(code) ? "vencido" : "rechazado";
  }

  return {
    async sendLink(email, createUser, codeChallenge) {
      const url = `${base}/otp?redirect_to=${encodeURIComponent(opts.redirectTo)}`;
      const res = await opts.fetch(url, {
        method: "POST",
        headers: headers(),
        body: JSON.stringify({ email, create_user: createUser, code_challenge: codeChallenge, code_challenge_method: "s256", data: {} }),
      });
      if (!res.ok) throw new Error(`otp respondió ${res.status}`);
    },
    exchange: (code, verifier) => token("pkce", { auth_code: code, code_verifier: verifier }),
    refresh: (refreshToken) => token("refresh_token", { refresh_token: refreshToken }),
    async logout(accessToken) {
      await opts.fetch(`${base}/logout?scope=local`, { method: "POST", headers: headers({ Authorization: `Bearer ${accessToken}` }) });
    },
  };
}

/** Para tests y el servidor local: registra los pedidos y nunca manda un email. */
export function memoryAuthGateway(): AuthGateway & { links: { email: string; createUser: boolean; codeChallenge: string }[]; loggedOut: string[] } {
  const links: { email: string; createUser: boolean; codeChallenge: string }[] = [];
  const loggedOut: string[] = [];
  return {
    links,
    loggedOut,
    async sendLink(email, createUser, codeChallenge) {
      links.push({ email, createUser, codeChallenge });
    },
    async exchange() {
      return "vencido";
    },
    async refresh() {
      return "vencido";
    },
    async logout(accessToken) {
      loggedOut.push(accessToken);
    },
  };
}
