# risvian-growth-os — Arquitectura (as-built)

```mermaid
flowchart TD
  TN[Tiendanube API] --> DC[data-core]
  META[Meta Ads API] --> DC
  DC --> AL[alert-spend-without-purchases]
  AL --> AD[alert-delivery]
  AD --> TG[Telegram]
  AD -. respaldo .-> EM[email Resend]
  BTN[botón conectar] --> MC[meta-connection]
  MC --> META
```

> Describe lo construido, nunca lo planeado — lo que falta vive en `specs/`.

## Qué hay

Un comando que lee Tiendanube y Meta de una marca, normaliza, calcula, arma el texto de una alerta y, solo con `--send`, lo entrega por Telegram (respaldo: email). Sin IA, sin base de datos.

| Pieza | Ruta |
|---|---|
| Tipos normalizados (`Order`, `AdDay`) | `src/types.ts` |
| Conectores (parte pura `normalize*`, parte de red `fetch*`) | `src/connectors/tiendanube.ts`, `src/connectors/meta.ts` |
| Métricas (`marketingEfficiency`, `cpa`, `salesByDay`) | `src/metrics.ts` |
| Alerta gasto sin compras (`detect`) | `src/alerts/spend-without-purchases.ts` |
| Texto de la alerta (`renderAlert`) | `src/render.ts` |
| Contrato `Notifier` y `deliver` (respaldo + idempotencia del día) | `src/delivery/notifier.ts` |
| Canales (`fetch` inyectado) | `src/delivery/telegram.ts`, `src/delivery/email.ts` |
| Estado de enviados (`SentStore`, `fileStore` sobre `data/sent.json`, git-ignorado) | `src/delivery/store.ts` |
| Armado de canales desde env y corrida (`runDaily`, `buildChannels`, `mask`) | `src/delivery/daily.ts` |
| Corrida diaria (envoltorio; flag `--send`) | `scripts/run-daily.ts` |
| Variables de canales (vacías) | `.env.example` |
| Borrador del esquema Postgres (no aplicado) | `db/schema.sql` |
| Tests (`node:test`, junto al código) | `src/**/*.test.ts` |

## Conexión de Meta (`workers/meta/`)

Funciones puras `Request` -> `Response` para un Cloudflare Worker; `fetch`, almacenamiento y reloj se inyectan. Sin despliegue, sin base real.

| Pieza | Ruta |
|---|---|
| Enrutador (`route`) | `workers/meta/src/index.ts` |
| `start` y `callback` (OAuth) | `workers/meta/src/oauth.ts` |
| `state` firmado con HMAC, vence a los 10 minutos | `workers/meta/src/state.ts` |
| Canje de código y extensión del token (Graph `v27.0`) | `workers/meta/src/meta-api.ts` |
| Renovación (`refreshIfDue`, ventana de 10 días, `needsReconnect`) | `workers/meta/src/refresh.ts` |
| AES-GCM y `TokenStore`/`memoryStore` (propios hasta unificar con la spec 004) | `workers/meta/src/crypto.ts`, `workers/meta/src/store.ts` |
| Configuración de ejemplo sin valores | `workers/meta/wrangler.toml` |
| Fuentes de Meta y puntos abiertos | `docs/research/2026-12-08-meta-oauth.md` |

Secretos del Worker (`META_APP_SECRET`, `STATE_SECRET`, `TOKEN_KEY`): solo como secretos de Wrangler. Tests: `node --experimental-strip-types --test workers/meta/`.

## Runtime

Runtime: Node con `--experimental-strip-types`, sin dependencias. Los agentes futuros leen solo los tipos normalizados.

Canales: se activan los que tengan sus variables completas (`TELEGRAM_BOT_TOKEN` + `TELEGRAM_CHAT_ID`; `RESEND_API_KEY` + `EMAIL_FROM` + `EMAIL_TO`), Telegram primero. Sin `--send` no se llama a ningún canal.
