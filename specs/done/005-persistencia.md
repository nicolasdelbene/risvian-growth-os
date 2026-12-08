---
spec: 005
type: feature
status: implementada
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

### brand-data-store · ADDED
Purpose: Guardar por marca pedidos, días de anuncios, alertas y corridas de sincronización detrás de una interfaz que se prueba sin base.

#### Requirement: Las escrituras son idempotentes por clave natural
`upsertOrders`, `upsertAdDays` y `saveAlerts` SHALL reemplazar la fila con la misma clave natural y no agregar otra.
Evals: S005-C2

##### Scenario: Mismos datos dos veces
- WHEN se guardan dos veces los mismos pedidos, días de anuncios y alertas de una marca
- THEN el número de filas es el mismo después de la segunda vez

#### Requirement: Una marca nunca lee filas de otra
Toda lectura del `Repository` SHALL devolver solo filas de la marca pedida.
Evals: S005-C3

##### Scenario: Dos marcas con datos
- WHEN la marca A y la marca B tienen pedidos, anuncios y alertas guardados
- THEN `listOrders`, `listAdDays` y `listAlerts` de A no incluyen ninguna fila de B

#### Requirement: supabaseRepository habla PostgREST con credenciales en cabeceras y errores genéricos
`supabaseRepository` SHALL enviar `apikey` y `Authorization` en cada petición, `Prefer: resolution=merge-duplicates` en las escrituras, filtrar las lecturas por `brand_id` y SHALL lanzar un error que no contiene la clave ni la URL ante una falla.
Evals: S005-C4

##### Scenario: Falla de red o respuesta 500
- WHEN el fetch lanza o responde 500 con la clave en el cuerpo
- THEN el error lanzado no contiene la clave ni la URL

#### Requirement: syncBrand guarda lo traído y registra la corrida aunque un conector falle
`syncBrand` SHALL guardar pedidos y anuncios de la marca y registrar una corrida `ok`, o `error` con un mensaje que nombra la fuente y no el error original si algún conector falla, sin lanzar.
Evals: S005-C5

##### Scenario: Tiendanube caído
- WHEN `fetchOrders` lanza y `fetchAdDays` responde
- THEN se guardan los anuncios, no hay pedidos y la corrida queda en `error`

#### Requirement: La migración define las cinco tablas con brand_id y RLS
`db/migrations/0001_init.sql` SHALL crear `brands`, `orders`, `ad_days`, `alerts` y `sync_runs`, cada una con `brand_id`, `enable row level security` y una política.
Evals: S005-C6

##### Scenario: Revisión del archivo
- WHEN se lee la migración
- THEN cada una de las cinco tablas tiene `brand_id`, RLS habilitada y una política por `brand_id`

### brand-data-store · DIAGRAM

```mermaid
flowchart TD
  SYNC[syncBrand] --> REPO[Repository]
  REPO --> MEM[memoryRepository: tests]
  REPO --> SB[supabaseRepository: PostgREST]
  SB --> DB[(Postgres con RLS por brand_id)]
```

## Cierre

`status: implementada`, spec en `specs/done/`, `ARCHITECTURE.md` actualizado, trailer `Listo-para-merge: si`. Crear el proyecto y aplicar la migración lo hace la persona.

## Evidencia

Salida de `evals/run.sh` (2026-12-08), resumida a una línea por chequeo:

```
PASS S001-C1..C9   (sin regresión; C9 ahora lee db/migrations/0001_init.sql porque db/schema.sql se elimina)
PASS S005-C1  src/repo/*.test.ts + src/sync.test.ts: 9 tests, 0 fail
PASS S005-C2  memory.test.ts [upsert dos veces]: pass 1
PASS S005-C3  memory.test.ts [nunca lee filas]: pass 1
PASS S005-C4  supabase.test.ts: pass 4
PASS S005-C5  sync.test.ts: pass 3
PASS S005-C6  5 tablas con brand_id, RLS y una política cada una
PASS S005-C7  ningún archivo versionado contiene patrones de clave ni valores de .env
```

Sin red ni base real. Crear el proyecto Supabase y aplicar la migración queda para la persona.
