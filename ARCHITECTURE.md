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
  MC --> PG
  TNB[Tiendanube botón y webhooks] --> TC[tiendanube-connection]
  TC --> TS[TokenStore: brand_credentials en Postgres, token cifrado]
  TS --> PG
  PG --> BA[brand-api]
  BA --> BD[brand-dashboard]
  BL[brand-login] --> SA[Supabase Auth enlace al email]
  BL --> BA
  BD --> BL
  FX[fixtureProvider sin VITE_API_URL] --> BD
  BD --> WEB[panel web en web/]
  WEB --> INB[bandeja: fixture en memoria, modo API recomendaciones reales]
  INB --> BA
  WEB --> PRI[Prioridad: recomendaciones reales, aprobar o rechazar]
  PRI --> BA
  CRON[cron diario 11:00 UTC] --> DR[daily-run]
  DR --> DC
  DR --> AL
  DR --> AD
  DR --> BS
  DC --> AA[ads-analyst]
  AA --> LLM
  AA -- guarda propuestas --> BS
  DC --> STA[store-analyst]
  STA --> LLM
  STA -- guarda propuestas --> BS
  DR -- después del aviso --> AA
  DR -- después del aviso --> STA
  CRONW[cron lunes 11:00 UTC] --> WR
  WR --> BS
