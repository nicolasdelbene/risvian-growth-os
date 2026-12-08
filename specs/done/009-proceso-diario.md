---
spec: 009
type: feature
status: implementada
agent: ambiguous-spec
depends_on: 001, 002, 005
---

# 009 · Proceso diario automático

## Objetivo

Un Cloudflare Worker con tarea programada que cada día, para cada marca activa: sincroniza Tiendanube y Meta hacia la base, detecta la alerta de gasto sin compras, la guarda y la envía por Telegram (respaldo email) una sola vez por día. Todo con piezas que ya existen; esta spec las orquesta.

## Reglas

- Worker en TypeScript sin dependencias, en `workers/daily/`. `fetch`, reloj y repositorio se inyectan; los tests no usan red.
- Las credenciales de cada marca viven en la base, cifradas (AES-GCM con Web Crypto, clave en variable de entorno `CRED_ENC_KEY`). Nunca en el código ni en variables por marca.
- Una marca que falla no frena a las demás: cada marca corre aislada y su fallo queda en `sync_runs`.
- Idempotencia: correr el proceso dos veces el mismo día no duplica filas ni reenvía el aviso. El estado de enviados pasa a la base (`sent_alerts`), con la interfaz `SentStore` de la spec 002.
- Una marca con credenciales vencidas (error de autorización de Meta o Tiendanube) se marca `needs_reconnect` y envía un aviso corto en vez de fallar en silencio, una vez por día.
- Ningún secreto, token ni destino completo aparece en logs, respuestas ni errores.
- Repo público: datos sintéticos.

## Alcance

- `db/migrations/0002_credentials_and_sent.sql`: tablas `brand_credentials` (brand_id, source `tiendanube|meta`, ciphertext, store_or_account_id, status, updated_at) y `sent_alerts` (brand_id, day, hash), con `brand_id` y RLS como el resto; sin política para el rol de marca en `brand_credentials` (solo la clave de servicio la lee). Se agrega `brands.active boolean`, `brands.notify jsonb` (canales y destinos).
- `workers/daily/src/credentials.ts`: `encryptCredential`, `decryptCredential` y `loadBrandCredentials(repoClient, key)`.
- `workers/daily/src/store.ts`: `supabaseSentStore`.
- `workers/daily/src/run.ts`: `runAllBrands(deps)` orquesta por marca: sync (`syncBrand`), detección (`detect`), guardado de alertas, entrega (`deliver`).
- `workers/daily/src/index.ts`: handler `scheduled` y un `GET /health` sin datos sensibles; `wrangler.toml` de ejemplo con `triggers.crons` a las 11:00 UTC y nombres de variables sin valores.
- `scripts/seed-brand-credentials.ts`: lee un `.env` local y carga las credenciales cifradas de una marca; no imprime valores.
- Ampliar `Repository` con `listActiveBrands()` y `listAlerts` por día si hace falta, con su prueba en memoria.

Fuera de alcance: despliegue, alta de marcas por la web, informe semanal programado (spec aparte), reintentos entre días.

## Criterios de aceptación

Cada uno tiene su chequeo en `evals/run.sh`.

1. Los tests de `workers/daily/` pasan con `node --experimental-strip-types --test`.
2. `encryptCredential`/`decryptCredential` hacen ida y vuelta, y con otra clave falla; el valor guardado no contiene el secreto en claro.
3. `runAllBrands` con 3 marcas sintéticas, una con falla de Meta: las otras 2 se sincronizan y quedan `ok`, la fallida queda `error` en `sync_runs`.
4. Con una alerta detectable, `runAllBrands` la guarda y la envía una vez; una segunda corrida el mismo día no la reenvía ni duplica filas; al día siguiente con la misma alerta sí la envía.
5. Sin alertas no se envía nada.
6. Con credenciales rechazadas (401/403) la marca queda `needs_reconnect` y se envía un único aviso de reconexión por día.
7. Los valores de prueba (tokens, claves) no aparecen en ninguna salida, log ni error.
8. `0002_credentials_and_sent.sql` define las tablas nuevas con `brand_id`, RLS habilitado, y `brand_credentials` sin política de lectura para el rol de marca.
9. `wrangler.toml` existe, declara el cron y no contiene secretos.

## Capability changes

### daily-run · DIAGRAM

```mermaid
flowchart TD
  CR[cron 11:00 UTC] --> LB[marcas activas]
  LB --> CRED{credenciales completas y descifradas?}
  CRED -- no --> ERR[sync_runs error, sigue la próxima marca]
  CRED -- si --> SY[syncBrand: Tiendanube y Meta]
  SY --> AU{401 o 403?}
  AU -- si --> NR[credencial needs_reconnect]
  NR --> RC[aviso de reconexion, una vez por dia]
  RC --> MT
  AU -- no --> MT{Meta leido hoy?}
  MT -- no --> FIN[sin deteccion]
  MT -- si --> DT[detect sobre dias completos]
  DT --> TX{hay alerta?}
  TX -- no --> FIN
  TX -- si --> SV[alerts: una fila por dia]
  SV --> DL[deliver con sent_alerts]
```

