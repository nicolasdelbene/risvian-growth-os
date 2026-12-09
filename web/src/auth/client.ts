// Cliente mínimo del ingreso por email, sin librería. Habla solo con el Worker del API (`/auth/*`, `/api/me`),
// que es quien llama a Supabase Auth: el navegador no lleva ninguna clave ni la URL del proyecto.
// Junto con data/apiProvider.ts, el único archivo de web/src que hace llamadas de red.
import type { StoredSession } from "./session.ts";

export type Fail = "red" | "servidor";
export type SessionResult = Omit<StoredSession, "lastActivity"> | "vencido" | Fail;
export interface MyBrand {
  id: string;
  name: string;
  role: string;
}
export type MeResult = { email: string | null; brands: MyBrand[] } | "no-autorizado" | Fail;

export interface AuthClient {
  requestLink(email: string, codeChallenge: string): Promise<"ok" | "invalido" | Fail>;
  exchange(code: string, verifier: string): Promise<SessionResult>;
  refresh(refreshToken: string): Promise<SessionResult>;
  logout(accessToken: string): Promise<void>;
  me(accessToken: string): Promise<MeResult>;
}

const browserFetch: typeof fetch = (input, init) => globalThis.fetch(input, init);

export function createAuthClient(opts: { baseUrl: string; fetch?: typeof fetch }): AuthClient {
  const base = opts.baseUrl.replace(/\/+$/, "");
  const send = opts.fetch ?? browserFetch;

  async function call(path: string, init: RequestInit): Promise<Response | "red"> {
    try {
      return await send(`${base}${path}`, init);
    } catch {
      return "red";
    }
  }
  const post = (path: string, body: unknown) =>
    call(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

  async function session(res: Response | "red"): Promise<SessionResult> {
    if (res === "red") return "red";
    if (res.status === 401 || res.status === 400) return "vencido";
    if (!res.ok) return "servidor";
    try {
      const b = (await res.json()) as Record<string, unknown>;
      if (typeof b.accessToken !== "string" || typeof b.refreshToken !== "string") return "servidor";
      return { accessToken: b.accessToken, refreshToken: b.refreshToken, expiresAt: Number(b.expiresAt) || 0, email: typeof b.email === "string" ? b.email : null };
    } catch {
      return "servidor";
    }
  }

  return {
    async requestLink(email, codeChallenge) {
      const res = await post("/auth/link", { email, codeChallenge });
      if (res === "red") return "red";
      if (res.status === 400) return "invalido";
      return res.ok ? "ok" : "servidor";
    },
    exchange: async (code, verifier) => session(await post("/auth/session", { code, verifier })),
    refresh: async (refreshToken) => session(await post("/auth/refresh", { refreshToken })),
    async logout(accessToken) {
      await call("/auth/logout", { method: "POST", headers: { Authorization: `Bearer ${accessToken}` } });
    },
    async me(accessToken) {
      const res = await call("/api/me", { headers: { Authorization: `Bearer ${accessToken}` } });
      if (res === "red") return "red";
      if (res.status === 401) return "no-autorizado";
      if (!res.ok) return "servidor";
      try {
        const b = (await res.json()) as { email?: unknown; brands?: unknown };
        if (!Array.isArray(b.brands)) return "servidor";
        const brands = (b.brands as Record<string, unknown>[])
          .filter((x) => typeof x.id === "string" && typeof x.name === "string")
          .map((x) => ({ id: String(x.id), name: String(x.name), role: typeof x.role === "string" ? x.role : "member" }));
        return { email: typeof b.email === "string" ? b.email : null, brands };
      } catch {
        return "servidor";
      }
    },
  };
}
