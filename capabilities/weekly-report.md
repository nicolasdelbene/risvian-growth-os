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
