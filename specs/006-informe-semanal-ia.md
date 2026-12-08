---
spec: 006
type: feature
status: aprobada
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

El agente escribe la sección en el formato exacto de `capabilities/README.md`: agrega la capacidad `weekly-report`.

## Cierre

`status: implementada`, spec en `specs/done/`, `ARCHITECTURE.md` actualizado, decisiones nuevas en `decisions.md`, trailer `Listo-para-merge: si`. La prueba con el modelo real la hace la persona.
