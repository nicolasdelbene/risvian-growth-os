---
spec: 004
type: feature
status: implementada
agent: complete-spec
depends_on: 001
---

# 004 · Conexión por botón y webhooks de privacidad de Tiendanube

## Objetivo

Los endpoints que Tiendanube exige para publicar la app y que reemplazan el copiado manual del código de autorización: la dirección que recibe el código y guarda el token, y los 3 webhooks de privacidad. Funciones puras sobre `Request`/`Response`, listas para montar en un Cloudflare Worker, sin red ni base real.

## Reglas

- Cloudflare Worker en TypeScript sin dependencias; `fetch` y el almacenamiento se inyectan.
- Los tokens se guardan cifrados (AES-GCM con Web Crypto, clave en variable de entorno); el almacenamiento es la interfaz `TokenStore` (hoy en memoria; luego Supabase).
- Los webhooks verifican la firma HMAC-SHA256 con el secreto de la app antes de hacer nada; firma inválida responde 401 y no toca el almacenamiento.
- Ningún secreto, token ni código aparece en respuestas, logs ni errores.
- No se guardan datos personales de clientes finales. Los webhooks de clientes solo confirman recepción.
- El repo es público: valores de prueba sintéticos.

## Alcance

Directorio `workers/tiendanube/`:

- `src/crypto.ts`: `encrypt(plain, key)` / `decrypt(blob, key)` y `verifyHmac(body, signature, secret)`.
- `src/store.ts`: `TokenStore {save(storeId, token), get(storeId), remove(storeId)}` y `memoryStore()`.
- `src/oauth.ts`: `handleCallback(req, deps)` para `GET /oauth/tiendanube/callback?code=…`: intercambia el código por token contra el endpoint de Tiendanube (inyectado), guarda cifrado, responde una página HTML breve de confirmación en español. Sin `code` responde 400; error del intercambio responde 502 sin filtrar detalle.
- `src/webhooks.ts`: `POST /webhooks/tiendanube/store-redact` (borra el token de esa tienda), `/customers-redact` y `/customers-data-request` (responden 200 sin datos personales).
- `src/index.ts`: router `fetch(req, env)` que une todo.
- `wrangler.toml` de ejemplo con los nombres de variables (sin valores).
- `docs/research/`: nota breve con el formato real de cada webhook y de la firma según la documentación pública de Tiendanube, con la URL fuente.

Fuera de alcance: despliegue, Supabase real, Meta (spec aparte), pantallas de la app.

## Criterios de aceptación

Cada uno tiene su chequeo en `evals/run.sh`.

1. Los tests de `workers/tiendanube/` pasan con `node --experimental-strip-types --test`.
2. `encrypt`/`decrypt` hacen ida y vuelta, y `decrypt` con otra clave falla.
3. `verifyHmac` acepta una firma correcta y rechaza una alterada.
4. El callback con código válido (fetch fake) guarda el token cifrado (el valor guardado no contiene el token en claro) y responde 200.
5. El callback sin `code` responde 400; con falla del intercambio responde 502 y la respuesta no contiene el detalle del error.
6. `store-redact` con firma válida borra el token; con firma inválida responde 401 y el token sigue.
7. `customers-redact` y `customers-data-request` responden 200 con firma válida y 401 con inválida.
8. Los valores de prueba (token, secreto, clave) no aparecen en ninguna respuesta ni mensaje de error.
9. `wrangler.toml` existe y no contiene valores de secretos.

## Capability changes

### tiendanube-connection · ADDED
Purpose: Conectar una tienda de Tiendanube con un botón (guardando su token cifrado) y atender los webhooks de privacidad que exige la plataforma.

#### Requirement: Cifra y descifra con AES-GCM
`encrypt` y `decrypt` SHALL hacer ida y vuelta con la misma clave y `decrypt` SHALL fallar con otra clave.
Evals: S004-C2

##### Scenario: Otra clave
- WHEN se descifra un dato con una clave distinta de la usada para cifrar
- THEN `decrypt` rechaza

