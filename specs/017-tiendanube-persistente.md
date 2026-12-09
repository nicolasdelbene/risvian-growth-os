---
spec: 017
type: feature
status: aprobada
agent: complete-spec
depends_on: 004, 012, 015
---

# 017 · Tiendanube: token persistente y punto de entrada del Worker

## Objetivo

Que `workers/tiendanube` se pueda desplegar y funcione: sirve el callback de autorización y los 3 webhooks de privacidad, guarda el token cifrado en la base (hoy lo guarda en memoria y lo pierde al reiniciar) y `store-redact` lo borra de la base.

## Reglas

- `export default { fetch }` si falta, con `GET /health` sin datos sensibles. Sin dependencias nuevas; `fetch` y almacenamiento inyectados; los tests no usan red.
- El `TokenStore` guarda en `brand_credentials` (`source = 'tiendanube'`, `store_or_account_id` = id de la tienda) con el cifrado común `src/crypto/credentials.ts`; el proceso diario lo lee sin cambios (mismo formato).
- Como `brand_credentials` se indexa por `brand_id`, el callback necesita saber la marca: `GET /oauth/tiendanube/start?brand=<uuid>` redirige al diálogo de Tiendanube con un `state` firmado (HMAC con el secreto de la app, vence en 10 minutos) que lleva el `brand_id`; el callback valida el `state` y guarda para esa marca. Sin `state` válido: 400 sin llamar a Tiendanube.
- `store-redact` borra la credencial cuya `store_or_account_id` coincide, aunque llegue desordenada respecto de otros eventos; con firma inválida responde 401 y no toca la base.
- Ningún secreto, token, código ni `state` válido aparece en respuestas, logs ni errores. Repo público: valores sintéticos.
- Se mantiene lo ya decidido sobre la firma (hex, cabecera `x-linkedstore-hmac-sha256`); el abierto sobre su codificación sigue declarado.

## Alcance

- `workers/tiendanube/src/{index,store-supabase,state}.ts` y ajustes a `oauth.ts`/`webhooks.ts`; pruebas nuevas en archivos propios sin cambiar los conteos exactos de los chequeos existentes.
- `workers/tiendanube/wrangler.toml` coherente con `docs/deploy.md`; actualizar `docs/deploy.md` y `docs/deploy-checklist.md` en lo que cambie.

Fuera de alcance: desplegar, registrar URLs en el portal de Tiendanube, publicación de la app.

## Criterios de aceptación

Cada uno tiene su chequeo en `evals/run.sh`.

1. Los tests nuevos de `workers/tiendanube/` pasan y los existentes siguen pasando.
2. `export default` expone `fetch`; `GET /health` 200 sin datos sensibles; ruta desconocida 404.
3. `start` redirige con `state` firmado verificable; el callback con `state` válido guarda una fila cifrada en `brand_credentials` (no contiene el token en claro) que `workers/daily` descifra (test cruzado).
4. Callback con `state` inválido, vencido o de otra firma: 400 sin llamar a Tiendanube ni a la base.
5. `store-redact` con firma válida borra la fila de esa tienda; con firma inválida, 401 y la fila sigue.
6. `customers-redact` y `customers-data-request`: 200 con firma válida y 401 con inválida, sin guardar datos personales.
7. Los valores de prueba no aparecen en respuestas ni logs.
8. `wrangler.toml` sin secretos; el manual menciona los secretos del Worker.

## Capability changes

Modifica `tiendanube-connection` (formato exacto de `capabilities/README.md`).

## Cierre

`status: implementada`, spec en `specs/done/`, `ARCHITECTURE.md` actualizado, decisiones en `decisions.md`, trailer `Listo-para-merge: si`.
