---
spec: 006
type: feature
status: implementada
agent: ambiguous-spec
depends_on: 001
---

# 006 · Informe semanal con IA

## Objetivo

Cada semana, un informe corto para la dueña de la marca: qué pasó con ventas y anuncios, qué mirar y qué hacer primero. Los números los calcula código; la IA solo redacta e interpreta sobre números ya calculados.

## Reglas

- Un único módulo `llm` con interfaz `LlmClient {complete(prompt, opts)}`; la implementación Claude usa la API HTTP de Anthropic con `fetch` inyectado y el modelo configurable por variable (`LLM_MODEL`). Sin SDK ni framework de agentes. No hardcodear precios ni nombres de modelo fuera de la configuración.
- Primero `weeklyFacts(orders, adDays, range)` calcula todos los números (ventas cobradas, gasto, eficiencia, costo por compra, variación contra la semana previa, mejor y peor campaña). La IA recibe solo ese objeto, nunca respuestas crudas de API.
- Verificación: tras generar el texto, un chequeo propone cada número del texto y falla si alguno no está en los hechos (con formato local). Si falla, reintenta una vez y si vuelve a fallar emite un informe de plantilla sin IA.
- Voz: acciones, con evidencia, directa, en voseo; máximo 180 palabras; termina con una sola acción prioritaria.
- Repo público: casos sintéticos, sin claves. Los tests usan un `LlmClient` fake.

## Alcance

- `src/llm/client.ts` (interfaz) y `src/llm/claude.ts`.
- `src/report/facts.ts`, `src/report/prompt.ts`, `src/report/verify.ts`, `src/report/weekly.ts`, `src/report/template.ts`.
- `evals/cases/weekly/`: 6 casos sintéticos (semana buena, semana mala, sin anuncios, divisor cero, una sola campaña, caída fuerte) con la salida esperada de `weeklyFacts`.
- `scripts/weekly.ts`: corre el flujo con datos reales del `.env` e imprime el informe; sin `--send` no envía nada.

Fuera de alcance: programación del envío, panel, varias marcas, otras alertas.

## Criterios de aceptación

Cada uno tiene su chequeo en `evals/run.sh`.

1. Los tests de `src/llm/` y `src/report/` pasan con `node --experimental-strip-types --test`.
2. `weeklyFacts` da los valores exactos de los 6 casos sintéticos.
3. `verify` rechaza un texto con un número inventado y acepta uno que usa solo números de los hechos.
4. Con un `LlmClient` fake que inventa un número dos veces, `weekly` devuelve el informe de plantilla; con uno correcto devuelve el texto de la IA.
5. El prompt enviado contiene los hechos y ningún dato crudo de API (test sobre el prompt capturado por el fake).
6. `claude.ts` arma la petición correcta (URL, cabeceras, modelo desde configuración) contra un fetch fake y lanza error genérico sin filtrar la clave.
7. El informe de plantilla cumple el límite de 180 palabras y termina con una acción.
8. Ningún archivo versionado contiene claves ni datos reales.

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
```

### weekly-report · ADDED
Purpose: Escribir cada semana un informe corto de ventas y anuncios para la dueña de la marca, con todos los números calculados por código y la IA limitada a redactar sobre esos números.

#### Requirement: Los hechos de la semana se calculan con código
`weeklyFacts` SHALL calcular ventas cobradas, gasto, eficiencia, costo por compra, variación contra la semana previa de igual largo, mejor y peor campaña y caída fuerte, y SHALL devolver `null` donde el divisor es cero.
Evals: S006-C1, S006-C2

##### Scenario: Semana sin anuncios
- WHEN `weeklyFacts` recibe pedidos cobrados y ningún día de anuncios
- THEN el gasto es 0 AND eficiencia, costo por compra y variación del gasto son `null` AND no hay mejor ni peor campaña

##### Scenario: Caída fuerte
- WHEN las ventas cobradas caen 30% o más contra la semana previa
- THEN `strongDrop` es `true`

#### Requirement: Un texto con un número que no está en los hechos se rechaza
`verify` SHALL rechazar un texto con un número que no aparece, con el mismo formato local, en los hechos formateados, y SHALL aceptar uno que usa solo esos números, tiene hasta 180 palabras y termina con una sola línea `Acción prioritaria:`.
Evals: S006-C3

##### Scenario: Número inventado
- WHEN el texto dice `$ 61.000` y los hechos dicen `$ 60.000`
- THEN `verify` devuelve `ok: false` con `61.000` como inventado

#### Requirement: Si la IA falla dos veces sale el informe de plantilla
`weeklyReport` SHALL reintentar una vez cuando el texto de la IA no pasa `verify` y SHALL devolver el informe de plantilla si vuelve a fallar; con un texto que pasa SHALL devolver el texto de la IA.
Evals: S006-C4

##### Scenario: IA que inventa dos veces
- WHEN el `LlmClient` devuelve dos veces un texto con un número inventado
- THEN el resultado tiene `source: "plantilla"` y su texto es el de `templateReport`

#### Requirement: La IA recibe solo los hechos, nunca datos crudos
El prompt SHALL contener los hechos formateados y SHALL no contener ids de pedidos, fechas crudas, ids de campañas ni campos de las APIs.
Evals: S006-C5

##### Scenario: Prompt capturado por el fake
- WHEN `weeklyReport` corre con un `LlmClient` fake
- THEN el prompt capturado incluye los hechos AND no incluye ningún id de pedido

#### Requirement: El cliente Claude arma la petición desde configuración y no filtra la clave
`claudeClient` SHALL hacer un POST a `https://api.anthropic.com/v1/messages` con `x-api-key`, `anthropic-version` y el modelo de `LLM_MODEL`, y SHALL lanzar errores que empiezan con `LLM:` y no contienen la clave.
Evals: S006-C6

