---
spec: 019
type: feature
status: aprobada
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

Agrega `store-analyst` (formato exacto de `capabilities/README.md`).

## Cierre

`status: implementada`, spec en `specs/done/`, `ARCHITECTURE.md` actualizado, decisiones (umbrales) en `decisions.md`, trailer `Listo-para-merge: si`. La calibración con datos reales de Nikita la hace la persona.