### daily-run · ADDED
Purpose: Correr cada día, para cada marca activa, la sincronización, la detección de gasto sin compras y el aviso, con cada marca aislada, sin reenviar en el mismo día y sin exponer secretos.

#### Requirement: Las credenciales se guardan cifradas con AES-GCM
`encryptCredential` SHALL devolver un valor que no contiene el secreto en claro, `decryptCredential` SHALL recuperar el original con la misma clave y SHALL lanzar error con otra clave.
Evals: S009-C1, S009-C2

##### Scenario: Otra clave
- WHEN se descifra con una clave distinta a la del cifrado
- THEN `decryptCredential` lanza error AND el mensaje no contiene el secreto

#### Requirement: Una marca que falla no frena a las demás
`runAllBrands` SHALL correr cada marca activa por separado, SHALL dejar `ok` en `sync_runs` a las que leen bien y `error` a la que falla, sea por un conector o por credenciales faltantes.
Evals: S009-C3

##### Scenario: Tres marcas, una con Meta caído
- WHEN Meta responde 500 para una de tres marcas
- THEN las otras dos quedan `ok` con sus filas guardadas AND la fallida queda `error` en `sync_runs`

#### Requirement: La alerta se guarda y se envía una sola vez por día
`runAllBrands` SHALL guardar la alerta detectada en `alerts` con una fila por marca, tipo y día, y SHALL enviarla una vez por día según `sent_alerts`; al día siguiente con el mismo texto SHALL enviarla de nuevo.
Evals: S009-C4

##### Scenario: Dos corridas el mismo día
- WHEN el proceso corre dos veces el mismo día con la misma alerta
- THEN el canal recibe un solo envío AND no cambian las filas de `alerts`, `orders`, `ad_days` ni `sent_alerts`

##### Scenario: Día siguiente
- WHEN el proceso corre al día siguiente con la misma alerta
- THEN el aviso se envía otra vez

#### Requirement: Sin alertas no se envía nada
`runAllBrands` SHALL no llamar a ningún canal ni escribir en `alerts` ni en `sent_alerts` cuando la detección no encuentra nada.
Evals: S009-C5

##### Scenario: Campañas con compras
- WHEN todas las campañas tienen compras
- THEN ningún canal recibe envíos

#### Requirement: Una credencial rechazada pide reconexión una vez por día
`runAllBrands` SHALL marcar `needs_reconnect` la credencial cuya fuente responde 401 o 403, SHALL enviar un único aviso de reconexión por marca y día, y SHALL volver la credencial a `ok` cuando la fuente vuelve a leer bien.
Evals: S009-C6

##### Scenario: Meta responde 401
- WHEN Meta responde 401 en dos corridas del mismo día
- THEN la credencial de Meta queda `needs_reconnect` AND se envía un solo aviso de reconexión

#### Requirement: Ningún secreto aparece en la salida
`runAllBrands` SHALL producir logs, resultados, errores y filas de `sync_runs` y `alerts` sin tokens, claves ni destinos, aunque los errores de red o las respuestas los contengan.
Evals: S009-C7

##### Scenario: Fallas que arrastran el token
- WHEN un conector falla con el token en el mensaje y los canales fallan con la clave en el mensaje
- THEN ni los logs ni los resultados contienen esos valores

#### Requirement: La migración separa credenciales del rol de marca
`db/migrations/0002_credentials_and_sent.sql` SHALL crear `brand_credentials` y `sent_alerts` con `brand_id` y RLS habilitado, SHALL dar a `sent_alerts` una política por marca y SHALL dejar `brand_credentials` sin política.
Evals: S009-C8

##### Scenario: Lectura con el rol de marca
- WHEN el rol de una marca consulta `brand_credentials`
- THEN RLS sin política no devuelve filas

#### Requirement: El Worker declara el cron sin secretos
`workers/daily/wrangler.toml` SHALL declarar `crons = ["0 11 * * *"]` y SHALL nombrar los secretos solo en comentarios, sin valores.
Evals: S009-C9

##### Scenario: Lectura del archivo
- WHEN se revisa `wrangler.toml`
- THEN el cron está declarado AND ninguna variable trae valor

## Cierre

`status: implementada`, spec en `specs/done/`, `ARCHITECTURE.md` actualizado, decisiones en `decisions.md`, trailer `Listo-para-merge: si`. Aplicar la migración, cargar credenciales y desplegar lo hace la persona.
