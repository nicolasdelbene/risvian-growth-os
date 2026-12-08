---
spec: 009
type: feature
status: aprobada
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

Agrega `daily-run` (formato exacto de `capabilities/README.md`).

## Cierre

`status: implementada`, spec en `specs/done/`, `ARCHITECTURE.md` actualizado, decisiones en `decisions.md`, trailer `Listo-para-merge: si`. Aplicar la migración, cargar credenciales y desplegar lo hace la persona.
