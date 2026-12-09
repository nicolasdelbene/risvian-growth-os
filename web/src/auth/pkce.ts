// PKCE para el enlace al email: el verificador queda en este navegador y solo viaja su SHA-256.
// Mismo método que la librería oficial de Supabase (`s256`, base64url sin relleno).

const b64url = (bytes: Uint8Array): string => {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

/** 64 bytes aleatorios en base64url (86 caracteres, dentro de los 43–128 de RFC 7636). */
export function newVerifier(random: (a: Uint8Array) => Uint8Array = (a) => crypto.getRandomValues(a)): string {
  return b64url(random(new Uint8Array(64)));
}

export async function challengeFor(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return b64url(new Uint8Array(digest));
}
