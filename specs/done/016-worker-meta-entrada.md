---
spec: 016
type: feature
status: implementada
agent: complete-spec
depends_on: 007, 012, 015
---

# 016 · Punto de entrada del Worker de Meta y token persistente

## Objetivo

Que `workers/meta` se pueda desplegar y funcione de punta a punta: sirve `/oauth/meta/start` y `/oauth/meta/callback`, guarda el token de larga duración cifrado en la base (no en memoria) y el cron renueva los que vencen. Hoy el módulo no tiene `export default`, así que `wrangler deploy` no sirve nada.

## Reglas

- `export default { fetch, scheduled }` en `workers/meta/src/index.ts`, sin dependencias nuevas. `fetch`, reloj y almacenamiento se inyectan; los tests no usan red.
- El `TokenStore` pasa a guardar en `brand_credentials` (tabla de la migración 0002; `source = 'meta'`) con el cifrado común `src/crypto/credentials.ts` (formato punteado ya soportado). Mismo formato que lee el proceso diario: el token guardado por el botón lo puede leer `workers/daily` sin cambios.
- La renovación del cron (`refreshIfDue`) marca `status = 'needs_reconnect'` en `brand_credentials` ante falla, y `ok` al renovar.
- Variables: no se renombran las ya definidas en `workers/meta/wrangler.toml`; sumar solo lo necesario (`SUPABASE_URL`, `SUPABASE_SERVICE_KEY`). Sin secretos en el repo.
- Ningún secreto, token, código ni `state` válido aparece en respuestas, logs ni errores.
- Repo público: valores sintéticos.

## Alcance

- `workers/meta/src/index.ts` (router y `scheduled`), `src/store-supabase.ts` (PostgREST con `fetch` inyectado, sin librería), pruebas nuevas en archivos propios (no cambiar los conteos exactos de los chequeos existentes).
- `workers/meta/wrangler.toml`: rutas y cron coherentes con `docs/deploy.md`; actualizar el manual `docs/deploy.md` y `docs/deploy-checklist.md` en lo que cambie (`/health` incluido).
- Se agrega `GET /health` sin datos sensibles.

Fuera de alcance: desplegar, revisión de la app de Meta, varias cuentas publicitarias por marca.

## Criterios de aceptación

Cada uno tiene su chequeo en `evals/run.sh`.

1. Los tests nuevos de `workers/meta/` pasan y los existentes siguen pasando sin tocarlos.
2. `export default` expone `fetch` y `scheduled`; `GET /health` responde 200 sin datos sensibles; una ruta desconocida, 404.
3. `/oauth/meta/start` → callback válido (fetch fake) guarda una fila en `brand_credentials` cifrada: el valor guardado no contiene el token en claro y `workers/daily` lo descifra con la misma clave (test cruzado).
4. Callback con `state` inválido: 400 sin llamar a Meta ni a la base.
5. `scheduled` renueva los tokens que vencen en menos de 10 días y marca `needs_reconnect` ante falla (spy sobre las peticiones).
6. Los errores de la base y de Meta no filtran claves ni tokens (los valores de prueba no aparecen en respuestas ni logs).
7. `wrangler.toml` sigue sin secretos y el manual de despliegue menciona los secretos nuevos (chequeo del tipo de S012-C5).

## Capability changes

### meta-connection · DIAGRAM

```mermaid
flowchart TD
  U[botón conectar] --> S[start]
  S --> D[diálogo OAuth de Meta]
  D --> C[callback]
  C --> V{state válido?}
  V -- no --> E400[400]
  V -- si --> X[canje y extensión del token]
  X -- falla --> E502[502]
  X -- ok --> ST[token cifrado en brand_credentials]
  CR[cron diario] --> R[refreshIfDue]
  R --> ST
  R -- falla --> NR[status needs_reconnect]
  H[GET health] --> OK[200 sin datos]
```

### meta-connection · MODIFIED

#### Requirement: El callback válido guarda el token cifrado
`GET /oauth/meta/callback` SHALL canjear el código por un token corto, extenderlo a larga duración, guardarlo cifrado con AES-GCM en `brand_credentials` (`source = 'meta'`, `status = 'ok'`) y responder 200 con una página HTML en español. `workers/daily` SHALL poder descifrar el valor guardado con la misma clave.
Evals: S007-C4, S016-C3

