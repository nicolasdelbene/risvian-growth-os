---
spec: 008
type: feature
status: aprobada
agent: ambiguous-spec
depends_on: 003
---

# 008 · Panel v2: módulos, agentes y bandeja de aprobaciones

## Objetivo

Que el panel de la spec 003 sea el producto completo visto desde la marca: navegación por los 8 módulos, una vista por agente y una bandeja donde la persona aprueba lo que los agentes proponen. Sigue con datos sintéticos detrás de `DataProvider`.

## Referencia visual

`docs/reference/panel-borrador-landing.png`: borrador de la landing, no el diseño final. Se toma su estructura y se mejora con `docs/design-system.md`:

- Barra lateral en tinta cálida: marca Risvian, buscador, sección RESUMEN (Prioridad de la semana, Informes), sección MÓDULOS, y abajo la marca activa con estado.
- Encabezado con ruta (`Tienda / Módulo / Período`), filtro de período (Esta semana, Este mes, Elegir período) y acciones `Ver informe` y `Aprobar`.
- Bloque "Prioridad de la semana": tarjeta oscura "Hacer primero" con una sola acción y su evidencia; al costado la "Cola de los agentes" con estados (Propuesto, Aprobado, Midiendo).
- Fila de tarjetas de métrica con tendencia.

## Reglas

- Los 8 módulos aparecen en el menú: Social Growth, Paid Growth, Store Conversion, SEO & Discovery, Customer Lifecycle, Merchandising, Retention, Profit Intelligence. Solo Paid Growth y Store Conversion están activos en la v1; los demás se ven con estado "Próximamente" y una pantalla de módulo no disponible que explica qué hará, sin datos inventados que parezcan reales.
- Agentes: Orquestador, Analista de Ads, Analista de tienda, Estratega, Investigador, Evaluador (v1/curso) y Creativo (después del curso, visible como próximo). Cada vista de agente muestra: qué hizo, con qué datos, qué recomienda y la evidencia de cada recomendación. Toda recomendación lleva su dato.
- El producto nunca publica ni gasta sin aprobación: la bandeja solo cambia estados locales (Propuesto → Aprobado/Rechazado) en el fixture, sin efectos externos. Todo texto lo deja claro.
- Los números siguen llegando calculados en `DashboardData` (se amplía el contrato); el front no calcula.
- Mismas reglas de identidad, accesibilidad y responsive de la spec 003. Repo público: datos sintéticos.

## Alcance

- Ampliar `web/src/data/contract.ts` y el fixture: módulos con estado, agentes con actividad y recomendaciones con evidencia, cola de acciones, prioridad de la semana, informes.
- Navegación y rutas: Prioridad de la semana, Informes, un módulo por ruta, Agentes (lista y detalle), Bandeja de aprobaciones, y las pantallas ya existentes (Resumen, Alertas, Historial) integradas al nuevo menú.
- Selector de período funcional sobre el fixture.
- Capturas en `docs/screens/` a 1280 y 375 px.

Fuera de alcance: datos reales, autenticación, editar umbrales, ejecutar acciones externas, varias marcas.

## Criterios de aceptación

Cada uno tiene su chequeo en `evals/run.sh`.

1. `npm run build` y `npm run typecheck` en `web/` terminan con código 0, y los tests de `web/` pasan.
2. El menú lista los 8 módulos; los 6 no activos están marcados "Próximamente" y su ruta muestra la pantalla de módulo no disponible (test de render).
3. Existe una vista por cada uno de los 7 agentes; el Creativo figura como "Después del curso".
4. Toda recomendación del fixture tiene evidencia no vacía (test sobre el fixture y sobre el render).
5. Aprobar o rechazar en la bandeja cambia el estado de la acción y se refleja en la cola de la pantalla Prioridad; no hay llamadas de red (test).
6. El filtro de período cambia los datos mostrados.
7. Ningún color hexadecimal en `web/src` fuera de los tokens; los criterios de 003 siguen en verde.
8. Capturas de cada pantalla nueva a 1280 y 375 px, sin desborde horizontal a 375 px.

## Capability changes

Modifica la capacidad `brand-dashboard` (ADDED/MODIFIED según el formato exacto de `capabilities/README.md`; si la spec 003 aún no está mergeada y el archivo no existe, usá ADDED).

## Cierre

`status: implementada`, spec en `specs/done/`, `ARCHITECTURE.md` actualizado, decisiones nuevas en `decisions.md`, trailer `Listo-para-merge: si`. La revisión visual la hace la persona.
