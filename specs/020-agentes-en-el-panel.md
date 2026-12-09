---
spec: 020
type: feature
status: aprobada
agent: ambiguous-spec
depends_on: 008, 010, 014, 019, 009
---

# 020 · Agentes conectados al panel

## Objetivo

Que "Prioridad de la semana" y la "Cola de los agentes" del panel muestren recomendaciones reales de la marca (Analista de Ads y Analista de tienda) en lugar del contenido de ejemplo, y que una persona pueda aprobarlas o rechazarlas. Los agentes solo proponen; aprobar o rechazar solo cambia el estado de la recomendación, nunca ejecuta nada en Meta ni en Tiendanube.

## Reglas

- Los agentes corren dentro del proceso diario (`workers/daily`), después de sincronizar, para cada marca activa: Analista de Ads (spec 014) y Analista de tienda (spec 019), sobre la ventana de los últimos 30 días hasta el día anterior. Guardan con `saveRecommendations` (idempotente por regla, ventana y sujeto). Si un agente falla, el aviso diario y el otro agente siguen; el error se registra sin datos sensibles.
- La redacción usa el `LlmClient` ya existente si hay `ANTHROPIC_API_KEY`; sin clave, plantilla (sin cambios de comportamiento).
- El API (`workers/api`) suma: `GET /api/recommendations?status=` (de la marca de la sesión o del token; con `brand_id` siempre del acceso, nunca del cliente) y `POST /api/recommendations/:id` con `{status: "approved"|"rejected"}`; solo transiciones desde `proposed`; una marca no puede tocar recomendaciones de otra (test con dos marcas).
- El panel (`web/`) en modo API: "Prioridad de la semana" muestra la recomendación de mayor prioridad con su evidencia; la cola muestra el resto con el agente que la propuso y su estado; botones Aprobar/Rechazar que llaman al API y actualizan la pantalla; el contador "Aprobar N" vuelve a mostrarse en modo API y cuenta solo recomendaciones reales en estado `proposed`. El cartel "Ejemplo" desaparece de esas secciones cuando hay datos reales; sin recomendaciones, un estado vacío claro ("Todavía no hay recomendaciones esta semana"), sin contenido inventado. El modo fixture queda como está.
- Los agentes de la lista que no tienen implementación siguen rotulados como "Próximamente" o de ejemplo; solo los dos reales aparecen como activos.
- Repo público: datos sintéticos; ningún secreto ni dato real.

## Alcance

`workers/daily` (paso de agentes), `workers/api` (2 rutas, repos), `web/` (pantallas Prioridad y Cola, contador, estado vacío, llamadas), `evals/run.sh`, docs de despliegue si cambia algún secreto o ruta (la ruta del API `/api/*` ya está cubierta).

Fuera de alcance: ejecutar las acciones, programación por marca, nuevas reglas, desplegar.

## Criterios de aceptación

Cada uno con su chequeo en `evals/run.sh`.

1. El proceso diario, con repos y `fetch` falsos, guarda las recomendaciones de ambos agentes para una marca; con el Analista de Ads fallando, igual guarda las de tienda y envía el aviso.
2. Correr dos veces el mismo día no duplica recomendaciones.
3. `GET /api/recommendations` devuelve solo las de la marca del acceso; con dos marcas, no cruza datos; sin acceso 401.
4. `POST /api/recommendations/:id` cambia `proposed` → `approved`/`rejected`; otra transición da 409; id de otra marca da 404; no hace ninguna llamada a Meta ni a Tiendanube.
5. El panel en modo API renderiza la recomendación principal y la cola desde datos de prueba, el estado vacío sin datos, y los botones llaman al API y actualizan el estado (tests de render con proveedor falso).
6. En modo API el contador "Aprobar N" cuenta solo `proposed` reales; en fixture sigue igual.
7. Ningún color hexadecimal fuera de los tokens; sin regresión en 003, 008, 010, 011 y 018.

## Capability changes

Modifica `brand-dashboard` y `brand-api`; formato exacto de `capabilities/README.md`.

## Cierre

`status: implementada`, spec en `specs/done/`, `ARCHITECTURE.md` y `decisions.md` actualizados (decidí lo abierto y avisá), trailer `Listo-para-merge: si`. Sin push ni merge a main.
