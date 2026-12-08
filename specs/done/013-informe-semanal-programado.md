---
spec: 013
type: feature
status: implementada
agent: ambiguous-spec
depends_on: 006, 009
---

# 013 · Informe semanal programado

## Objetivo

Cada semana, para cada marca activa, el Worker diario genera el informe de la spec 006, lo guarda en la base y lo envía por los canales de la marca. El texto queda disponible para el panel (pantalla Informes).

## Reglas

- Se programa en `workers/daily` con un segundo cron semanal (lunes 11:00 UTC) y el mismo manejo de fallas por marca que el proceso diario: una marca que falla no frena a las demás.
- Usa `weeklyReport` (spec 006) tal cual: los números salen de `weeklyFacts`, la IA solo redacta, el chequeo rechaza números inventados. Sin credenciales del modelo (`ANTHROPIC_API_KEY`, `LLM_MODEL`) usa el informe de plantilla y lo deja registrado en `reports.source = 'template'`.
- Idempotencia: un informe por marca y semana (clave `brand_id + week_start`); correr dos veces la misma semana no duplica ni reenvía.
- La semana es lunes a domingo anterior completos, en UTC.
- Sin ventas ni gasto en la semana: no se genera ni envía informe; queda registro `skipped`.
- Ningún secreto ni dato sin calcular por código llega al modelo. Repo público: datos sintéticos, cliente de IA fake en los tests.

## Alcance

- `db/migrations/0005_reports.sql`: `reports (brand_id, week_start, body, source ('ai'|'template'), facts jsonb, created_at, sent_at)` con RLS por `brand_id` como el resto.
- `workers/daily/src/weekly.ts`: `runWeeklyForAllBrands(deps)`.
- `workers/daily/src/index.ts`: despacha por `event.cron` al diario o al semanal; `wrangler.toml` agrega el cron semanal.
- Ampliar `Repository` con `saveReport`/`listReports` (siempre con `brandId`), implementaciones en memoria y Supabase.
- `ARCHITECTURE.md` y capacidad `weekly-report` actualizados.

Fuera de alcance: edición del informe, informes mensuales, el panel que los muestra (spec 010 en adelante).

## Criterios de aceptación

Cada uno tiene su chequeo en `evals/run.sh`.

1. Los tests nuevos de `workers/daily/` y `src/repo/` pasan.
2. Con 3 marcas sintéticas, una con falla, las otras 2 generan, guardan y envían su informe; la fallida queda registrada sin frenar al resto.
3. Segunda corrida de la misma semana: no duplica filas ni reenvía; la semana siguiente sí genera otro.
4. Sin credenciales del modelo, el informe es de plantilla y `source = 'template'`.
5. Con IA fake que inventa un número, el guardado es la plantilla; con IA correcta, `source = 'ai'`.
6. Semana sin ventas ni gasto: no se envía y queda `skipped`.
7. El despacho por `event.cron` elige correctamente diario o semanal (test).
8. `0005_reports.sql` define la tabla con `brand_id`, RLS habilitado y una política.
9. Ningún valor de prueba (claves, tokens) aparece en logs ni errores.

## Capability changes

### weekly-report · DIAGRAM

```mermaid
flowchart TD
  IN[pedidos y dias de anuncios normalizados] --> F[weeklyFacts]
  F --> X[formatFacts: hechos en formato local]
  X --> P[buildPrompt]
  P --> L[LlmClient complete]
  L --> V{verify: numeros, palabras, accion final}
  V -- ok --> IA[informe de la IA]
  V -- falla 1 --> R[reintento con el motivo]
  R --> L
  V -- falla 2 --> T[templateReport sin IA]
  CW[cron lunes 11:00 UTC] --> WK[runWeeklyForAllBrands: semana lunes a domingo anterior]
  WK --> EX{ya hay fila en reports para la semana?}
  EX -- skipped o enviada --> FIN[nada que hacer]
  EX -- guardada sin enviar --> SEND[deliver del texto guardado]
  EX -- no --> SY[syncBrand de la marca]
  SY -- error --> ERR[resultado error, sigue la proxima marca]
  SY -- ok --> F
  F --> Z{ventas y gasto en cero?}
  Z -- si --> SK[reports status skipped, sin envio]
  Z -- no --> M{hay ANTHROPIC_API_KEY y LLM_MODEL?}
  M -- no --> T
  M -- si --> X
  IA --> SV[reports: una fila por marca y semana]
  T --> SV
  SV --> SEND
  SEND --> SA[reports.sent_at]
```

### weekly-report · ADDED

#### Requirement: Cada lunes cada marca activa recibe su informe sin que una falla frene a las demás
`runWeeklyForAllBrands` SHALL correr cada marca activa por separado sobre la semana lunes a domingo anterior en UTC, SHALL sincronizar la marca, generar el informe, guardarlo en `reports` y enviarlo por los canales de `brands.notify`, y SHALL dejar `error` en el resultado y en el log de la marca que falla sin frenar a las demás.
Evals: S013-C1, S013-C2

##### Scenario: Tres marcas, una con Meta caído
- WHEN Meta responde 500 para una de tres marcas
- THEN las otras dos guardan y envían su informe AND la fallida queda `error` en el resultado, en el log y en `sync_runs` AND no se guarda ni envía informe para ella

#### Requirement: Un informe por marca y semana
`runWeeklyForAllBrands` SHALL guardar una sola fila por `brand_id` y `week_start` y SHALL no reenviar un informe con `sent_at`; un informe guardado sin `sent_at` SHALL reenviarse con el mismo texto en la corrida siguiente.
Evals: S013-C3

