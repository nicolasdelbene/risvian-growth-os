---
spec: 014
type: feature
status: implementada
agent: ambiguous-spec
depends_on: 001, 005, 006
---

# 014 · Agente Analista de Ads

## Objetivo

El primer agente real: lee los datos normalizados de una marca y produce recomendaciones concretas sobre sus campañas, cada una con la evidencia que la justifica. Alimenta la cola de acciones y la vista del agente en el panel. Nunca ejecuta nada: solo propone.

## Reglas

- Plan de código, sin framework de agentes: `analyze(adDays, orders, params)` calcula por código los hallazgos (reglas determinísticas); el modelo solo redacta cada recomendación y la prioriza explicando, usando únicamente hechos ya calculados.
- Cada recomendación lleva `evidence[]` con `{label, value, unit, source: 'meta'|'tiendanube', window}` armada por código. El chequeo de la spec 006 rechaza cualquier número del texto que no esté en la evidencia; ante falla, reintenta una vez y luego usa el texto de plantilla.
- Reglas v1 (umbrales configurables por parámetro con valores por defecto documentados en `decisions.md`): (1) gasto sin compras sobre el mínimo, (2) costo por compra de una campaña mayor a 1,5 veces el de la cuenta, (3) campaña con mejor costo por compra y gasto bajo (candidata a más presupuesto), (4) caída de compras mayor a 30% contra el período anterior.
- Cada recomendación tiene `status: 'proposed'`; aprobar o rechazar lo hace la persona desde el panel (fuera de esta spec). Nunca llama a escritura en Meta.
- Un solo `LlmClient` (spec 006). Sin credenciales del modelo, usa plantilla. Tests con cliente fake.
- Repo público: casos sintéticos; sin claves.

## Alcance

- `db/migrations/0006_recommendations.sql`: `recommendations (brand_id, id, agent, rule, title, body, priority, status, evidence jsonb, window_start, window_end, created_at)` con RLS por `brand_id`.
- `src/agents/ads-analyst/rules.ts`, `evidence.ts`, `prompt.ts`, `index.ts` (`analyzeAds`).
- `evals/cases/ads-analyst/`: 8 casos sintéticos (uno por regla, caso sin hallazgos, divisor cero, una sola campaña, datos incompletos) con hallazgos esperados.
- Ampliar `Repository` con `saveRecommendations`/`listRecommendations` (siempre con `brandId`), implementaciones en memoria y Supabase; idempotente por `(brand_id, rule, window_start, subject)`.
- `scripts/analyze-ads.ts`: corre el agente con datos del `.env` e imprime las recomendaciones; sin `--save` no escribe nada.

Fuera de alcance: ejecutar cambios, aprobación desde el panel, otros agentes, programación automática.

## Criterios de aceptación

Cada uno tiene su chequeo en `evals/run.sh`.

1. Los tests de `src/agents/` y los nuevos de `src/repo/` pasan.
2. Para cada uno de los 8 casos sintéticos, los hallazgos y la evidencia son exactamente los esperados.
3. Cada recomendación tiene `evidence` no vacía y todo número del texto aparece en la evidencia (test sobre las 8 salidas).
4. Con IA fake que inventa un número dos veces, el texto es de plantilla; con IA correcta, el texto es el de la IA.
5. El prompt enviado contiene la evidencia y ningún dato crudo de API (spy sobre el cliente fake).
6. Guardar dos veces las mismas recomendaciones no duplica filas.
7. El agente no tiene ninguna ruta de código que llame a escritura en Meta (eval: ningún `fetch` con método distinto de GET en `src/agents/`).
8. `0006_recommendations.sql` define la tabla con `brand_id`, RLS habilitado y una política.
9. Ningún archivo versionado contiene claves ni datos reales.

## Capability changes

### ads-analyst · DIAGRAM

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

### ads-analyst · ADDED
Purpose: Leer los datos normalizados de una marca y proponer recomendaciones concretas sobre sus campañas, cada una con la evidencia calculada por código que la justifica, sin ejecutar nunca nada.

#### Requirement: Los hallazgos salen de cuatro reglas calculadas por código
`analyze` SHALL detectar (1) campañas con gasto sin compras sobre el mínimo, (2) campañas con costo por compra mayor a 1,5 veces el de la cuenta, (3) la campaña con mejor costo por compra y gasto bajo, y (4) una caída de compras atribuidas mayor a 30% contra el período anterior, con umbrales cambiables por parámetro, y SHALL descartar y contar las filas incompletas.
Evals: S014-C1, S014-C2

