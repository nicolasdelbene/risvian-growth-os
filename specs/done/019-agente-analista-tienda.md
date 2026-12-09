---
spec: 019
type: feature
status: implementada
agent: ambiguous-spec
depends_on: 014
---

# 019 · Agente Analista de tienda

## Objetivo

El segundo agente real: lee los pedidos normalizados de una marca y propone recomendaciones sobre la tienda (Store Conversion), cada una con su evidencia. Solo propone; nunca ejecuta nada. Reutiliza el contrato de recomendaciones, la tabla `recommendations` y el patrón de la spec 014.

## Reglas

- Mismo patrón que `src/agents/ads-analyst/`: reglas determinísticas por código, evidencia armada por código, la IA solo redacta sobre hechos ya calculados con el chequeo de números de la spec 006 (un reintento y luego plantilla). Un solo `LlmClient`.
- Cada recomendación tiene `agent = 'store-analyst'`, `status = 'proposed'` y `evidence` no vacía.
- Solo usa lo que hay en la base: pedidos (`id`, fecha, estado, total, moneda). Sin visitas, sin productos, sin datos de clientes: las reglas que los necesiten quedan declaradas como pendientes en `decisions.md`, no inventadas.
- Reglas v1 (umbrales por parámetro con defaults documentados): (1) tasa de pedidos pendientes sobre el total de la ventana mayor a un umbral (pagos que no se concretan), (2) caída del ticket promedio de pedidos cobrados mayor a 15% contra el período anterior, (3) caída de pedidos cobrados mayor a 30% contra el período anterior, (4) pedidos pendientes con más de N días de antigüedad (lista para seguimiento, sin datos personales).
- Nunca llama a escritura ni a red: ningún `fetch` en `src/agents/` (igual que 014).
- Repo público: casos sintéticos; sin claves ni datos reales.

## Alcance

- `src/agents/store-analyst/` (`rules.ts`, `evidence.ts`, `prompt.ts`, `template.ts`, `index.ts` con `analyzeStore`).
- `evals/cases/store-analyst/`: 8 casos sintéticos (uno por regla, sin hallazgos, divisor cero, una sola semana de datos, datos incompletos).
- `scripts/analyze-store.ts`: imprime las recomendaciones con datos del `.env`; sin `--save` no escribe.
- Persistencia con `saveRecommendations` existente (idempotente por regla, ventana y sujeto).

Fuera de alcance: programación automática, mostrarlo en el panel, productos y conversión por visitas.

## Criterios de aceptación

Cada uno tiene su chequeo en `evals/run.sh`.

1. Los tests de `src/agents/store-analyst/` pasan.
2. Para cada uno de los 8 casos, hallazgos y evidencia son exactamente los esperados.
3. Toda recomendación tiene `evidence` no vacía y todo número del texto está en la evidencia.
4. Con IA fake que inventa un número dos veces el texto es de plantilla; con IA correcta, el de la IA.
5. El prompt contiene la evidencia y ningún dato crudo de API.
6. Guardar dos veces no duplica filas.
7. Ningún `fetch` en `src/agents/store-analyst/`.
8. Ningún archivo versionado contiene claves ni datos reales.

## Capability changes

### store-analyst · DIAGRAM

```mermaid
flowchart TD
  IN[pedidos normalizados] --> VAL[validOrder: descarta pedidos incompletos]
  VAL --> R[analyze: reglas 1 a 4 por codigo]
  R --> H{hay hallazgos?}
  H -- no --> NADA[sin recomendaciones, sin IA]
  H -- si --> EV[evidencia por hallazgo]
  R --> FU[lista de pedidos a seguir, fuera del prompt]
  EV --> IA{hay LlmClient?}
  IA -- no --> T[templateDraft]
  IA -- si --> P[buildPrompt: solo evidencia escrita]
  P --> L[LlmClient complete]
  L --> V{parseReply: numeros en la evidencia, prioridades 1 a n}
  V -- ok --> REC[recomendaciones store-analyst status proposed]
  V -- falla 1 --> RE[reintento con el motivo]
  RE --> L
  V -- falla 2 --> T
  T --> REC
  REC --> SAVE[saveRecommendations solo con --save]
```

### store-analyst · ADDED
Purpose: Leer los pedidos normalizados de una marca y proponer recomendaciones concretas sobre su tienda, cada una con la evidencia calculada por código que la justifica, sin ejecutar nunca nada.

