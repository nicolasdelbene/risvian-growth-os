---
spec: 017
type: feature
status: implementada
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

### tiendanube-connection · DIAGRAM

```mermaid
flowchart TD
  S[GET start con brand] --> SS[state firmado con el secreto de la app, vence en 10 minutos]
  SS --> DLG[dialogo de autorizacion de Tiendanube]
  A[callback con code y state] --> VS{verifyState}
  VS -- invalido o vencido --> R400[400 sin llamar a Tiendanube ni a la base]
  VS -- valido --> B[intercambio del code por token]
  B --> C[encrypt AES-GCM]
  C --> D[TokenStore en brand_credentials]
  W[webhook firmado] --> V{verifyHmac}
  V -- invalida --> R401[401]
  V -- store-redact --> E[borra la fila de la tienda]
  V -- customers --> R200[200 sin datos personales]
  H[GET health] --> R200H[200 ok]
```

### tiendanube-connection · MODIFIED

#### Requirement: El callback guarda el token cifrado
`handleCallback` SHALL validar el `state`, intercambiar el código por el token, guardarlo cifrado en `brand_credentials` para la marca del `state` (`source = 'tiendanube'`, `store_or_account_id` = id de la tienda) y responder 200 con una página en español.
Evals: S004-C4, S017-C3

##### Scenario: Código válido
- WHEN llega `GET /oauth/tiendanube/callback?code=abc&state=<válido>` y el intercambio responde un token
- THEN responde 200 AND la fila guardada no contiene el token en claro AND `workers/daily` la descifra

#### Requirement: El callback rechaza lo inválido sin filtrar detalle
`handleCallback` SHALL responder 400 sin `code` o con `state` ausente, alterado, vencido o de otra firma, sin llamar a Tiendanube ni a la base, y 502 si el intercambio falla, sin incluir el detalle del error.
Evals: S004-C5, S017-C4

##### Scenario: Falla del intercambio
- WHEN el intercambio lanza un error con texto interno
- THEN responde 502 AND el cuerpo no contiene ese texto

##### Scenario: State vencido
- WHEN llega el callback con un `state` de hace 11 minutos
- THEN responde 400 AND no hubo llamadas a Tiendanube ni a la base

#### Requirement: store-redact borra el token solo con firma válida
`POST /webhooks/tiendanube/store-redact` SHALL borrar de `brand_credentials` la fila cuya `store_or_account_id` coincide con la tienda, sea cual sea el orden de llegada respecto de otros eventos, y SHALL responder 401 sin tocar la base con firma inválida.
Evals: S004-C6, S017-C5

##### Scenario: Firma inválida
- WHEN llega `store-redact` con firma inválida
- THEN responde 401 AND la fila sigue guardada

##### Scenario: Evento desordenado
- WHEN llega un `store-redact` de una tienda que no está guardada y después el de una que sí
- THEN el primero responde 200 sin borrar nada AND el segundo borra solo la fila de esa tienda

#### Requirement: Los webhooks de clientes solo confirman recepción
`customers-redact` y `customers-data-request` SHALL responder 200 sin datos personales con firma válida y 401 con firma inválida, sin guardar datos personales.
Evals: S004-C7, S017-C6

##### Scenario: Firma válida
- WHEN llega `customers-data-request` con firma válida
- THEN responde 200 AND el cuerpo no contiene datos del cliente

#### Requirement: Ningún secreto sale en respuestas ni errores
Las respuestas, los logs y los errores SHALL no contener el token, el secreto de la app, la clave de cifrado, la clave de servicio ni un `state` válido; el `state` solo viaja en el `location` de `start`.
Evals: S004-C8, S017-C7

##### Scenario: Falla con valores sensibles en el error
- WHEN el intercambio o la base fallan con un error que menciona el token y los secretos
- THEN ninguna respuesta ni log contiene esos valores

### tiendanube-connection · ADDED