##### Scenario: Los ocho casos sintéticos
- WHEN `analyze` corre sobre cada caso de `evals/cases/ads-analyst/`
- THEN los hallazgos, su evidencia y las filas descartadas son exactamente los esperados del caso

##### Scenario: Divisor cero
- WHEN la cuenta no tiene compras ni en la ventana ni en el período anterior
- THEN no hay costo por compra de la cuenta en la evidencia AND las reglas 2, 3 y 4 no dan hallazgos

#### Requirement: Cada recomendación lleva evidencia y su texto solo usa esos números
Cada recomendación SHALL tener `evidence` no vacía con `label`, `value`, `unit`, `source` y `window`, y todo número de su título y su cuerpo SHALL aparecer en el valor escrito, la etiqueta o la ventana de esa evidencia.
Evals: S014-C3

##### Scenario: Salidas de plantilla de los ocho casos
- WHEN `analyzeAds` corre sin IA sobre los ocho casos
- THEN cada recomendación tiene evidencia AND ningún número del texto falta en ella AND su estado es `proposed`

#### Requirement: Si la IA inventa un número dos veces sale el texto de plantilla
`analyzeAds` SHALL reintentar una vez cuando la respuesta de la IA usa un número que no está en la evidencia, no es JSON válido o no da prioridades 1 a n, y SHALL usar el texto de plantilla si vuelve a fallar; con una respuesta válida SHALL usar el texto de la IA.
Evals: S014-C4

##### Scenario: IA que inventa dos veces
- WHEN el `LlmClient` fake devuelve dos veces un cuerpo con un número inventado
- THEN la recomendación tiene el título y el cuerpo de `templateDraft` AND el segundo prompt nombra el número rechazado

#### Requirement: La IA recibe solo la evidencia escrita, nunca datos crudos
El prompt SHALL contener la etiqueta y el valor escrito de cada dato de evidencia y SHALL no contener ids de pedidos, ids de campañas, fechas crudas, nombres de campos de las APIs ni el id de la regla.
Evals: S014-C5

##### Scenario: Prompt capturado por el fake
- WHEN `analyzeAds` corre el caso de caída de compras con un `LlmClient` fake
- THEN el prompt capturado incluye cada valor de la evidencia AND no incluye ningún id de pedido ni de campaña

#### Requirement: El agente no escribe en Meta ni hace llamadas de red
El código de `src/agents/` SHALL no llamar a `fetch` ni declarar un método HTTP de escritura, y `analyzeAds` SHALL devolver recomendaciones `proposed` sin llamar a la red.
Evals: S014-C7

##### Scenario: fetch espiado
- WHEN `analyzeAds` corre los ocho casos con `globalThis.fetch` reemplazado por un espía
- THEN el espía no recibe ninguna llamada

#### Requirement: El agente no versiona claves ni datos reales
Los archivos versionados SHALL no contener patrones de claves ni valores de `.env`, y cada caso de `evals/cases/ads-analyst/` SHALL declararse `"synthetic": true`.
Evals: S014-C9

##### Scenario: Un caso sin la marca de sintético
- WHEN un caso de `evals/cases/ads-analyst/` no trae `"synthetic": true`
- THEN el chequeo S014-C9 da FAIL

### brand-data-store · DIAGRAM

Diagram: unchanged

### brand-data-store · ADDED

#### Requirement: Las recomendaciones se guardan una sola vez por marca, regla, ventana y sujeto
`saveRecommendations` SHALL guardar cada recomendación una sola vez por `(brand_id, rule, window_start, subject)` y SHALL no pisar la fila ya guardada; `supabaseRepository` SHALL enviar `on_conflict=brand_id,rule,window_start,subject` con `Prefer: resolution=ignore-duplicates`.
Evals: S014-C6

##### Scenario: Mismas recomendaciones dos veces
- WHEN se guardan dos veces las mismas recomendaciones de una marca
- THEN el número de filas es el mismo AND la fila guardada primero no cambia

#### Requirement: La migración 0006 define recommendations con brand_id y RLS
`db/migrations/0006_recommendations.sql` SHALL crear `recommendations` con `brand_id`, las columnas de la spec 014 más `subject`, la clave única `(brand_id, rule, window_start, subject)`, `enable row level security` y una política por `brand_id`.
Evals: S014-C8

##### Scenario: Revisión del archivo
- WHEN se lee la migración
- THEN la tabla tiene `brand_id`, la clave única, RLS habilitada y una sola política

## Cierre

`status: implementada`, spec en `specs/done/`, `ARCHITECTURE.md` actualizado, decisiones (umbrales) en `decisions.md`, trailer `Listo-para-merge: si`. La revisión de si las recomendaciones son acertadas con datos reales de Nikita la hace la persona.
