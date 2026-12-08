---
spec: 005
type: feature
status: aprobada
agent: complete-spec
depends_on: 001, 002
---

# 005 · Persistencia de datos por marca

## Objetivo

Guardar pedidos, días de anuncios y alertas por marca en Postgres (Supabase), detrás de una interfaz que se prueba sin base. Es la capa que luego alimenta el panel y los agentes.

## Reglas

- Una sola base con `brand_id` en cada tabla y RLS: una marca nunca lee datos de otra.
- Un contrato `Repository` con dos implementaciones: `memoryRepository()` (tests) y `supabaseRepository({url, key, fetch})` sobre la API REST de PostgREST con `fetch` inyectado. Sin librería de Supabase.
- Las escrituras son idempotentes (`upsert` por clave natural): correr la sincronización dos veces no duplica filas.
- Sin base real en esta spec: nada se aplica ni se conecta. Las migraciones quedan como archivos listos para aplicar.
- Repo público: datos sintéticos, sin secretos.

## Alcance

- `db/migrations/0001_init.sql`: tablas `brands`, `orders`, `ad_days`, `alerts`, `sync_runs` con claves naturales, índices y RLS por `brand_id`, partiendo de `db/schema.sql` (que se reemplaza por las migraciones y se elimina).
- `src/repo/repository.ts`: `Repository {upsertOrders, upsertAdDays, saveAlerts, listOrders, listAdDays, listAlerts, recordSync}` siempre con `brandId`.
- `src/repo/memory.ts` y `src/repo/supabase.ts`.
- `src/sync.ts`: `syncBrand(brand, deps)` trae pedidos y anuncios con los conectores de la spec 001, los normaliza y los guarda; registra la corrida en `sync_runs`.

Fuera de alcance: crear el proyecto Supabase, aplicar migraciones, autenticación de usuarios, el panel.

## Criterios de aceptación

Cada uno tiene su chequeo en `evals/run.sh`.

1. Los tests de `src/repo/` y `src/sync.ts` pasan con `node --experimental-strip-types --test`.
2. `upsertOrders` y `upsertAdDays` dos veces con los mismos datos dejan el mismo número de filas.
3. Con dos marcas, `listOrders(brandA)` nunca devuelve filas de `brandB`.
4. `supabaseRepository` arma las peticiones correctas (URL, cabeceras `apikey`/`Authorization`, `Prefer: resolution=merge-duplicates`, filtro `brand_id`) contra un fetch fake y lanza error genérico ante falla, sin filtrar la clave.
5. `syncBrand` con conectores fake guarda lo esperado y registra la corrida, también cuando un conector falla (estado `error`).
6. `0001_init.sql` define las 5 tablas con `brand_id` y `enable row level security` en cada una, con una política por tabla.
7. Ningún archivo versionado contiene claves ni datos reales.

## Capability changes

El agente escribe la sección en el formato exacto de `capabilities/README.md`: agrega la capacidad `brand-data-store`.

## Cierre

`status: implementada`, spec en `specs/done/`, `ARCHITECTURE.md` actualizado, trailer `Listo-para-merge: si`. Crear el proyecto y aplicar la migración lo hace la persona.
