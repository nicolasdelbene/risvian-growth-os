# risvian-growth-os — Arquitectura (as-built)

```mermaid
flowchart TD
  TN[Tiendanube API] --> DC[data-core]
  META[Meta Ads API] --> DC
  DC --> AL[alert-spend-without-purchases]
  AL --> AD[alert-delivery]
  AD --> TG[Telegram]
  AD -. respaldo .-> EM[email Resend]
  DC --> WR[weekly-report]
  WR --> LLM[Claude API via LlmClient]
  WR --> AD
  DC --> BS[brand-data-store]
  BS --> PG[(Postgres Supabase)]
  BTN[botón conectar] --> MC[meta-connection]
  MC --> META
  TNB[Tiendanube botón y webhooks] --> TC[tiendanube-connection]
  TC --> TS[TokenStore con token cifrado]
  FX[fixtureProvider, luego API] --> BD[brand-dashboard]
  BD --> WEB[panel web en web/]
```

> Describe lo construido, nunca lo planeado — lo que falta vive en `specs/`.

## Qué hay

Dos comandos que leen Tiendanube y Meta de una marca y normalizan:

- Diario: calcula, arma el texto de una alerta y, solo con `--send`, lo entrega por Telegram (respaldo: email). Sin IA.
- Semanal: calcula los hechos de la semana, la IA redacta el informe sobre esos hechos, un chequeo rechaza cualquier número que no esté en ellos (un reintento, después informe de plantilla) y, solo con `--send`, lo entrega por los mismos canales.

La persistencia por marca (`brand-data-store`) existe como código y migración, sin base conectada.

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
| Contrato `LlmClient {complete(prompt, opts)}` | `src/llm/client.ts` |
| Cliente Claude (API HTTP de Anthropic, `fetch` inyectado, modelo de `LLM_MODEL`) | `src/llm/claude.ts` |
| Hechos de la semana (`weeklyFacts`, `previousRange`) y formato local (`formatFacts`) | `src/report/facts.ts` |
| Prompt (`SYSTEM_PROMPT` con la voz, `buildPrompt` con los hechos formateados) | `src/report/prompt.ts` |
| Verificación del texto (`verify`: números, 180 palabras, acción final) | `src/report/verify.ts` |
| Informe de plantilla sin IA (`templateReport`, `priorityAction`) | `src/report/template.ts` |
| Flujo semanal (`weeklyReport`: IA, un reintento, plantilla) | `src/report/weekly.ts` |
| Corrida semanal (envoltorio; últimos 7 días completos; flag `--send`) | `scripts/weekly.ts` |
| Casos sintéticos del informe semanal (entrada y `weeklyFacts` esperado) | `evals/cases/weekly/*.json` |
| Variables de canales y del LLM (vacías) | `.env.example` |
| Migración Postgres (5 tablas, `brand_id`, RLS; no aplicada a ninguna base) | `db/migrations/0001_init.sql` |
| Contrato `Repository` (todo método lleva `brandId`) | `src/repo/repository.ts` |
| Implementaciones: memoria (tests) y Supabase por PostgREST con `fetch` inyectado | `src/repo/memory.ts`, `src/repo/supabase.ts` |
| Sincronización de una marca (`syncBrand`: conectores, guardado, `sync_runs`) | `src/sync.ts` |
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

IA: `ANTHROPIC_API_KEY` + `LLM_MODEL` (opcional `LLM_MAX_TOKENS`). El modelo nunca está escrito en el código. La IA recibe solo `formatFacts(weeklyFacts(...))`; si la IA no responde o su texto no pasa `verify` dos veces, el informe sale de `templateReport`.
## Worker de Tiendanube (`workers/tiendanube/`)

Funciones puras sobre `Request`/`Response` para un Cloudflare Worker, sin dependencias. `fetch` y el almacenamiento se inyectan; nada está desplegado.

| Pieza | Ruta |
|---|---|
| Cifrado AES-GCM y firma HMAC-SHA256 | `workers/tiendanube/src/crypto.ts` |
| `TokenStore` y `memoryStore()` (luego Supabase) | `workers/tiendanube/src/store.ts` |
| `GET /oauth/tiendanube/callback` | `workers/tiendanube/src/oauth.ts` |
| `POST /webhooks/tiendanube/{store-redact,customers-redact,customers-data-request}` | `workers/tiendanube/src/webhooks.ts` |
| Router `fetch(req, env)` | `workers/tiendanube/src/index.ts` |
| Nombres de variables (sin valores) | `workers/tiendanube/wrangler.toml` |
| Formato de webhooks y firma, con fuentes | `docs/research/2026-12-08-tiendanube-webhooks-y-firma.md` |

Variables: `TN_CLIENT_ID`, `TN_CLIENT_SECRET` (también firma los webhooks), `TOKEN_ENC_KEY` (AES-256, 32 bytes en base64). Tests: `cd workers/tiendanube && node --experimental-strip-types --test`.
### Panel web (`web/`)

Front Vite + React + TypeScript, sin backend: lee un `DashboardData` ya calculado desde un `DataProvider`. Hoy el proveedor es el fixture sintético; luego será la API. Gráfico en SVG propio, sin librerías de UI ni de gráficos. Tres pantallas (Resumen, Alertas, Historial), cada una con estados cargando, vacío y error. Identidad: `docs/design-system.md`, volcada en `web/src/styles/tokens.css`.

| Pieza | Ruta |
|---|---|
| Contrato `DashboardData` | `web/src/data/contract.ts` |
| Proveedor y fixture sintético | `web/src/data/provider.ts`, `web/src/data/fixture.ts` |
| Formateo y filtros (sin cálculo de negocio) | `web/src/lib/format.ts`, `web/src/lib/alerts.ts` |
| Pantallas | `web/src/screens/{Resumen,Alertas,Historial}.tsx` |
| Componentes (barra lateral, KPI, gráfico, estados) | `web/src/components/` |
| Tokens y estilos | `web/src/styles/tokens.css`, `web/src/styles/app.css` |
| Tests (`vitest`, junto al código) | `web/src/**/*.test.{ts,tsx}` |
| Capturas 1280 y 375 px | `docs/screens/` |

Correrlo: `web/README.md`. Los evals instalan `web/node_modules` con `npm ci` si falta.

Runtime del núcleo: Node con `--experimental-strip-types`, sin dependencias. Los agentes futuros leen solo los tipos normalizados.
