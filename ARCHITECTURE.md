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
  WEB --> INB[bandeja: decisiones solo en memoria]
  CRON[cron diario 11:00 UTC] --> DR[daily-run]
  DR --> DC
  DR --> AL
  DR --> AD
  DR --> BS
  DC --> AA[ads-analyst]
  AA --> LLM
  AA -. guarda si se pide .-> BS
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

## Agente Analista de Ads (`src/agents/ads-analyst/`)

Código plano, sin framework de agentes. `analyze` calcula los hallazgos por código; la IA solo redacta y prioriza sobre la evidencia ya escrita. Nunca ejecuta nada ni llama a la red: devuelve recomendaciones `proposed`. Umbrales por defecto y criterios: `decisions.md`.

| Pieza | Ruta |
|---|---|
| Reglas v1 (`analyze`, `DEFAULT_THRESHOLDS`, `validAdDay`, `validOrder`) | `src/agents/ads-analyst/rules.ts` |
| Evidencia `{label, value, unit, source, window}`, formato y números permitidos | `src/agents/ads-analyst/evidence.ts` |
| Prompt (`SYSTEM_PROMPT`, `buildPrompt`: hallazgos con id local `rN`, sin datos crudos) | `src/agents/ads-analyst/prompt.ts` |
| Texto de plantilla por regla (`templateDraft`) | `src/agents/ads-analyst/template.ts` |
| Flujo (`analyzeAds`: IA, un reintento, plantilla; `parseReply`; `recommendationId`) | `src/agents/ads-analyst/index.ts` |
| Casos sintéticos (entrada, hallazgos y descartes esperados) | `evals/cases/ads-analyst/*.json` |
| `Repository.saveRecommendations`/`listRecommendations` (primera escritura gana) | `src/repo/{repository,memory,supabase}.ts` |
| Migración `recommendations` (clave única `(brand_id, rule, window_start, subject)`, RLS; no aplicada) | `db/migrations/0006_recommendations.sql` |
| Corrida manual (últimos 7 días completos; IA opcional; flag `--save`) | `scripts/analyze-ads.ts` |

Respuesta de la IA: JSON `{"recomendaciones":[{"id","titulo","cuerpo","prioridad"}]}`, una por hallazgo. Se acepta entera o se descarta entera. Variables de `--save`: `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `BRAND_ID`.

Tests: `node --experimental-strip-types --test src/agents/ src/repo/`.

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
## Proceso diario (`workers/daily/`)

Cloudflare Worker con tarea programada (11:00 UTC). Para cada marca con `brands.active`: descifra sus credenciales, corre `syncBrand`, detecta gasto sin compras sobre los días completos guardados y entrega el aviso por los canales de `brands.notify`. Orquesta piezas de `src/`; `fetch`, reloj, base y estado de enviados se inyectan. Sin despliegue, migración 0002 sin aplicar.

| Pieza | Ruta |
|---|---|
| Orquestación por marca (`runAllBrands`, `redact`) | `workers/daily/src/run.ts` |
| Cifrado AES-GCM (`encryptCredential`, `decryptCredential`) y `loadBrandCredentials` | `workers/daily/src/credentials.ts` |
| Lecturas de servicio que cruzan marcas (`BrandDirectory`: marcas activas, credenciales, estado) | `workers/daily/src/directory.ts` |
| `supabaseSentStore` sobre `sent_alerts` (hash SHA-256 con Web Crypto) | `workers/daily/src/store.ts` |
| Canales por marca (`buildNotifiers`) y texto de reconexión (`reconnectText`) | `workers/daily/src/notify.ts` |
| PostgREST mínimo compartido | `workers/daily/src/rest.ts` |
| `scheduled` y `GET /health` | `workers/daily/src/index.ts` |
| Carga de credenciales desde `.env` (`seedBrandCredentials`) y su envoltorio | `workers/daily/src/seed.ts`, `scripts/seed-brand-credentials.ts` |
| Migración: `brand_credentials`, `sent_alerts`, `brands.active`, `brands.notify` | `db/migrations/0002_credentials_and_sent.sql` |
| Configuración de ejemplo sin valores | `workers/daily/wrangler.toml` |

Error de autorización: los conectores lanzan `HttpError` con el estado (`src/connectors/http.ts`); 401 y 403 marcan la credencial `needs_reconnect` y mandan un aviso de reconexión por día. `sync_runs` queda `error` igual.

`brands.notify`: `{"telegram": {"chatId": "..."}, "email": {"to": "..."}}`. Claves de canal en el Worker: `TELEGRAM_BOT_TOKEN`, `RESEND_API_KEY`, `EMAIL_FROM`. Base y cifrado: `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `CRED_ENC_KEY` (32 bytes en base64).

