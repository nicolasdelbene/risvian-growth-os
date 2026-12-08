import { test } from "node:test";
import assert from "node:assert/strict";
import { decryptCredential, encryptCredential } from "./credentials.ts";

// Clave sintética de 32 bytes en base64. Los 3 valores fueron cifrados por las implementaciones anteriores
// de workers/daily, workers/tiendanube y workers/meta (esta última con su formato `<iv>.<cifrado>`).
const KEY = "Y2xhdmUtc2ludGV0aWNhLWRlLTMyLWJ5dGVzLW9rISE=";
const LEGACY = {
  daily: ["FqdXOQOhxZz5VYa2koY31roDsId0SnzsfcUs8I2olm+qxrJ7yTfQvKwIhAXzgbc=", "tok-sintetico-daily"],
  tiendanube: ["h8LBHRj/tOVL4WdlONpnmjGIEhciBelkJWnsZvCOi59VP7PO/kCtD5PYeCY=", "tok-sintetico-tn"],
  meta: ["YhuGtBneg0jQetEw.3zF2eMuiW44P9WDSAZ/8LzM/5t6QXiMkMsu8gQ9D1zpeUQ==", "tok-sintetico-meta"],
} as const;

test("C3 el módulo común descifra lo cifrado por cada Worker anterior", async () => {
  for (const [worker, [blob, plain]] of Object.entries(LEGACY)) {
    assert.equal(await decryptCredential(blob, KEY), plain, worker);
  }
});

test("C3b ida y vuelta en los dos formatos; otra clave o un dato alterado fallan sin filtrar", async () => {
  for (const format of ["concat", "dotted"] as const) {
    const blob = await encryptCredential("tok-sintetico", KEY, format);
    assert.equal(blob.includes("."), format === "dotted");
    assert.equal(await decryptCredential(blob, KEY), "tok-sintetico");
    await assert.rejects(decryptCredential(blob, btoa("otra-clave-sintetica-de-32-bytes")), /no se pudo descifrar/);
  }
  await assert.rejects(decryptCredential("AAAA", KEY), (e: Error) => !e.message.includes("tok-"));
  await assert.rejects(encryptCredential("x", "corta"), /clave de cifrado inválida/);
});