##### Scenario: Dos corridas el mismo lunes
- WHEN el proceso semanal corre dos veces para la misma semana
- THEN el canal recibe un solo envío por marca AND las filas de `reports` no cambian

##### Scenario: Semana siguiente
- WHEN el proceso corre el lunes siguiente
- THEN se guarda y envía un informe nuevo con el nuevo `week_start`

#### Requirement: Sin credenciales del modelo el informe programado es el de plantilla
`runWeeklyForAllBrands` SHALL guardar y enviar `templateReport` con `source = 'template'` cuando no hay cliente del modelo, y SHALL usar `weeklyReport` cuando lo hay, guardando `source = 'ai'` solo si el texto de la IA pasó `verify`.
Evals: S013-C4, S013-C5

##### Scenario: Sin ANTHROPIC_API_KEY ni LLM_MODEL
- WHEN el Worker corre sin cliente del modelo
- THEN el informe guardado es `templateReport` de sus hechos AND `source` es `template`

##### Scenario: IA que inventa un número
- WHEN la IA falsa devuelve dos veces un número que no está en los hechos
- THEN se guarda la plantilla con `source = 'template'`

##### Scenario: IA correcta
- WHEN la IA falsa devuelve un texto que pasa `verify`
- THEN se guarda y envía ese texto con `source = 'ai'`

#### Requirement: Una semana sin ventas ni gasto queda skipped
`runWeeklyForAllBrands` SHALL guardar una fila `status = 'skipped'` sin texto ni envío cuando las ventas cobradas y el gasto de la semana son cero, y SHALL no llamar al modelo ni a los canales.
Evals: S013-C6

##### Scenario: Semana vacía
- WHEN la marca no tiene ventas cobradas ni gasto en la semana
- THEN ningún canal recibe envíos AND `reports` tiene una fila `skipped` con `body` nulo

#### Requirement: La tabla reports se aísla por marca
`db/migrations/0005_reports.sql` SHALL crear `reports` con `brand_id`, clave `(brand_id, week_start)`, RLS habilitado y una política por marca.
Evals: S013-C8

##### Scenario: Lectura de la migración
- WHEN se revisa `0005_reports.sql`
- THEN la tabla tiene `brand_id`, `week_start`, `body`, `source`, `facts`, `created_at` y `sent_at` AND RLS AND una política

#### Requirement: El informe programado no expone secretos
`runWeeklyForAllBrands` SHALL producir logs, resultados y filas de `reports` y `sync_runs` sin tokens, claves ni destinos, aunque las respuestas de los conectores, los canales o el modelo los contengan.
Evals: S013-C9

##### Scenario: Fallas que arrastran el token y la clave del modelo
- WHEN un conector responde con el token en el cuerpo, Telegram falla y el modelo falla con la clave en el mensaje
- THEN ninguno de esos valores aparece en logs, resultados ni filas

### daily-run · DIAGRAM

```mermaid
flowchart TD
  EV[evento programado] --> PJ{pickJob: event.cron}
  PJ -- semanal --> WK[runWeeklyForAllBrands, capacidad weekly-report]
  PJ -- otro --> NADA[log, no corre nada]
  PJ -- diario --> LB[marcas activas]
  LB --> CRED{credenciales completas y descifradas?}
  CRED -- no --> ERR[sync_runs error, sigue la próxima marca]
  CRED -- si --> SY[syncBrand: Tiendanube y Meta]
  SY --> AU{401 o 403?}
  AU -- si --> NR[credencial needs_reconnect]
  NR --> RC[aviso de reconexion, una vez por dia]
  RC --> MT
  AU -- no --> MT{Meta leido hoy?}
  MT -- no --> FIN[sin deteccion]
  MT -- si --> DT[detect sobre dias completos]
  DT --> TX{hay alerta?}
  TX -- no --> FIN
  TX -- si --> SV[alerts: una fila por dia]
  SV --> DL[deliver con sent_alerts]
```

### daily-run · MODIFIED

#### Requirement: El Worker declara el cron sin secretos
`workers/daily/wrangler.toml` SHALL declarar `crons = ["0 11 * * *", "0 11 * * MON"]` y SHALL nombrar los secretos solo en comentarios, sin valores.
Evals: S009-C9, S013-C7

##### Scenario: Lectura del archivo
- WHEN se revisa `wrangler.toml`
- THEN el cron diario y el semanal están declarados AND ninguna variable trae valor

### daily-run · ADDED

#### Requirement: El evento programado elige la corrida por su cron
`pickJob` SHALL devolver `daily` para `0 11 * * *`, `weekly` para `0 11 * * MON` y nada para cualquier otra expresión, y `runScheduled` SHALL correr solo la corrida elegida.
Evals: S013-C7

##### Scenario: Lunes a las 11:00 UTC
- WHEN llegan los dos eventos del lunes, uno con cada cron
- THEN el diario corre `runAllBrands` AND el semanal corre `runWeeklyForAllBrands` AND un cron desconocido solo deja una línea en el log

## Cierre

`status: implementada`, spec en `specs/done/`, `ARCHITECTURE.md` actualizado, decisiones en `decisions.md`, trailer `Listo-para-merge: si`. Aplicar la migración, cargar `ANTHROPIC_API_KEY` y `LLM_MODEL` y redesplegar lo hace la persona.