```

> Describe lo construido, nunca lo planeado — lo que falta vive en `specs/`.

## Qué hay

Dos comandos que leen Tiendanube y Meta de una marca y normalizan:

- Diario: calcula, arma el texto de una alerta y, solo con `--send`, lo entrega por Telegram (respaldo: email). Sin IA.
- Semanal: calcula los hechos de la semana, la IA redacta el informe sobre esos hechos, un chequeo rechaza cualquier número que no esté en ellos (un reintento, después informe de plantilla) y, solo con `--send`, lo entrega por los mismos canales.

La persistencia por marca (`brand-data-store`) existe como código y migración, sin base conectada.

| Pieza | Ruta |
|---|---|
| Tipos normalizados (`Order`, `AdDay`; `AdDay.purchaseValue` ausente = no medido) | `src/types.ts` |
| Conectores (parte pura `normalize*`, parte de red `fetch*`) | `src/connectors/tiendanube.ts`, `src/connectors/meta.ts` |
| Error de conector (`HttpError` con `code`/`subcode` de Meta; `isAuthError`: 401, 403 o 400 con código 190) | `src/connectors/http.ts`, `docs/research/2026-12-08-meta-error-190.md` |
| Cifrado AES-256-GCM de credenciales, único en el repo (clave por parámetro; descifra base64 de iv más cifrado y `<iv>.<cifrado>`) | `src/crypto/credentials.ts` |
| Métricas (`marketingEfficiency`, `cpa`, `salesByDay`, `attributedValue`, `adReturn`) | `src/metrics.ts` |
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
| Contrato `Repository` (todo método lleva `brandId`; incluye `saveReport`/`listReports` de `reports`) | `src/repo/repository.ts` |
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

## Agente Analista de tienda (`src/agents/store-analyst/`)

Mismo patrón que el Analista de Ads, solo sobre pedidos normalizados (`id`, fecha, estado, total, moneda): `analyze` calcula los hallazgos por código, la IA solo redacta y prioriza. Nunca ejecuta nada ni llama a la red. Comparte con el Analista de Ads el contrato de evidencia, el chequeo de números (`src/agents/ads-analyst/evidence.ts`, que suma la unidad `días`), `parseReply` y el límite de 80 palabras. Umbrales por defecto y criterios: `decisions.md`.

| Pieza | Ruta |
|---|---|
| Reglas v1 (`analyze`, `DEFAULT_THRESHOLDS`, `validOrder`; lista `followUp` de la regla 4) | `src/agents/store-analyst/rules.ts` |
| Evidencia de Tienda (`storeEvidence`; reexporta el contrato del Analista de Ads) | `src/agents/store-analyst/evidence.ts` |
| Prompt (`SYSTEM_PROMPT`, `buildPrompt`: hallazgos con id local `rN`, sin pedidos) | `src/agents/store-analyst/prompt.ts` |
| Texto de plantilla por regla (`templateDraft`) | `src/agents/store-analyst/template.ts` |
| Flujo (`analyzeStore`: IA, un reintento, plantilla; `recommendationId`) | `src/agents/store-analyst/index.ts` |
| Casos sintéticos (entrada, hallazgos y descartes esperados) | `evals/cases/store-analyst/*.json` |
| Corrida manual (últimos 7 días completos; solo Tiendanube; IA opcional; flag `--save`) | `scripts/analyze-store.ts` |

Reglas (`rule`, sujeto siempre `store`): `pending-rate`, `ticket-drop`, `paid-orders-drop`, `stale-pending-orders`. Orden de plantilla: caída de cobrados, tasa de pendientes, pendientes viejos, ticket. La lista de pedidos a seguir (id, día, antigüedad, total) vive en `analysis.findings[].followUp`: la imprime el script, no va al prompt ni se guarda. Guarda con la misma tabla `recommendations` (`agent = 'store-analyst'`).

Tests: `node --experimental-strip-types --test src/agents/store-analyst/`.

## Conexión de Meta (`workers/meta/`)

Worker de Cloudflare con `export default { fetch, scheduled }` (`createWorker`); `fetch`, almacenamiento y reloj se inyectan. El token queda en `brand_credentials` (`source = 'meta'`), cifrado con el módulo común y legible por `workers/daily`. Sin desplegar: los tests usan PostgREST y Meta falsos.

| Pieza | Ruta |
|---|---|
| Punto de entrada (`default` con `fetch` y `scheduled`, `createWorker`), enrutador (`route`) y `GET /health` | `workers/meta/src/index.ts` |
| `start` y `callback` (OAuth) | `workers/meta/src/oauth.ts` |
| `state` firmado con HMAC, vence a los 10 minutos | `workers/meta/src/state.ts` |
| Canje de código y extensión del token (Graph `v27.0`) | `workers/meta/src/meta-api.ts` |
| Renovación (`refreshIfDue`, ventana de 10 días, `needsReconnect`) | `workers/meta/src/refresh.ts` |
| `TokenStore` sobre `brand_credentials` por PostgREST (`brand` = `brand_id`; el vencimiento va en `updated_at` como vencimiento menos 60 días; `store_or_account_id` nace vacío y se conserva) | `workers/meta/src/store-supabase.ts` |
| `TokenStore` y `memoryStore`; el cifrado es el módulo común `src/crypto/credentials.ts` (formato `<iv>.<cifrado>`) | `workers/meta/src/store.ts` |
| Configuración de ejemplo sin valores | `workers/meta/wrangler.toml` |
| Fuentes de Meta y puntos abiertos | `docs/research/2026-12-08-meta-oauth.md` |

Secretos del Worker (`META_APP_SECRET`, `STATE_SECRET`, `TOKEN_KEY`, `SUPABASE_SERVICE_KEY`): solo como secretos de Wrangler; `SUPABASE_URL` es variable. `TOKEN_KEY` debe ser la misma clave que `CRED_ENC_KEY` de `daily`. `scheduled` solo registra conteos. Tests: `node --experimental-strip-types --test workers/meta/` (`entry.test.ts` es el de la spec 016).

## Runtime

Runtime: Node con `--experimental-strip-types`, sin dependencias. Los agentes futuros leen solo los tipos normalizados.

Canales: se activan los que tengan sus variables completas (`TELEGRAM_BOT_TOKEN` + `TELEGRAM_CHAT_ID`; `RESEND_API_KEY` + `EMAIL_FROM` + `EMAIL_TO`), Telegram primero. Sin `--send` no se llama a ningún canal.

IA: `ANTHROPIC_API_KEY` + `LLM_MODEL` (opcional `LLM_MAX_TOKENS`). El modelo nunca está escrito en el código. La IA recibe solo `formatFacts(weeklyFacts(...))`; si la IA no responde o su texto no pasa `verify` dos veces, el informe sale de `templateReport`.
## Proceso diario y semanal (`workers/daily/`)

Cloudflare Worker con dos crons: `0 11 * * *` (diario) y `0 11 * * MON` (semanal; en Cloudflare el `1` es domingo). `scheduled` pasa `event.cron` a `runScheduled`, que elige con `pickJob`; un cron desconocido solo deja una línea en el log.

Diario (11:00 UTC). Para cada marca con `brands.active`: descifra sus credenciales, corre `syncBrand`, detecta gasto sin compras sobre los días completos guardados, entrega el aviso por los canales de `brands.notify` y después corre los agentes (spec 020). Orquesta piezas de `src/`; `fetch`, reloj, base y estado de enviados se inyectan. Sin despliegue, migración 0002 sin aplicar.

| Pieza | Ruta |
|---|---|
| Orquestación por marca (`runAllBrands`, `redact`; resultado `agents` por agente) | `workers/daily/src/run.ts` |
| Paso de agentes (`runAgents`, `agentWindow`: 30 días hasta el día anterior; uno aislado del otro; `withoutRecentlyDecided`, `RECENT_DECISION_DAYS = 14`) | `workers/daily/src/agents.ts` |
| `loadBrandCredentials` (descifra con el módulo común `src/crypto/credentials.ts`) | `workers/daily/src/credentials.ts` |
| Lecturas de servicio que cruzan marcas (`BrandDirectory`: marcas activas, credenciales, estado) | `workers/daily/src/directory.ts` |
| `supabaseSentStore` sobre `sent_alerts` (hash SHA-256 con Web Crypto) | `workers/daily/src/store.ts` |
| Canales por marca (`buildNotifiers`) y texto de reconexión (`reconnectText`) | `workers/daily/src/notify.ts` |
| PostgREST mínimo compartido | `workers/daily/src/rest.ts` |
| `scheduled`, despacho por cron (`pickJob`, `runScheduled`) y `GET /health` | `workers/daily/src/index.ts` |
| Informe semanal por marca (`runWeeklyForAllBrands`, `previousWeek`) | `workers/daily/src/weekly.ts` |
| Migración: `reports` (una fila por `brand_id` y `week_start`, RLS por marca) | `db/migrations/0005_reports.sql` |
| Carga de credenciales desde `.env` (`seedBrandCredentials`) y su envoltorio | `workers/daily/src/seed.ts`, `scripts/seed-brand-credentials.ts` |
| Migración: `brand_credentials`, `sent_alerts`, `brands.active`, `brands.notify` | `db/migrations/0002_credentials_and_sent.sql` |
| Configuración de ejemplo sin valores | `workers/daily/wrangler.toml` |

Semanal (lunes 11:00 UTC): para cada marca activa, la semana lunes a domingo anterior en UTC, clave `week_start` (el lunes). Si `reports` ya tiene la fila `skipped` o con `sent_at`, no hace nada; si está guardada sin `sent_at`, reenvía ese texto. Si no hay fila: `syncBrand` propio (el domingo se completa en la corrida diaria de la misma hora), `weeklyFacts` sobre lo guardado; ventas cobradas y gasto en cero dejan `status = 'skipped'` sin envío; si no, `weeklyReport` con `claudeFromEnv` (o `templateReport` sin `ANTHROPIC_API_KEY`/`LLM_MODEL`), guarda `status = 'generated'`, `source` `ai`/`template`, `facts` = `WeeklyFacts` sin formato, y entrega con `deliver`; `sent_at` es el estado de enviado (no usa `sent_alerts`). Una marca con sincronización fallida queda `error` en el resultado, el log y `sync_runs`, sin informe. Migración 0005 sin aplicar.

Agentes (spec 020): el Analista de Ads corre si Meta se leyó bien en la corrida; el de tienda, si Tiendanube se leyó bien. Guardan con `saveRecommendations` (una fila por regla, ventana y sujeto: correr dos veces el mismo día no duplica ni pisa una decisión). Antes de guardar descartan las (regla, sujeto) aprobadas o rechazadas en los últimos 14 días, contados desde `decided_at` o, sin ella, `created_at` (spec 021; tests: `workers/daily/src/no-repeat.test.ts`). Redactan con `claudeFromEnv` si hay `ANTHROPIC_API_KEY` y `LLM_MODEL`; si no, plantilla. Un agente que falla deja `error` en su resultado y en el log, redactado; el otro y el aviso siguen. Tests: `workers/daily/src/agents.test.ts`.

Error de autorización: los conectores lanzan `HttpError` con el estado (`src/connectors/http.ts`); 401 y 403 marcan la credencial `needs_reconnect` y mandan un aviso de reconexión por día. `sync_runs` queda `error` igual.

`brands.notify`: `{"telegram": {"chatId": "..."}, "email": {"to": "..."}}`. Claves de canal en el Worker: `TELEGRAM_BOT_TOKEN`, `RESEND_API_KEY`, `EMAIL_FROM`. Base y cifrado: `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `CRED_ENC_KEY` (32 bytes en base64). Modelo del informe semanal: `ANTHROPIC_API_KEY` (secreto), `LLM_MODEL` (variable), `LLM_MAX_TOKENS` opcional.

`SentStore` acepta métodos síncronos o asíncronos; `deliver` los espera y, si el registro del envío falla, no prueba el canal de respaldo.

Tests: `node --experimental-strip-types --test workers/daily/`.

## Worker de Tiendanube (`workers/tiendanube/`)

Funciones puras sobre `Request`/`Response` para un Cloudflare Worker, sin dependencias nuevas. `fetch`, el almacenamiento y el reloj se inyectan; los tests no usan red. Nada está desplegado.

| Pieza | Ruta |
|---|---|
| Firma HMAC-SHA256 (el cifrado es el módulo común `src/crypto/credentials.ts`) | `workers/tiendanube/src/crypto.ts` |
| `TokenStore` y `memoryStore()` | `workers/tiendanube/src/store.ts` |
| `supabaseStore`: guarda y borra en `brand_credentials` (`source = tiendanube`, `store_or_account_id` = id de la tienda; mismo formato que lee `workers/daily`) | `workers/tiendanube/src/store-supabase.ts` |
| `state` firmado (HMAC con el secreto de la app, vence a los 10 minutos, lleva la marca) | `workers/tiendanube/src/state.ts` |
| `GET /oauth/tiendanube/start?brand=<uuid>` (302 al diálogo) y `GET /oauth/tiendanube/callback` (400 sin `state` válido) | `workers/tiendanube/src/oauth.ts` |
| `POST /webhooks/tiendanube/{store-redact,customers-redact,customers-data-request}` | `workers/tiendanube/src/webhooks.ts` |
| `export default { fetch }`: router, `GET /health`, 404, 503 si falta la base | `workers/tiendanube/src/index.ts` |
| Nombres de variables (sin valores) | `workers/tiendanube/wrangler.toml` |
| Formato de webhooks y firma, con fuentes | `docs/research/2026-12-08-tiendanube-webhooks-y-firma.md` |

Variables: `TN_CLIENT_ID`, `TN_CLIENT_SECRET` (también firma los webhooks), `TOKEN_ENC_KEY` (AES-256, 32 bytes en base64), `SUPABASE_URL` y `SUPABASE_SERVICE_KEY` (guardan el token). Tests: `cd workers/tiendanube && node --experimental-strip-types --test`.
## API de la marca (`workers/api/`)

Worker que devuelve el `DashboardData` de una marca calculado con el núcleo. Funciones puras sobre `Request`/`Response`; acceso, repositorio y `fetch` se inyectan. Sin despliegue: la migración 0003, el alta de tokens y el despliegue los hace una persona.

- `GET /api/dashboard?from=&to=`: `Authorization: Bearer <token>`; el hash SHA-256 del token se busca en `brand_access` (sin `revoked_at`). Sin token válido, 401 sin leer datos. Rango de hasta 366 días o 400.
- `GET /health`: `{ ok: true }`.
- CORS: `Access-Control-Allow-Origin` solo para `ALLOWED_ORIGIN`; el preflight de otro origen da 403.
- Real: KPIs (ventas cobradas, gasto, eficiencia, costo por compra; variación contra el período anterior de igual duración, `null` ante divisor cero), serie diaria, alertas (`detect` por día con la regla del proceso diario, agrupada en episodios) y avisos (tabla `alerts`, hora de Argentina, sin canal).
- Real (spec 021): Paid Growth (`paidGrowthFor`: retorno sobre el gasto, gasto, compras atribuidas, valor de las compras, costo por compra y una fila por campaña ordenada por retorno con su marca `sin-compras`/`retorno-bajo`, `LOW_RETURN_THRESHOLD = 1`) sobre `ad_days`; Store Conversion (`storeConversionFor`: ventas cobradas, pedidos cobrados, ticket, % de pendientes) sobre `orders`; rango sin filas: bloque vacío con `empty`. El embudo va vacío: no se miden visitas.
- Desde la base (spec 021): acciones = recomendaciones vigentes con su estado; agentes reales con su última corrida y sus recomendaciones; informes = `reports` generados. Catálogo sin cifras: módulos y agentes sin implementación ("proximamente"). `priority: null`. Nada viaja con `source: "example"`; el API no importa `series.ts` ni las listas de ejemplo.

| Pieza | Ruta |
|---|---|
| `hashToken`, `authenticate`, `AccessStore`, `memoryAccessStore` | `workers/api/src/auth.ts` |
| `buildDashboard`, `alertsFor`, `noticesFor`, `isValidRange` | `workers/api/src/dashboard.ts` |
| Paid Growth y Store Conversion (`paidGrowthFor`, `campaignRows`, `storeConversionFor`, `variation`) | `workers/api/src/modules.ts` |
| Bandeja, agentes, informes y catálogo (`actionsFor`, `agentsFor`, `reportsFor`, `modulesFor`, `REAL_AGENTS`, `REAL_MODULES`) | `workers/api/src/brand-content.ts` |
| Tests de la spec 021 (prefijo del criterio) | `workers/api/src/paid-store.test.ts` |
| Migración: `ad_days.purchase_value` y `recommendations.decided_at` (aplicar antes de desplegar 021) | `db/migrations/0007_purchase_value_and_decided_at.sql` |
| `ApiRepository` (memoria y Supabase por PostgREST), `supabaseAccessStore` | `workers/api/src/repo.ts` |
| Router `handle`, `corsHeaders`, `depsFromEnv`, export del Worker | `workers/api/src/index.ts` |
| Tests (prefijo del criterio de 010) | `workers/api/src/api.test.ts` |
| Alta de un token: imprime el token y el SQL con su hash | `workers/api/scripts/new-token.ts` |
| Servidor local con una marca sintética en memoria | `workers/api/scripts/dev-server.ts` |
| Tabla `brand_access` (solo hash, RLS, sin políticas) | `db/migrations/0003_brand_access.sql` |
| Configuración de ejemplo sin valores | `workers/api/wrangler.toml` |

Variables del Worker: `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `ALLOWED_ORIGIN`, solo como secretos de Wrangler. Tests: `node --experimental-strip-types --test workers/api/`.

### Recomendaciones de los agentes (spec 020)

La marca sale siempre del acceso: token de la marca, o sesión con `brand` elegida entre las de `brand_members` (ajena: 403). Sin acceso, 401. Nunca llama a Meta ni a Tiendanube: solo lee y cambia `recommendations`. Requiere la migración 0006 aplicada.

- `GET /api/recommendations[?status=proposed|approved|rejected]`: `{ recommendations: RecommendationRecord[] }`, solo las de la ventana más reciente de cada agente, ordenadas por prioridad, agente (Ads primero) e id. Otro `status`, 400.
- `POST /api/recommendations/:id` con `{status: "approved"|"rejected"}` (id con `encodeURIComponent`): 200 `{recommendation}`; 409 `{error, recommendation}` si ya no está `proposed`; 404 si el id no es de la marca; 400 con otro cuerpo. En Supabase es un único `PATCH` filtrado por `status=eq.proposed`.
- El dashboard del API deja "activo" solo a `analista-ads` y `analista-tienda`; los otros agentes van `proximamente` (el Creativo, "Después del curso"), sin corrida ni recomendaciones (spec 021).
- Decidir guarda también `decided_at` (migración 0007).

| Pieza | Ruta |
|---|---|
| Lo vigente, orden y validación del id (`currentRecommendations`, `sortRecommendations`, `AGENT_ORDER`, `parseRecommendationId`) | `workers/api/src/recommendations.ts` |
| Rutas | `workers/api/src/index.ts` |
| `Repository.decideRecommendation` (memoria y PostgREST) | `src/repo/{repository,memory,supabase}.ts` |
| Tests (prefijo del criterio de 020) | `workers/api/src/recommendations.test.ts` |
| Servidor local: corre los dos agentes sobre la marca sintética al arrancar | `workers/api/scripts/dev-server.ts` |

### Ingreso por enlace al email (spec 011)

Supabase Auth con enlace mágico y PKCE. El navegador habla solo con el Worker; el Worker llama a Supabase Auth con `SUPABASE_PUBLISHABLE_KEY` y lee `invites`/`brand_members` con la clave de servicio. Sin `SUPABASE_PUBLISHABLE_KEY` y `AUTH_REDIRECT_URL` las rutas `/auth/*` dan 404 y solo funciona el token por marca. Sin despliegue: activar Auth, cargar la URL de redirección, aplicar la 0004 y la primera invitación los hace una persona. Fuentes de cada endpoint y puntos abiertos: `docs/research/2026-12-08-supabase-auth-otp-pkce-jwks.md`.

- `POST /auth/link {email, codeChallenge}`: siempre 200 con el mismo cuerpo; solo si el email tiene invitación llama a `/auth/v1/otp` con `create_user: true`.
- `POST /auth/session {code, verifier}` y `POST /auth/refresh {refreshToken}`: canje PKCE y renovación; enlace vencido o sesión inválida, 401.
- `POST /auth/logout` (Bearer JWT): revoca el refresh token (`scope=local`), 204.
- `GET /api/me`: pasa las invitaciones sin usar del email a `brand_members` y devuelve `{ email, brands: [{ id, name, role }] }`. Con token de marca, su marca.
- `GET /api/dashboard?…&brand=<id>`: con JWT, la marca sale de `resolveBrand` (ajena: 403 sin leer datos; varias sin `brand`: 400). Con token de marca, como en 010.
- `Authorization: Bearer` con forma de JWT (tres segmentos) va a `verifyJwt`; cualquier otro, a `authenticate` (010, obsoleto, respaldo).

| Pieza | Ruta |
|---|---|
| `verifyJwt` (ES256/RS256, `aud`, `exp`), `cachedJwks`, `resolveBrand`, `MemberStore`, `memoryMemberStore` | `workers/api/src/auth.ts` |
| Llamadas a Supabase Auth (`AuthGateway`: `/otp`, `/token`, `/logout`) | `workers/api/src/gotrue.ts` |
| `supabaseMemberStore` (PostgREST), `brandNames` | `workers/api/src/repo.ts` |
| Rutas `/auth/*` y `/api/me` | `workers/api/src/index.ts` |
| Alta de invitación (usuario con email confirmado + fila de `invites`) | `workers/api/src/invite.ts`, `scripts/invite-user.ts` |
| Tests (prefijo del criterio de 011) | `workers/api/src/login.test.ts` |
| Tablas `brand_members` e `invites` (RLS, una política de lectura propia cada una) | `db/migrations/0004_brand_members.sql` |
| Ingreso local sin Supabase (el enlace sale por consola; JWT firmado con una clave efímera) | `workers/api/scripts/dev-server.ts` |

Variables nuevas del Worker: `SUPABASE_PUBLISHABLE_KEY`, `AUTH_REDIRECT_URL`.

### Panel web (`web/`)

Front Vite + React + TypeScript: lee un `DashboardData` ya calculado desde un `DataProvider.load(brandId, range)`. Con `VITE_API_URL`, la entrada es el ingreso por email (`web/src/auth/`): pedir el enlace, canjear la vuelta, `/api/me`, selector si hay más de una marca; sesión, verificador PKCE y marca elegida en `localStorage`, vencida a los 7 días sin uso; un 401 renueva una vez y si no vuelve al ingreso; "Cambiar de marca" y "Cerrar sesión" en la barra lateral. De respaldo, "Entrar con el código": el token de la marca (010) en `sessionStorage`, que un 401 borra. Sin `VITE_API_URL`, el proveedor es el fixture sintético, que arma los datos de cualquier rango. Lo que llega marcado `source: "example"` se rotula "Ejemplo"; desde la spec 021 el API no marca nada así y el fixture tampoco. Gráficos en SVG propio, sin librerías de UI ni de gráficos. Identidad: `docs/design-system.md`, volcada en `web/src/styles/tokens.css`.

Barra lateral fija; en escritorio la persona la oculta o la muestra y la elección queda en `localStorage` (`risvian.sidebar`); bajo 1024 px es un menú desplegable.

Pantallas (rutas en el hash, parser en `web/src/lib/routes.ts`): Prioridad de la semana (`#/prioridad`, entrada), Resumen, Informes, un módulo por ruta (`#/modulos/<id>`: Paid Growth y Store Conversion activos, los otros 6 con pantalla de módulo no disponible), Agentes (lista y `#/agentes/<id>`), Bandeja de aprobaciones, Alertas e Historial. Cada una con estados cargando, vacío y error. Encabezado con ruta y filtro de período (Esta semana, Este mes, Elegir período) común a todas. Con el fixture los períodos terminan en `TODAY` (2026-12-08); con el API terminan en el día local de Argentina que da el reloj inyectado (`AppConfig.clock`, por defecto el del navegador). El contador "Aprobar N" (`pendingBadge` en `web/src/lib/queue.ts`): con el fixture cuenta las acciones propuestas y lleva a la bandeja; en modo API cuenta las recomendaciones reales `proposed` y lleva a la Prioridad. La insignia de la bandeja lleva número solo con el fixture.

Prioridad en modo API (spec 020): recomendaciones reales de `GET /api/recommendations` (`useRecommendations`, una carga por panel). La principal es la primera `proposed` en el orden del API, con su evidencia y su agente; la cola trae las demás con agente y estado; Aprobar/Rechazar hacen `POST` y la pantalla muestra el estado que devolvió la base. Sin rótulo "Ejemplo" en esas secciones; sin recomendaciones, "Todavía no hay recomendaciones esta semana". Con el fixture, la Prioridad de ejemplo de siempre.

La bandeja nunca ejecuta nada afuera. Con el fixture, aprobar o rechazar guarda una decisión en memoria (`web/src/lib/queue.ts`), que `App` superpone a las acciones y se ve en la cola de la Prioridad. En modo API (spec 021) las acciones son las recomendaciones reales: decidir hace el `POST` de la spec 020 (`decideOnApi`), el estado devuelto reemplaza al cargado (`applyRecStatuses`) y no hay "Deshacer".

Módulos en modo API (spec 021): Paid Growth y Store Conversion muestran los números del API; un rango sin filas muestra su estado vacío sin tarjetas; la tabla de campañas pinta la marca que manda el API ("—" sin costo por compra, "Sin dato" sin retorno medido); el embudo dice "Todavía no medimos visitas: falta conectar la analítica de la tienda". Informes muestra el texto guardado; agentes sin corrida lo dicen. Los únicos archivos de `web/src` que hacen llamadas de red son `web/src/data/apiProvider.ts` (datos y recomendaciones) y `web/src/auth/client.ts`, y los dos hablan solo con el Worker.

| Pieza | Ruta |
|---|---|
| Contrato `DashboardData` (módulos, agentes, acciones, evidencia, prioridad, informes) | `web/src/data/contract.ts` |
| Proveedor y fixture sintético | `web/src/data/provider.ts`, `web/src/data/fixture.ts` |
| Proveedor del API, elección por `VITE_API_URL` y token en `sessionStorage` | `web/src/data/apiProvider.ts` |
| Pantalla de acceso con el código de la marca (respaldo) | `web/src/screens/Acceso.tsx` |
| Ingreso por email: cliente del Worker, PKCE, sesión, vuelta del enlace, pasos del flujo | `web/src/auth/{client,pkce,session,callback,flow}.ts` |
| Pantallas de ingreso, "Entrando…" y selector de marca | `web/src/screens/Ingreso.tsx` |
| Tests del ingreso (render de estados y flujo con fetch falso) | `web/src/auth/ingreso.test.tsx` |
| Rótulo "Ejemplo" (`ExampleNote`, `isExample`) | `web/src/components/ExampleNote.tsx` |
| Recomendaciones reales: tipos del API, traducción al panel (`toAgentRec`), principal, textos del estado vacío | `web/src/data/recommendations.ts` |
| Cliente de recomendaciones (`createRecommendationsClient`) | `web/src/data/apiProvider.ts` |
| Carga y decisiones (`useRecommendations`) | `web/src/lib/useRecommendations.ts` |
| Capturas del modo API (acceso, rechazo, datos sintéticos del servidor local) | `docs/screens/api-*.png`, `docs/screens/overflow-api.json`, `web/scripts/capture-api.mjs` |
| Serie sintética y agregados por rango (el papel de la API) | `web/src/data/series.ts` |
| Contenido sintético de módulos, agentes, acciones e informes | `web/src/data/content.ts` |
| Períodos del filtro, reloj inyectado (`argentinaToday`, `periodsFor`) | `web/src/data/periods.ts` |
| Rutas, decisiones de la bandeja, formateo | `web/src/lib/{routes,queue,format,alerts}.ts` |
| Pantallas | `web/src/screens/{Prioridad,Resumen,Informes,Modulo,Agentes,Bandeja,Alertas,Historial}.tsx` |
| Componentes (barra lateral y encabezado, período, KPI con tendencia, evidencia, gráfico, estados) | `web/src/components/` |
| Tokens y estilos | `web/src/styles/tokens.css`, `web/src/styles/app.css` |
| Tests (`vitest`, junto al código, uno por criterio de 008) | `web/src/**/*.test.{ts,tsx}` |
| Tests de render de la spec 021 y textos de ejemplo que no pueden aparecer en modo API | `web/src/screens/datos-reales.test.tsx`, `web/src/data/exampleStrings.test-helpers.ts` |
| Capturas 1280 y 375 px, y medición de desborde | `docs/screens/*.png`, `docs/screens/overflow.json` |
| Script de capturas (Chrome del sistema vía CDP) | `web/scripts/capture.mjs` |

Correrlo: `web/README.md`. Los evals instalan `web/node_modules` con `npm ci` si falta.

Runtime del núcleo: Node con `--experimental-strip-types`, sin dependencias. Los agentes futuros leen solo los tipos normalizados.

## Despliegue en Cloudflare (`scripts/deploy.sh`, `docs/deploy.md`)

Cinco piezas, cada una con su `wrangler.toml` sin secretos:

| Pieza | Config | Dirección |
|---|---|---|
| panel (Worker con assets de `web/dist`, modo SPA) | `web/wrangler.toml` | dominio `app.risvian.com` |
| `api` | `workers/api/wrangler.toml` | routes `api.risvian.com/api/*`, `/health` |
| `tiendanube` | `workers/tiendanube/wrangler.toml` | routes `api.risvian.com/oauth/tiendanube/*`, `/webhooks/tiendanube/*` |
| `meta` | `workers/meta/wrangler.toml` | route `api.risvian.com/oauth/meta/*`; cron `0 6 * * *`; `/health` en `/oauth/meta/health` y en su `workers.dev` |
| `daily` | `workers/daily/wrangler.toml` | sin route; cron `0 11 * * *`; `/health` en su `workers.dev` |

- `scripts/deploy.sh <pieza|all> [--dry-run]`: variables no secretas obligatorias del entorno (`SUPABASE_URL` en `api` y `daily`, `META_APP_ID` y `SUPABASE_URL` en `meta`, `VITE_API_URL` en `web`) pasadas con `--var`; con `--dry-run` no llama a `wrangler` ni a `npm`.
- Secretos: `wrangler secret put`; la tabla pieza → nombre → origen está en `docs/deploy.md`.
- `.wrangler/` está en `.gitignore`.
- Abiertos (en `docs/deploy.md`): la cuenta publicitaria de Meta (`store_or_account_id`) no se carga desde el botón.