#### Requirement: Verifica la firma HMAC-SHA256
`verifyHmac` SHALL aceptar la firma correcta del cuerpo y SHALL rechazar una firma alterada, vacía o de otro cuerpo.
Evals: S004-C3

##### Scenario: Firma alterada
- WHEN se cambia un carácter de la firma
- THEN `verifyHmac` devuelve `false`

#### Requirement: El callback guarda el token cifrado
`handleCallback` SHALL intercambiar el código por el token, guardarlo cifrado y responder 200 con una página en español.
Evals: S004-C4

##### Scenario: Código válido
- WHEN llega `GET /oauth/tiendanube/callback?code=abc` y el intercambio responde un token
- THEN responde 200 AND el valor guardado no contiene el token en claro

#### Requirement: El callback rechaza lo inválido sin filtrar detalle
`handleCallback` SHALL responder 400 sin `code` y 502 si el intercambio falla, sin incluir el detalle del error.
Evals: S004-C5

##### Scenario: Falla del intercambio
- WHEN el intercambio lanza un error con texto interno
- THEN responde 502 AND el cuerpo no contiene ese texto

#### Requirement: store-redact borra el token solo con firma válida
`POST /webhooks/tiendanube/store-redact` SHALL borrar el token de la tienda con firma válida y SHALL responder 401 sin tocar el almacenamiento con firma inválida.
Evals: S004-C6

##### Scenario: Firma inválida
- WHEN llega `store-redact` con firma inválida
- THEN responde 401 AND el token sigue guardado

#### Requirement: Los webhooks de clientes solo confirman recepción
`customers-redact` y `customers-data-request` SHALL responder 200 sin datos personales con firma válida y 401 con firma inválida.
Evals: S004-C7

##### Scenario: Firma válida
- WHEN llega `customers-data-request` con firma válida
- THEN responde 200 AND el cuerpo no contiene datos del cliente

#### Requirement: Ningún secreto sale en respuestas ni errores
Las respuestas y los errores SHALL no contener el token, el secreto de la app ni la clave de cifrado.
Evals: S004-C8

##### Scenario: Falla con valores sensibles en el error
- WHEN el intercambio falla con un error que menciona el token y el secreto
- THEN ninguna respuesta contiene esos valores

### tiendanube-connection · DIAGRAM

```mermaid
flowchart TD
  A[callback con code] --> B[intercambio del code por token]
  B --> C[encrypt AES-GCM]
  C --> D[TokenStore]
  W[webhook firmado] --> V{verifyHmac}
  V -- invalida --> R401[401]
  V -- store-redact --> E[borra token del TokenStore]
  V -- customers --> R200[200 sin datos personales]
```

## Cierre

`status: implementada`, spec en `specs/done/`, `ARCHITECTURE.md` actualizado, trailer `Listo-para-merge: si`. Desplegar y registrar las URLs en el portal de Tiendanube lo hace la persona.

## Evidencia

Salida de `evals/run.sh` (2026-12-08), criterios de esta spec; el suite completo (S001 incluido) quedó en `18 pasan · 0 fallan`:

```
PASS S004-C1
     | ℹ tests 7 ℹ pass 7 ℹ fail 0 
PASS S004-C2
     | test C2: ℹ pass 1 ℹ fail 0 
PASS S004-C3
     | test C3: ℹ pass 1 ℹ fail 0 
PASS S004-C4
     | test C4: ℹ pass 1 ℹ fail 0 
PASS S004-C5
     | test C5: ℹ pass 1 ℹ fail 0 
PASS S004-C6
     | test C6: ℹ pass 1 ℹ fail 0 
PASS S004-C7
     | test C7: ℹ pass 1 ℹ fail 0 
PASS S004-C8
     | test C8: ℹ pass 1 ℹ fail 0 
PASS S004-C9
     | wrangler.toml existe y solo nombra variables en comentarios
```

Abierto: la codificación del digest de la firma (hexadecimal supuesto) no está declarada en la documentación; ver `docs/research/2026-12-08-tiendanube-webhooks-y-firma.md` y `decisions.md`.
