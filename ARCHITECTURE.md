# risvian-growth-os — Arquitectura (as-built)

```mermaid
flowchart TD
  TN[Tiendanube API] --> DC[data-core]
  META[Meta Ads API] --> DC
  DC --> AL[alert-spend-without-purchases]
  AL --> OUT[texto de alerta en stdout]
  TNB[Tiendanube botón y webhooks] --> TC[tiendanube-connection]
  TC --> TS[TokenStore con token cifrado]
```

> Describe lo construido, nunca lo planeado — lo que falta vive en `specs/`.

## Qué hay

Un comando que lee Tiendanube y Meta de una marca, normaliza, calcula y emite el texto de una alerta. Sin IA, sin base de datos, sin envío.

| Pieza | Ruta |
|---|---|
| Tipos normalizados (`Order`, `AdDay`) | `src/types.ts` |
| Conectores (parte pura `normalize*`, parte de red `fetch*`) | `src/connectors/tiendanube.ts`, `src/connectors/meta.ts` |
| Métricas (`marketingEfficiency`, `cpa`, `salesByDay`) | `src/metrics.ts` |
| Alerta gasto sin compras (`detect`) | `src/alerts/spend-without-purchases.ts` |
| Texto de la alerta (`renderAlert`) | `src/render.ts` |
| Corrida diaria | `scripts/run-daily.ts` |
| Borrador del esquema Postgres (no aplicado) | `db/schema.sql` |
| Tests (`node:test`, junto al código) | `src/**/*.test.ts` |

Runtime: Node con `--experimental-strip-types`, sin dependencias. Los agentes futuros leen solo los tipos normalizados.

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