#### Requirement: Los hallazgos de la tienda salen de cuatro reglas calculadas por código sobre los pedidos
`analyze` SHALL detectar (1) una tasa de pedidos pendientes sobre el total de la ventana mayor al umbral, (2) una caída del ticket promedio de pedidos cobrados mayor a 15% contra el período anterior, (3) una caída de pedidos cobrados mayor a 30% contra el período anterior y (4) pedidos pendientes con más de N días al cierre de la ventana, con umbrales cambiables por parámetro, y SHALL descartar y contar los pedidos incompletos.
Evals: S019-C1, S019-C2

##### Scenario: Los ocho casos sintéticos
- WHEN `analyze` corre sobre cada caso de `evals/cases/store-analyst/`
- THEN los hallazgos, su evidencia y los pedidos descartados son exactamente los esperados del caso

##### Scenario: Divisor cero
- WHEN la ventana no tiene pedidos y el período anterior no tiene pedidos cobrados
- THEN ninguna regla da hallazgo

#### Requirement: Cada recomendación de la tienda lleva evidencia y su texto solo usa esos números
Cada recomendación SHALL tener `agent = 'store-analyst'`, `status = 'proposed'` y `evidence` no vacía con `label`, `value`, `unit`, `source` y `window`, y todo número de su título y su cuerpo SHALL aparecer en el valor escrito, la etiqueta o la ventana de esa evidencia.
Evals: S019-C3

##### Scenario: Salidas de plantilla de los ocho casos
- WHEN `analyzeStore` corre sin IA sobre los ocho casos
- THEN cada recomendación es `store-analyst` y `proposed` AND tiene evidencia AND ningún número del texto falta en ella

#### Requirement: Si la IA inventa un número dos veces sale el texto de plantilla de la tienda
`analyzeStore` SHALL reintentar una vez cuando la respuesta de la IA usa un número que no está en la evidencia, no es JSON válido o no da prioridades 1 a n, y SHALL usar el texto de plantilla si vuelve a fallar; con una respuesta válida SHALL usar el texto de la IA.
Evals: S019-C4

##### Scenario: IA que inventa dos veces
- WHEN el `LlmClient` fake devuelve dos veces un cuerpo con un número inventado
- THEN la recomendación tiene el título y el cuerpo de `templateDraft` AND el segundo prompt nombra el número rechazado

#### Requirement: La IA de la tienda recibe solo la evidencia escrita, nunca pedidos
El prompt SHALL contener la etiqueta y el valor escrito de cada dato de evidencia y SHALL no contener ids de pedidos, fechas crudas, nombres de campos de la API, la lista de pedidos a seguir ni el id de la regla.
Evals: S019-C5

##### Scenario: Prompt capturado por el fake
- WHEN `analyzeStore` corre el caso de una sola semana, que trae un pedido a seguir, con un `LlmClient` fake
- THEN el prompt capturado incluye cada valor de la evidencia AND no incluye ningún id de pedido ni fecha cruda

#### Requirement: Guardar dos veces las recomendaciones de la tienda no duplica filas
`saveRecommendations` SHALL guardar una sola fila por (marca, regla, inicio de ventana, sujeto) aunque las recomendaciones de `analyzeStore` se guarden dos veces.
Evals: S019-C6

##### Scenario: Dos guardados seguidos
- WHEN las recomendaciones del caso de una sola semana se guardan dos veces en memoria y en Supabase con `fetch` fake
- THEN quedan 2 filas AND el pedido a Supabase lleva `resolution=ignore-duplicates`

#### Requirement: El analista de tienda no hace llamadas de red
El código de `src/agents/store-analyst/` SHALL no llamar a `fetch` ni declarar un método HTTP de escritura, y `analyzeStore` SHALL devolver recomendaciones `proposed` sin llamar a la red.
Evals: S019-C7

##### Scenario: fetch espiado
- WHEN `analyzeStore` corre los ocho casos con `globalThis.fetch` reemplazado por un espía
- THEN el espía no recibe ninguna llamada

#### Requirement: El analista de tienda no versiona claves ni datos reales
Los archivos versionados SHALL no contener patrones de claves ni valores de `.env`, cada caso de `evals/cases/store-analyst/` SHALL declararse `"synthetic": true` y `scripts/analyze-store.ts` sin variables SHALL salir con error sin imprimir valores.
Evals: S019-C8

##### Scenario: Un caso sin la marca de sintético
- WHEN un caso de `evals/cases/store-analyst/` no trae `"synthetic": true`
- THEN el chequeo S019-C8 da FAIL

## Cierre

`status: implementada`, spec en `specs/done/`, `ARCHITECTURE.md` actualizado, decisiones (umbrales) en `decisions.md`, trailer `Listo-para-merge: si`. La calibración con datos reales de Nikita la hace la persona.
