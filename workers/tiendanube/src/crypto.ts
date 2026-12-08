const enc = new TextEncoder();

// Firma: HMAC-SHA256 del cuerpo crudo con el secreto de la app, en hexadecimal.
export async function verifyHmac(body: string, signature: string, secret: string): Promise<boolean> {
  if (!signature || !/^[0-9a-fA-F]{64}$/.test(signature)) return false;
  const k = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  const sig = new Uint8Array(signature.match(/../g)!.map((h) => parseInt(h, 16)));
  return crypto.subtle.verify("HMAC", k, sig, enc.encode(body));
}
