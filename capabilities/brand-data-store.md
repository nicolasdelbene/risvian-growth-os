# Brand data store

```mermaid
flowchart TD
  SYNC[syncBrand] --> REPO[Repository]
  REPO --> MEM[memoryRepository: tests]
  REPO --> SB[supabaseRepository: PostgREST]
  SB --> DB[(Postgres con RLS por brand_id)]
```

## Purpose
Guardar por marca pedidos, días de anuncios, alertas y corridas de sincronización detrás de una interfaz que se prueba sin base.

## Requirements

### Requirement: Las escrituras son idempotentes por clave natural
`upsertOrders`, `upsertAdDays` y `saveAlerts` SHALL reemplazar la fila con la misma clave natural y no agregar otra.
Evals: S005-C2

#### Scenario: Mismos datos dos veces
- WHEN se guardan dos veces los mismos pedidos, días de anuncios y alertas de una marca
- THEN el número de filas es el mismo después de la segunda vez

### Requirement: Una marca nunca lee filas de otra
Toda lectura del `Repository` SHALL devolver solo filas de la marca pedida.
Evals: S005-C3

#### Scenario: Dos marcas con datos
- WHEN la marca A y la marca B tienen pedidos, anuncios y alertas guardados
- THEN `listOrders`, `listAdDays` y `listAlerts` de A no incluyen ninguna fila de B

### Requirement: supabaseRepository habla PostgREST con credenciales en cabeceras y errores genéricos
`supabaseRepository` SHALL enviar `apikey` y `Authorization` en cada petición, `Prefer: resolution=merge-duplicates` en las escrituras, filtrar las lecturas por `brand_id` y SHALL lanzar un error que no contiene la clave ni la URL ante una falla.
Evals: S005-C4

#### Scenario: Falla de red o respuesta 500
- WHEN el fetch lanza o responde 500 con la clave en el cuerpo
- THEN el error lanzado no contiene la clave ni la URL

### Requirement: syncBrand guarda lo traído y registra la corrida aunque un conector falle
`syncBrand` SHALL guardar pedidos y anuncios de la marca y registrar una corrida `ok`, o `error` con un mensaje que nombra la fuente y no el error original si algún conector falla, sin lanzar.
Evals: S005-C5

#### Scenario: Tiendanube caído
- WHEN `fetchOrders` lanza y `fetchAdDays` responde
- THEN se guardan los anuncios, no hay pedidos y la corrida queda en `error`

### Requirement: La migración define las cinco tablas con brand_id y RLS
`db/migrations/0001_init.sql` SHALL crear `brands`, `orders`, `ad_days`, `alerts` y `sync_runs`, cada una con `brand_id`, `enable row level security` y una política.
Evals: S005-C6

#### Scenario: Revisión del archivo
- WHEN se lee la migración
- THEN cada una de las cinco tablas tiene `brand_id`, RLS habilitada y una política por `brand_id`

### Requirement: Las recomendaciones se guardan una sola vez por marca, regla, ventana y sujeto
`saveRecommendations` SHALL guardar cada recomendación una sola vez por `(brand_id, rule, window_start, subject)` y SHALL no pisar la fila ya guardada; `supabaseRepository` SHALL enviar `on_conflict=brand_id,rule,window_start,subject` con `Prefer: resolution=ignore-duplicates`.
Evals: S014-C6

#### Scenario: Mismas recomendaciones dos veces
- WHEN se guardan dos veces las mismas recomendaciones de una marca
- THEN el número de filas es el mismo AND la fila guardada primero no cambia

### Requirement: La migración 0006 define recommendations con brand_id y RLS
`db/migrations/0006_recommendations.sql` SHALL crear `recommendations` con `brand_id`, las columnas de la spec 014 más `subject`, la clave única `(brand_id, rule, window_start, subject)`, `enable row level security` y una política por `brand_id`.
Evals: S014-C8

#### Scenario: Revisión del archivo
- WHEN se lee la migración
- THEN la tabla tiene `brand_id`, la clave única, RLS habilitada y una sola política

### Requirement: La migración 0007 guarda el valor atribuido y la fecha de decisión
`db/migrations/0007_purchase_value_and_decided_at.sql` SHALL agregar `ad_days.purchase_value` (numérico, `null` = no medido) y `recommendations.decided_at`; `supabaseRepository` SHALL escribir `purchase_value` (`null` sin dato), SHALL leer un `null` como valor ausente y SHALL guardar `decided_at` al decidir.
Evals: S021-C12

#### Scenario: Una fila con valor y otra sin
- WHEN se guardan y se leen dos filas, una con valor 25,5 y otra sin valor
- THEN el cuerpo lleva 25,5 y `null` AND al leer la segunda no trae `purchaseValue`
