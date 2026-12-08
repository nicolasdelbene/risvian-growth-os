# risvian-growth-os — Arquitectura (as-built)

```mermaid
flowchart TD
  TN[Tiendanube API] --> DC[data-core]
  META[Meta Ads API] --> DC
  DC --> AL[alert-spend-without-purchases]
  AL --> AD[alert-delivery]
  AD --> TG[Telegram]
  AD -. respaldo .-> EM[email Resend]
  DC --> BS[brand-data-store]
  BS --> PG[(Postgres Supabase)]
```

> Describe lo construido, nunca lo planeado — lo que falta vive en `specs/`.

## Qué hay

Un comando que lee Tiendanube y Meta de una marca, normaliza, calcula, arma el texto de una alerta y, solo con `--send`, lo entrega por Telegram (respaldo: email). Sin IA. La persistencia por marca (`brand-data-store`) existe como código y migración, sin base conectada.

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
| Migración Postgres (5 tablas, `brand_id`, RLS; no aplicada a ninguna base) | `db/migrations/0001_init.sql` |
| Contrato `Repository` (todo método lleva `brandId`) | `src/repo/repository.ts` |
| Implementaciones: memoria (tests) y Supabase por PostgREST con `fetch` inyectado | `src/repo/memory.ts`, `src/repo/supabase.ts` |
| Sincronización de una marca (`syncBrand`: conectores, guardado, `sync_runs`) | `src/sync.ts` |
| Tests (`node:test`, junto al código) | `src/**/*.test.ts` |

Runtime: Node con `--experimental-strip-types`, sin dependencias. Los agentes futuros leen solo los tipos normalizados.

Canales: se activan los que tengan sus variables completas (`TELEGRAM_BOT_TOKEN` + `TELEGRAM_CHAT_ID`; `RESEND_API_KEY` + `EMAIL_FROM` + `EMAIL_TO`), Telegram primero. Sin `--send` no se llama a ningún canal.
