// Llamadas al Graph API de Meta. Fuentes y versión: docs/research/2026-12-08-meta-oauth.md
export const GRAPH_VERSION = "v27.0";
export const DIALOG_URL = `https://www.facebook.com/${GRAPH_VERSION}/dialog/oauth`;
export const TOKEN_URL = `https://graph.facebook.com/${GRAPH_VERSION}/oauth/access_token`;

export interface MetaToken {
  accessToken: string;
  /** Segundos hasta el vencimiento, si Meta lo informa. */
  expiresIn?: number;
}

export interface MetaApp {
  appId: string;
  appSecret: string;
}

async function call(fetchFn: typeof fetch, params: Record<string, string>): Promise<MetaToken> {
  const res = await fetchFn(`${TOKEN_URL}?${new URLSearchParams(params)}`);
  if (!res.ok) throw new Error("meta");
  const body = (await res.json()) as { access_token?: unknown; expires_in?: unknown };
  if (typeof body.access_token !== "string" || !body.access_token) throw new Error("meta");
  return { accessToken: body.access_token, expiresIn: typeof body.expires_in === "number" ? body.expires_in : undefined };
}

/** Código -> token corto. */
export const exchangeCode = (f: typeof fetch, app: MetaApp, redirectUri: string, code: string) =>
  call(f, { client_id: app.appId, client_secret: app.appSecret, redirect_uri: redirectUri, code });

/** Token corto (o de larga duración aún vigente) -> token de larga duración. */
export const extendToken = (f: typeof fetch, app: MetaApp, token: string) =>
  call(f, { grant_type: "fb_exchange_token", client_id: app.appId, client_secret: app.appSecret, fb_exchange_token: token });