##### Scenario: Conexión exitosa
- WHEN el callback recibe un código y un `state` válidos
- THEN responde 200 AND el valor guardado no contiene el token en claro AND descifrado da el token de larga duración

##### Scenario: Lectura desde el proceso diario
- WHEN `workers/daily` lee la fila guardada con la misma clave
- THEN obtiene el token de larga duración

#### Requirement: El callback rechaza un state alterado o vencido sin llamar a Meta
`GET /oauth/meta/callback` SHALL responder 400 y SHALL NOT llamar a Meta ni a la base cuando el `state` está alterado, vencido o ausente.
Evals: S007-C3, S016-C4

##### Scenario: State alterado
- WHEN el callback recibe un `state` con la firma modificada
- THEN responde 400 AND no se hizo ninguna llamada a Meta ni a la base

#### Requirement: refreshIfDue renueva solo los tokens por vencer y marca los que fallan
`refreshIfDue` SHALL extender solo los tokens que vencen en menos de 10 días y SHALL marcar `needsReconnect` los que fallan; sobre `brand_credentials`, el estado queda en `ok` al renovar y en `needs_reconnect` ante una falla.
Evals: S007-C6, S016-C5

##### Scenario: Un token por vencer y uno lejano
- WHEN `refreshIfDue` corre con un token que vence en 9 días y otro en 11
- THEN solo el primero se renueva

##### Scenario: Falla la extensión
- WHEN Meta rechaza la extensión
- THEN el registro queda con `needsReconnect` verdadero AND la fila queda con `status = 'needs_reconnect'`

#### Requirement: Ningún secreto ni token aparece en respuestas, logs ni errores
Las respuestas, los errores y los logs SHALL NOT contener el secreto de la app, el secreto del `state`, la clave de cifrado, la clave de servicio de la base, su URL, el código ni los tokens.
Evals: S007-C7, S016-C6

##### Scenario: Camino exitoso y caminos de error
- WHEN se recorren el callback exitoso, el 502, el 400 y un almacenamiento que falla
- THEN ninguna respuesta ni log contiene un valor sensible

##### Scenario: La base o Meta fallan
- WHEN la base responde 500 o Meta rechaza el canje
- THEN la respuesta es 502 genérica AND ni respuestas ni logs contienen la clave de servicio, la URL de la base ni los tokens

### meta-connection · ADDED

#### Requirement: El Worker expone fetch y scheduled
El módulo de entrada de `workers/meta` SHALL exportar por defecto un objeto con `fetch` y `scheduled`; `scheduled` SHALL renovar con `refreshIfDue` sobre `brand_credentials` y registrar solo conteos.
Evals: S016-C2, S016-C5

##### Scenario: Punto de entrada
- WHEN se importa el módulo de entrada
- THEN el export por defecto tiene `fetch` y `scheduled` como funciones

#### Requirement: GET /health responde sin datos sensibles
`GET /health` y `GET /oauth/meta/health` SHALL responder 200 con `{"ok":true,"service":"risvian-meta"}`; una ruta desconocida SHALL responder 404.
Evals: S016-C2

##### Scenario: Salud y ruta desconocida
- WHEN se pide `/health` y luego `/nada`
- THEN el primero responde 200 sin variables ni claves AND el segundo 404

#### Requirement: La configuración de despliegue no lleva secretos y el manual los lista
`workers/meta/wrangler.toml` SHALL NOT contener valores de secretos, y `docs/deploy.md` SHALL listar `SUPABASE_SERVICE_KEY` y `SUPABASE_URL` de `meta`.
Evals: S016-C7

##### Scenario: Configuración revisada
- WHEN se revisan el `wrangler.toml` de `meta` y el manual
- THEN no hay valores de secretos AND los nombres nuevos están listados

## Cierre

`status: implementada`, spec en `specs/done/`, `ARCHITECTURE.md` actualizado, decisiones en `decisions.md`, trailer `Listo-para-merge: si`.