#### Requirement: El Worker expone fetch y un health sin datos sensibles
El `export default` SHALL exponer `fetch`; `GET /health` SHALL responder 200 `{"ok":true}` sin datos sensibles y una ruta desconocida SHALL responder 404.
Evals: S017-C2

##### Scenario: Health y ruta desconocida
- WHEN llega `GET /health` y después `GET /otra`
- THEN el primero responde 200 con `{"ok":true}` AND el segundo responde 404

#### Requirement: start redirige con un state firmado que lleva la marca
`GET /oauth/tiendanube/start?brand=<uuid>` SHALL redirigir (302) al diálogo de autorización de Tiendanube con un `state` firmado con el secreto de la app que vence a los 10 minutos y lleva la marca, y SHALL responder 400 si `brand` falta o no es un uuid.
Evals: S017-C3

##### Scenario: Marca válida
- WHEN llega `GET /oauth/tiendanube/start?brand=<uuid>`
- THEN responde 302 a `www.tiendanube.com/apps/<id de la app>/authorize` con un `state` que `verifyState` acepta

## Cierre

`status: implementada`, spec en `specs/done/`, `ARCHITECTURE.md` actualizado, decisiones en `decisions.md`, trailer `Listo-para-merge: si`.

## Evidencia

Corrida de `evals/run.sh` en la rama: `123 pasan · 0 fallan` (antes de la spec: `115 pasan`; los chequeos previos siguen pasando).

| Criterio | Chequeo | Resultado |
|---|---|---|
| 1 | `S017-C1`: `workers/tiendanube/` completo (7 tests existentes + 6 nuevos) | PASS, `tests 13 · pass 13 · fail 0` |
| 2 | `S017-C2`: `persist.test.ts` test `P2` (default export, `/health`, 404) | PASS |
| 3 | `S017-C3`: test `P3` (start, callback guarda fila cifrada, `workers/daily` la descifra con `loadBrandCredentials`) | PASS |
| 4 | `S017-C4`: test `P4` (7 `state` inválidos, 400, 0 llamadas a Tiendanube y a la base) | PASS |
| 5 | `S017-C5`: test `P5` (401 con firma inválida y la fila sigue; borrado desordenado e idempotente) | PASS |
| 6 | `S017-C6`: test `P6` | PASS |
| 7 | `S017-C7`: test `P7` (respuestas, cabeceras y `console.*` espiados) | PASS |
| 8 | `S017-C8`: `wrangler.toml` sin valores; el manual lista los 4 secretos y `SUPABASE_URL` de tiendanube | PASS |

## Notas de implementación

- Los tests existentes `C4`, `C5` y `C8` de `worker.test.ts` mandaban el callback sin `state`; la regla nueva (400 sin `state` válido) obliga a que lo lleven. Se cambió solo el helper `cb`; los 7 tests y sus nombres no cambian.
- `TokenStore.save` suma un tercer parámetro opcional `brandId`; el almacén de Supabase lo exige.
- El Worker de `tiendanube` importa `rest` de `workers/daily/src/rest.ts` (mismo cliente PostgREST, errores genéricos).
- Si no hay almacén inyectado ni `SUPABASE_URL`/`SUPABASE_SERVICE_KEY`, el callback y los webhooks responden 503 sin detalle; `/health` y `start` no necesitan base.
- Un fallo de la base en `store-redact` responde 500 genérico para que Tiendanube reintente.
- `scripts/deploy.sh` exige `SUPABASE_URL` también para `tiendanube`.
- `/health` de `tiendanube` no es alcanzable por `api.risvian.com/health` (esa ruta es de `api`); se verifica en su `workers.dev`.
- Abierto: la codificación de la firma del webhook (hex) sigue sin confirmarse (`docs/research/2026-12-08-tiendanube-webhooks-y-firma.md`). La URL del diálogo `apps/<id>/authorize` no se probó contra Tiendanube (sin red).
