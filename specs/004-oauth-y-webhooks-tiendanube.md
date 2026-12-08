---
spec: 004
type: feature
status: aprobada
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

El agente escribe la sección en el formato exacto de `capabilities/README.md`: agrega la capacidad `tiendanube-connection`.

## Cierre

`status: implementada`, spec en `specs/done/`, `ARCHITECTURE.md` actualizado, trailer `Listo-para-merge: si`. Desplegar y registrar las URLs en el portal de Tiendanube lo hace la persona.
