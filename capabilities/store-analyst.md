# Store analyst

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

## Purpose
Leer los pedidos normalizados de una marca y proponer recomendaciones concretas sobre su tienda, cada una con la evidencia calculada por código que la justifica, sin ejecutar nunca nada.

## Requirements

### Requirement: Los hallazgos de la tienda salen de cuatro reglas calculadas por código sobre los pedidos
`analyze` SHALL detectar (1) una tasa de pedidos pendientes sobre el total de la ventana mayor al umbral, (2) una caída del ticket promedio de pedidos cobrados mayor a 15% contra el período anterior, (3) una caída de pedidos cobrados mayor a 30% contra el período anterior y (4) pedidos pendientes con más de N días al cierre de la ventana, con umbrales cambiables por parámetro, y SHALL descartar y contar los pedidos incompletos.
Evals: S019-C1, S019-C2

#### Scenario: Los ocho casos sintéticos
- WHEN `analyze` corre sobre cada caso de `evals/cases/store-analyst/`
- THEN los hallazgos, su evidencia y los pedidos descartados son exactamente los esperados del caso

#### Scenario: Divisor cero
- WHEN la ventana no tiene pedidos y el período anterior no tiene pedidos cobrados
- THEN ninguna regla da hallazgo

### Requirement: Cada recomendación de la tienda lleva evidencia y su texto solo usa esos números
Cada recomendación SHALL tener `agent = 'store-analyst'`, `status = 'proposed'` y `evidence` no vacía con `label`, `value`, `unit`, `source` y `window`, y todo número de su título y su cuerpo SHALL aparecer en el valor escrito, la etiqueta o la ventana de esa evidencia.
Evals: S019-C3

#### Scenario: Salidas de plantilla de los ocho casos
- WHEN `analyzeStore` corre sin IA sobre los ocho casos
- THEN cada recomendación es `store-analyst` y `proposed` AND tiene evidencia AND ningún número del texto falta en ella

### Requirement: Si la IA inventa un número dos veces sale el texto de plantilla de la tienda
`analyzeStore` SHALL reintentar una vez cuando la respuesta de la IA usa un número que no está en la evidencia, no es JSON válido o no da prioridades 1 a n, y SHALL usar el texto de plantilla si vuelve a fallar; con una respuesta válida SHALL usar el texto de la IA.
Evals: S019-C4

#### Scenario: IA que inventa dos veces
- WHEN el `LlmClient` fake devuelve dos veces un cuerpo con un número inventado
- THEN la recomendación tiene el título y el cuerpo de `templateDraft` AND el segundo prompt nombra el número rechazado

### Requirement: La IA de la tienda recibe solo la evidencia escrita, nunca pedidos
El prompt SHALL contener la etiqueta y el valor escrito de cada dato de evidencia y SHALL no contener ids de pedidos, fechas crudas, nombres de campos de la API, la lista de pedidos a seguir ni el id de la regla.
Evals: S019-C5

#### Scenario: Prompt capturado por el fake
- WHEN `analyzeStore` corre el caso de una sola semana, que trae un pedido a seguir, con un `LlmClient` fake
- THEN el prompt capturado incluye cada valor de la evidencia AND no incluye ningún id de pedido ni fecha cruda

### Requirement: Guardar dos veces las recomendaciones de la tienda no duplica filas
`saveRecommendations` SHALL guardar una sola fila por (marca, regla, inicio de ventana, sujeto) aunque las recomendaciones de `analyzeStore` se guarden dos veces.
Evals: S019-C6

#### Scenario: Dos guardados seguidos
- WHEN las recomendaciones del caso de una sola semana se guardan dos veces en memoria y en Supabase con `fetch` fake
- THEN quedan 2 filas AND el pedido a Supabase lleva `resolution=ignore-duplicates`

### Requirement: El analista de tienda no hace llamadas de red
El código de `src/agents/store-analyst/` SHALL no llamar a `fetch` ni declarar un método HTTP de escritura, y `analyzeStore` SHALL devolver recomendaciones `proposed` sin llamar a la red.
Evals: S019-C7

#### Scenario: fetch espiado
- WHEN `analyzeStore` corre los ocho casos con `globalThis.fetch` reemplazado por un espía
- THEN el espía no recibe ninguna llamada

### Requirement: El analista de tienda no versiona claves ni datos reales
Los archivos versionados SHALL no contener patrones de claves ni valores de `.env`, cada caso de `evals/cases/store-analyst/` SHALL declararse `"synthetic": true` y `scripts/analyze-store.ts` sin variables SHALL salir con error sin imprimir valores.
Evals: S019-C8

#### Scenario: Un caso sin la marca de sintético
- WHEN un caso de `evals/cases/store-analyst/` no trae `"synthetic": true`
- THEN el chequeo S019-C8 da FAIL