`SentStore` acepta métodos síncronos o asíncronos; `deliver` los espera y, si el registro del envío falla, no prueba el canal de respaldo.

Tests: `node --experimental-strip-types --test workers/daily/`.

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

Front Vite + React + TypeScript, sin backend: lee un `DashboardData` ya calculado desde un `DataProvider.load(brandId, range)`. Hoy el proveedor es el fixture sintético, que hace de API y arma los datos de cualquier rango; luego será la API. Gráficos en SVG propio, sin librerías de UI ni de gráficos. Identidad: `docs/design-system.md`, volcada en `web/src/styles/tokens.css`.

Pantallas (rutas en el hash, parser en `web/src/lib/routes.ts`): Prioridad de la semana (`#/prioridad`, entrada), Resumen, Informes, un módulo por ruta (`#/modulos/<id>`: Paid Growth y Store Conversion activos, los otros 6 con pantalla de módulo no disponible), Agentes (lista y `#/agentes/<id>`), Bandeja de aprobaciones, Alertas e Historial. Cada una con estados cargando, vacío y error. Encabezado con ruta y filtro de período (Esta semana, Este mes, Elegir período) común a todas.

La bandeja nunca ejecuta nada: aprobar o rechazar guarda una decisión en memoria (`web/src/lib/queue.ts`), que `App` superpone a las acciones y se ve en la cola de la Prioridad. `web/src` no hace llamadas de red.

| Pieza | Ruta |
|---|---|
| Contrato `DashboardData` (módulos, agentes, acciones, evidencia, prioridad, informes) | `web/src/data/contract.ts` |
| Proveedor y fixture sintético | `web/src/data/provider.ts`, `web/src/data/fixture.ts` |
| Serie sintética y agregados por rango (el papel de la API) | `web/src/data/series.ts` |
| Contenido sintético de módulos, agentes, acciones e informes | `web/src/data/content.ts` |
| Períodos del filtro | `web/src/data/periods.ts` |
| Rutas, decisiones de la bandeja, formateo | `web/src/lib/{routes,queue,format,alerts}.ts` |
| Pantallas | `web/src/screens/{Prioridad,Resumen,Informes,Modulo,Agentes,Bandeja,Alertas,Historial}.tsx` |
| Componentes (barra lateral y encabezado, período, KPI con tendencia, evidencia, gráfico, estados) | `web/src/components/` |
| Tokens y estilos | `web/src/styles/tokens.css`, `web/src/styles/app.css` |
| Tests (`vitest`, junto al código, uno por criterio de 008) | `web/src/**/*.test.{ts,tsx}` |
| Capturas 1280 y 375 px, y medición de desborde | `docs/screens/*.png`, `docs/screens/overflow.json` |
| Script de capturas (Chrome del sistema vía CDP) | `web/scripts/capture.mjs` |

Correrlo: `web/README.md`. Los evals instalan `web/node_modules` con `npm ci` si falta.

Runtime del núcleo: Node con `--experimental-strip-types`, sin dependencias. Los agentes futuros leen solo los tipos normalizados.
