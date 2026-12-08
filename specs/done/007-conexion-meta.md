---
spec: 007
type: feature
status: implementada
agent: complete-spec
depends_on: 001
---

# 007 · Conexión de Meta por botón y renovación del token

## Objetivo

Que una marca conecte su cuenta publicitaria de Meta con un botón, y que el token de larga duración se renueve solo. Funciones puras sobre `Request`/`Response` para un Cloudflare Worker, con `fetch` y almacenamiento inyectados.

## Reglas

- Mismo patrón que `workers/tiendanube/` de la spec 004 si existe en tu árbol; si no, implementá `crypto` y `TokenStore` propios en `workers/meta/src/` con la misma interfaz (AES-GCM, `memoryStore`) para que luego se unifiquen.
- Flujo: `GET /oauth/meta/start?brand=…` redirige al diálogo de Meta con `state` firmado (HMAC) y permiso `ads_read`; `GET /oauth/meta/callback?code=…&state=…` valida `state`, canjea el código por token corto y lo extiende a larga duración, guarda cifrado y responde una página HTML breve en español.
- Renovación: `refreshIfDue(store, now, deps)` extiende los tokens que vencen en menos de 10 días y marca `needs_reconnect` si falla.
- Ningún secreto, token, código ni `state` válido aparece en respuestas, logs ni errores.
- Repo público: valores sintéticos.

## Alcance

`workers/meta/`: `src/oauth.ts`, `src/state.ts`, `src/refresh.ts`, `src/index.ts`, `src/crypto.ts`/`src/store.ts` si hace falta, `wrangler.toml` de ejemplo sin valores, y una nota en `docs/research/` con las URLs y la documentación fuente de Meta (diálogo OAuth, canje y extensión del token).

Fuera de alcance: despliegue, App Review de Meta, selección de varias cuentas publicitarias, base real.

## Criterios de aceptación

Cada uno tiene su chequeo en `evals/run.sh`.

1. Los tests de `workers/meta/` pasan con `node --experimental-strip-types --test`.
2. `/oauth/meta/start` redirige con `ads_read`, el `redirect_uri` esperado y un `state` verificable.
3. El callback con `state` alterado o vencido responde 400 y no llama a Meta.
4. El callback válido (fetch fake) guarda el token cifrado (el valor guardado no contiene el token en claro) y responde 200.
5. Falla del canje responde 502 sin filtrar detalle.
6. `refreshIfDue` renueva solo los que vencen en menos de 10 días y marca `needs_reconnect` ante falla.
7. Los valores de prueba no aparecen en ninguna respuesta ni error.
8. `wrangler.toml` existe y no contiene secretos.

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
  X -- ok --> ST[token cifrado en TokenStore]
  R[refreshIfDue] --> ST
  R -- falla --> NR[needs_reconnect]
```

### meta-connection · ADDED
Purpose: Conectar la cuenta publicitaria de Meta de una marca con un botón y mantener vigente su token de larga duración.

#### Requirement: Start redirige al diálogo de Meta con ads_read y un state firmado
`GET /oauth/meta/start` SHALL redirigir al diálogo OAuth de Meta con el permiso `ads_read`, el `redirect_uri` configurado y un `state` firmado con HMAC que vence a los 10 minutos.
Evals: S007-C2

##### Scenario: Marca válida
- WHEN se pide `/oauth/meta/start?brand=nikita`
- THEN la respuesta es 302 AND el `Location` lleva `scope=ads_read`, el `redirect_uri` esperado y un `state` que el callback acepta

#### Requirement: El callback rechaza un state alterado o vencido sin llamar a Meta
`GET /oauth/meta/callback` SHALL responder 400 y SHALL NOT llamar a Meta cuando el `state` está alterado, vencido o ausente.
Evals: S007-C3

##### Scenario: State alterado
- WHEN el callback recibe un `state` con la firma modificada
- THEN responde 400 AND no se hizo ninguna llamada a Meta

#### Requirement: El callback válido guarda el token cifrado
`GET /oauth/meta/callback` SHALL canjear el código por un token corto, extenderlo a larga duración, guardarlo cifrado con AES-GCM y responder 200 con una página HTML en español.
Evals: S007-C4

##### Scenario: Conexión exitosa
- WHEN el callback recibe un código y un `state` válidos
- THEN responde 200 AND el valor guardado no contiene el token en claro AND descifrado da el token de larga duración

#### Requirement: Una falla del canje responde 502 sin detalle
El callback SHALL responder 502 con un mensaje genérico cuando falla el canje o la extensión, y SHALL NOT guardar nada.
Evals: S007-C5

##### Scenario: Meta rechaza el código
- WHEN Meta responde con error al canje
- THEN responde 502 AND el cuerpo no contiene el secreto de la app ni el código

#### Requirement: refreshIfDue renueva solo los tokens por vencer y marca los que fallan
`refreshIfDue` SHALL extender solo los tokens que vencen en menos de 10 días y SHALL marcar `needsReconnect` los que fallan.
Evals: S007-C6

##### Scenario: Un token por vencer y uno lejano
- WHEN `refreshIfDue` corre con un token que vence en 9 días y otro en 11
- THEN solo el primero se renueva

##### Scenario: Falla la extensión
- WHEN Meta rechaza la extensión
- THEN el registro queda con `needsReconnect` verdadero

#### Requirement: Ningún secreto ni token aparece en respuestas, logs ni errores
Las respuestas, los errores y los logs SHALL NOT contener el secreto de la app, el secreto del `state`, la clave de cifrado, el código ni los tokens.
Evals: S007-C7

##### Scenario: Camino exitoso y caminos de error
- WHEN se recorren el callback exitoso, el 502, el 400 y un almacenamiento que falla
- THEN ninguna respuesta ni log contiene un valor sensible

## Evidencia

Corrida de `evals/run.sh`: `26 pasan · 0 fallan`.

| Criterio | Chequeo | Evidencia |
|---|---|---|
| 1 | `S007-C1` | `workers/meta/` con `node --test`: 7 tests, 7 pass |
| 2 | `S007-C2` | test `C2 start redirige...`: 302, `ads_read`, `redirect_uri`, `state` aceptado por el callback |
| 3 | `S007-C3` | test `C3 ...`: 6 states inválidos dan 400 y 0 llamadas a Meta |
| 4 | `S007-C4` | test `C4 ...`: 200, registro sin token en claro, descifra al token largo |
| 5 | `S007-C5` | test `C5 ...`: 502, sin secreto ni código en la respuesta |
| 6 | `S007-C6` | 2 tests: renueva el de 9 días y no el de 11; falla marca `needsReconnect` |
| 7 | `S007-C7` | test `C7 ...`: 6 respuestas y los logs sin valores sensibles |
| 8 | `S007-C8` | `workers/meta/wrangler.toml` existe, variables vacías, sin asignación a secretos |

## Abierto

- Las fuentes de Meta no confirman que `fb_exchange_token` sobre un token ya largo lo extienda (`docs/research/2026-12-08-meta-oauth.md`). Cierra la persona con una prueba real.
- `workers/tiendanube/` (spec 004) no estaba en el árbol: `crypto.ts` y `store.ts` se implementaron propios en `workers/meta/src/` con la interfaz prevista; unificar cuando 004 entre.
- El `state` válido aparece en el `Location` de `/oauth/meta/start` por diseño; no aparece en el callback.

## Cierre

`status: implementada`, spec en `specs/done/`, `ARCHITECTURE.md` actualizado, trailer `Listo-para-merge: si`. Desplegar y pasar la revisión de Meta lo hace la persona.
