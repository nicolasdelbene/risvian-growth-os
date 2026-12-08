---
spec: 014
type: feature
status: aprobada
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

Agrega `ads-analyst` (formato exacto de `capabilities/README.md`).

## Cierre

`status: implementada`, spec en `specs/done/`, `ARCHITECTURE.md` actualizado, decisiones (umbrales) en `decisions.md`, trailer `Listo-para-merge: si`. La revisión de si las recomendaciones son acertadas con datos reales de Nikita la hace la persona.
