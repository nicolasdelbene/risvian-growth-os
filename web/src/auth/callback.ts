// La vuelta del enlace del email. Con PKCE, Supabase redirige a la URL del panel con `?code=`; si el enlace
// venció o ya se usó, con `error`, `error_code` y `error_description` (en la query o en el fragmento).

export type Callback = { kind: "code"; code: string } | { kind: "error"; code: string } | null;

export function parseCallback(href: string): Callback {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  const params = new URLSearchParams(url.hash.startsWith("#") && !url.hash.startsWith("#/") ? url.hash.slice(1) : "");
  url.searchParams.forEach((v, k) => params.set(k, v)); // la query manda, como en la librería oficial
  if (params.get("error") || params.get("error_code") || params.get("error_description")) {
    return { kind: "error", code: params.get("error_code") || params.get("error") || "desconocido" };
  }
  const code = params.get("code");
  return code ? { kind: "code", code } : null;
}

/** La URL sin los parámetros de la vuelta, para no reintentar el canje al recargar. */
export function cleanCallbackUrl(href: string): string {
  const url = new URL(href);
  for (const k of ["code", "error", "error_code", "error_description"]) url.searchParams.delete(k);
  if (url.hash && !url.hash.startsWith("#/")) url.hash = "";
  return url.toString();
}
