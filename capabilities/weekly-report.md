# Weekly report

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

## Purpose
Escribir cada semana un informe corto de ventas y anuncios para la dueña de la marca, con todos los números calculados por código y la IA limitada a redactar sobre esos números.

## Requirements

### Requirement: Los hechos de la semana se calculan con código
`weeklyFacts` SHALL calcular ventas cobradas, gasto, eficiencia, costo por compra, variación contra la semana previa de igual largo, mejor y peor campaña y caída fuerte, y SHALL devolver `null` donde el divisor es cero.
Evals: S006-C1, S006-C2

#### Scenario: Semana sin anuncios
- WHEN `weeklyFacts` recibe pedidos cobrados y ningún día de anuncios
- THEN el gasto es 0 AND eficiencia, costo por compra y variación del gasto son `null` AND no hay mejor ni peor campaña

#### Scenario: Caída fuerte
- WHEN las ventas cobradas caen 30% o más contra la semana previa
- THEN `strongDrop` es `true`

### Requirement: Un texto con un número que no está en los hechos se rechaza
`verify` SHALL rechazar un texto con un número que no aparece, con el mismo formato local, en los hechos formateados, y SHALL aceptar uno que usa solo esos números, tiene hasta 180 palabras y termina con una sola línea `Acción prioritaria:`.
Evals: S006-C3

#### Scenario: Número inventado
- WHEN el texto dice `$ 61.000` y los hechos dicen `$ 60.000`
- THEN `verify` devuelve `ok: false` con `61.000` como inventado

### Requirement: Si la IA falla dos veces sale el informe de plantilla
`weeklyReport` SHALL reintentar una vez cuando el texto de la IA no pasa `verify` y SHALL devolver el informe de plantilla si vuelve a fallar; con un texto que pasa SHALL devolver el texto de la IA.
Evals: S006-C4

#### Scenario: IA que inventa dos veces
- WHEN el `LlmClient` devuelve dos veces un texto con un número inventado
- THEN el resultado tiene `source: "plantilla"` y su texto es el de `templateReport`

### Requirement: La IA recibe solo los hechos, nunca datos crudos
El prompt SHALL contener los hechos formateados y SHALL no contener ids de pedidos, fechas crudas, ids de campañas ni campos de las APIs.
Evals: S006-C5

#### Scenario: Prompt capturado por el fake
- WHEN `weeklyReport` corre con un `LlmClient` fake
- THEN el prompt capturado incluye los hechos AND no incluye ningún id de pedido

### Requirement: El cliente Claude arma la petición desde configuración y no filtra la clave
`claudeClient` SHALL hacer un POST a `https://api.anthropic.com/v1/messages` con `x-api-key`, `anthropic-version` y el modelo de `LLM_MODEL`, y SHALL lanzar errores que empiezan con `LLM:` y no contienen la clave.
Evals: S006-C6

#### Scenario: La API responde 401 con la clave en el cuerpo
- WHEN el fetch responde 401 con la clave en el cuerpo
- THEN el error lanzado no contiene la clave

### Requirement: El informe de plantilla respeta la voz
`templateReport` SHALL tener hasta 180 palabras, SHALL terminar con una sola línea `Acción prioritaria:` y SHALL pasar `verify` con sus propios hechos.
Evals: S006-C7

#### Scenario: Los seis casos sintéticos
- WHEN `templateReport` se arma para cada caso de `evals/cases/weekly/`
- THEN cada texto tiene hasta 180 palabras AND su última línea empieza con `Acción prioritaria:`

### Requirement: El repo no versiona claves ni datos reales
Los archivos versionados SHALL no contener patrones de claves de Anthropic o Meta ni valores de `.env`, y cada caso de `evals/cases/weekly/` SHALL declararse `"synthetic": true`.
Evals: S006-C8

#### Scenario: Una clave pegada en un archivo
- WHEN un archivo del repo contiene una clave con forma de clave de Anthropic
- THEN el chequeo S006-C8 da FAIL