##### Scenario: La API responde 401 con la clave en el cuerpo
- WHEN el fetch responde 401 con la clave en el cuerpo
- THEN el error lanzado no contiene la clave

#### Requirement: El informe de plantilla respeta la voz
`templateReport` SHALL tener hasta 180 palabras, SHALL terminar con una sola línea `Acción prioritaria:` y SHALL pasar `verify` con sus propios hechos.
Evals: S006-C7

##### Scenario: Los seis casos sintéticos
- WHEN `templateReport` se arma para cada caso de `evals/cases/weekly/`
- THEN cada texto tiene hasta 180 palabras AND su última línea empieza con `Acción prioritaria:`

#### Requirement: El repo no versiona claves ni datos reales
Los archivos versionados SHALL no contener patrones de claves de Anthropic o Meta ni valores de `.env`, y cada caso de `evals/cases/weekly/` SHALL declararse `"synthetic": true`.
Evals: S006-C8

##### Scenario: Una clave pegada en un archivo
- WHEN un archivo del repo contiene una clave con forma de clave de Anthropic
- THEN el chequeo S006-C8 da FAIL

## Cierre

`status: implementada`, spec en `specs/done/`, `ARCHITECTURE.md` actualizado, decisiones nuevas en `decisions.md`, trailer `Listo-para-merge: si`. La prueba con el modelo real la hace la persona.

## Evidencia

Salida de `evals/run.sh` (2026-12-08), resumida a una línea por chequeo:

```
PASS S001-C1..C9   (sin regresión; C1 ahora corre 58 tests)
PASS S002-C1..C9   (sin regresión)
PASS S006-C1  tests 29, pass 29, fail 0 (src/llm/*.test.ts, src/report/*.test.ts)
PASS S006-C2  6 casos en evals/cases/weekly; facts.test.ts [caso |casos sintéticos]: pass 7
PASS S006-C3  verify.test.ts [verify acepta|rechaza]: pass 4
PASS S006-C4  weekly.test.ts [inventa dos veces|correcta]: pass 2
PASS S006-C5  weekly.test.ts [prompt:]: pass 1
PASS S006-C6  claude.test.ts: pass 5; sin nombres de modelo en src/ ni scripts/
PASS S006-C7  template.test.ts [plantilla]: pass 6
PASS S006-C8  sin claves ni valores de .env en archivos versionados; casos declarados sintéticos
26 pasan · 0 fallan
```

Chequeos en rojo a propósito (y vueltos atrás): una clave con forma `sk-ant-…` en un archivo da `FAIL S006-C8`; cambiar un valor esperado de un caso da `FAIL S006-C1`, `S006-C2` y `S001-C1`.

Sobre una copia del repo: `scripts/apply-capability-changes.sh` escribe `capabilities/weekly-report.md` y es idempotente; `scripts/check-capability-diagrams.sh` y `scripts/check-capability-evals.sh` dan 0. `scripts/render-mermaid.sh` dio `SKIPPED` (sin `@mermaid-js/mermaid-cli` en la caché de npm; no se usó la red). La prueba con el modelo real (`scripts/weekly.ts` con `.env`) no es un eval y queda pendiente de la persona.

Decisiones tomadas donde la spec no fijaba: formato de números, semana previa, umbral de caída fuerte, mejor y peor campaña, alcance de `verify`, estructura del prompt y errores del cliente. Están en `decisions.md`, fechadas 2026-12-08.
