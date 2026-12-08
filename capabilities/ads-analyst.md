# Ads analyst

```mermaid
flowchart TD
  IN[dias de anuncios y pedidos normalizados] --> VAL[validAdDay y validOrder: descarta filas incompletas]
  VAL --> R[analyze: reglas 1 a 4 por codigo]
  R --> H{hay hallazgos?}
  H -- no --> NADA[sin recomendaciones, sin IA]
  H -- si --> EV[evidencia por hallazgo]
  EV --> IA{hay LlmClient?}
  IA -- no --> T[templateDraft]
  IA -- si --> P[buildPrompt: solo evidencia escrita]
  P --> L[LlmClient complete]
  L --> V{parseReply: numeros en la evidencia, prioridades 1 a n}
  V -- ok --> REC[recomendaciones status proposed]
  V -- falla 1 --> RE[reintento con el motivo]
  RE --> L
  V -- falla 2 --> T
  T --> REC
  REC --> SAVE[saveRecommendations solo con --save]
```

## Purpose
Leer los datos normalizados de una marca y proponer recomendaciones concretas sobre sus campañas, cada una con la evidencia calculada por código que la justifica, sin ejecutar nunca nada.

## Requirements

### Requirement: Los hallazgos salen de cuatro reglas calculadas por código
`analyze` SHALL detectar (1) campañas con gasto sin compras sobre el mínimo, (2) campañas con costo por compra mayor a 1,5 veces el de la cuenta, (3) la campaña con mejor costo por compra y gasto bajo, y (4) una caída de compras atribuidas mayor a 30% contra el período anterior, con umbrales cambiables por parámetro, y SHALL descartar y contar las filas incompletas.
Evals: S014-C1, S014-C2

#### Scenario: Los ocho casos sintéticos
- WHEN `analyze` corre sobre cada caso de `evals/cases/ads-analyst/`
- THEN los hallazgos, su evidencia y las filas descartadas son exactamente los esperados del caso

#### Scenario: Divisor cero
- WHEN la cuenta no tiene compras ni en la ventana ni en el período anterior
- THEN no hay costo por compra de la cuenta en la evidencia AND las reglas 2, 3 y 4 no dan hallazgos

### Requirement: Cada recomendación lleva evidencia y su texto solo usa esos números
Cada recomendación SHALL tener `evidence` no vacía con `label`, `value`, `unit`, `source` y `window`, y todo número de su título y su cuerpo SHALL aparecer en el valor escrito, la etiqueta o la ventana de esa evidencia.
Evals: S014-C3

#### Scenario: Salidas de plantilla de los ocho casos
- WHEN `analyzeAds` corre sin IA sobre los ocho casos
- THEN cada recomendación tiene evidencia AND ningún número del texto falta en ella AND su estado es `proposed`

### Requirement: Si la IA inventa un número dos veces sale el texto de plantilla
`analyzeAds` SHALL reintentar una vez cuando la respuesta de la IA usa un número que no está en la evidencia, no es JSON válido o no da prioridades 1 a n, y SHALL usar el texto de plantilla si vuelve a fallar; con una respuesta válida SHALL usar el texto de la IA.
Evals: S014-C4

#### Scenario: IA que inventa dos veces
- WHEN el `LlmClient` fake devuelve dos veces un cuerpo con un número inventado
- THEN la recomendación tiene el título y el cuerpo de `templateDraft` AND el segundo prompt nombra el número rechazado

### Requirement: La IA recibe solo la evidencia escrita, nunca datos crudos
El prompt SHALL contener la etiqueta y el valor escrito de cada dato de evidencia y SHALL no contener ids de pedidos, ids de campañas, fechas crudas, nombres de campos de las APIs ni el id de la regla.
Evals: S014-C5

#### Scenario: Prompt capturado por el fake
- WHEN `analyzeAds` corre el caso de caída de compras con un `LlmClient` fake
- THEN el prompt capturado incluye cada valor de la evidencia AND no incluye ningún id de pedido ni de campaña

### Requirement: El agente no escribe en Meta ni hace llamadas de red
El código de `src/agents/` SHALL no llamar a `fetch` ni declarar un método HTTP de escritura, y `analyzeAds` SHALL devolver recomendaciones `proposed` sin llamar a la red.
Evals: S014-C7

#### Scenario: fetch espiado
- WHEN `analyzeAds` corre los ocho casos con `globalThis.fetch` reemplazado por un espía
- THEN el espía no recibe ninguna llamada

### Requirement: El agente no versiona claves ni datos reales
Los archivos versionados SHALL no contener patrones de claves ni valores de `.env`, y cada caso de `evals/cases/ads-analyst/` SHALL declararse `"synthetic": true`.
Evals: S014-C9

#### Scenario: Un caso sin la marca de sintético
- WHEN un caso de `evals/cases/ads-analyst/` no trae `"synthetic": true`
- THEN el chequeo S014-C9 da FAIL