### Requirement: Cada lunes cada marca activa recibe su informe sin que una falla frene a las demás
`runWeeklyForAllBrands` SHALL correr cada marca activa por separado sobre la semana lunes a domingo anterior en UTC, SHALL sincronizar la marca, generar el informe, guardarlo en `reports` y enviarlo por los canales de `brands.notify`, y SHALL dejar `error` en el resultado y en el log de la marca que falla sin frenar a las demás.
Evals: S013-C1, S013-C2

#### Scenario: Tres marcas, una con Meta caído
- WHEN Meta responde 500 para una de tres marcas
- THEN las otras dos guardan y envían su informe AND la fallida queda `error` en el resultado, en el log y en `sync_runs` AND no se guarda ni envía informe para ella

### Requirement: Un informe por marca y semana
`runWeeklyForAllBrands` SHALL guardar una sola fila por `brand_id` y `week_start` y SHALL no reenviar un informe con `sent_at`; un informe guardado sin `sent_at` SHALL reenviarse con el mismo texto en la corrida siguiente.
Evals: S013-C3

#### Scenario: Dos corridas el mismo lunes
- WHEN el proceso semanal corre dos veces para la misma semana
- THEN el canal recibe un solo envío por marca AND las filas de `reports` no cambian

#### Scenario: Semana siguiente
- WHEN el proceso corre el lunes siguiente
- THEN se guarda y envía un informe nuevo con el nuevo `week_start`

### Requirement: Sin credenciales del modelo el informe programado es el de plantilla
`runWeeklyForAllBrands` SHALL guardar y enviar `templateReport` con `source = 'template'` cuando no hay cliente del modelo, y SHALL usar `weeklyReport` cuando lo hay, guardando `source = 'ai'` solo si el texto de la IA pasó `verify`.
Evals: S013-C4, S013-C5

#### Scenario: Sin ANTHROPIC_API_KEY ni LLM_MODEL
- WHEN el Worker corre sin cliente del modelo
- THEN el informe guardado es `templateReport` de sus hechos AND `source` es `template`

#### Scenario: IA que inventa un número
- WHEN la IA falsa devuelve dos veces un número que no está en los hechos
- THEN se guarda la plantilla con `source = 'template'`

#### Scenario: IA correcta
- WHEN la IA falsa devuelve un texto que pasa `verify`
- THEN se guarda y envía ese texto con `source = 'ai'`

### Requirement: Una semana sin ventas ni gasto queda skipped
`runWeeklyForAllBrands` SHALL guardar una fila `status = 'skipped'` sin texto ni envío cuando las ventas cobradas y el gasto de la semana son cero, y SHALL no llamar al modelo ni a los canales.
Evals: S013-C6

#### Scenario: Semana vacía
- WHEN la marca no tiene ventas cobradas ni gasto en la semana
- THEN ningún canal recibe envíos AND `reports` tiene una fila `skipped` con `body` nulo

### Requirement: La tabla reports se aísla por marca
`db/migrations/0005_reports.sql` SHALL crear `reports` con `brand_id`, clave `(brand_id, week_start)`, RLS habilitado y una política por marca.
Evals: S013-C8

#### Scenario: Lectura de la migración
- WHEN se revisa `0005_reports.sql`
- THEN la tabla tiene `brand_id`, `week_start`, `body`, `source`, `facts`, `created_at` y `sent_at` AND RLS AND una política

### Requirement: El informe programado no expone secretos
`runWeeklyForAllBrands` SHALL producir logs, resultados y filas de `reports` y `sync_runs` sin tokens, claves ni destinos, aunque las respuestas de los conectores, los canales o el modelo los contengan.
Evals: S013-C9

#### Scenario: Fallas que arrastran el token y la clave del modelo
- WHEN un conector responde con el token en el cuerpo, Telegram falla y el modelo falla con la clave en el mensaje
- THEN ninguno de esos valores aparece en logs, resultados ni filas
