---
spec: 018
type: feature
status: implementada
agent: complete-spec
depends_on: 008, 010
---

# 018 · Correcciones del panel con datos reales

## Objetivo

Cerrar tres abiertos del panel que hoy lo dejan inconsistente con datos reales, sin cambiar el diseño.

## Reglas

- Sin cambios visuales fuera de lo pedido; mismas reglas de identidad (`docs/design-system.md`), accesibilidad y responsive de las specs 003 y 008.
- Los números siguen llegando calculados; el front no calcula negocio.
- Repo público: datos sintéticos.

## Alcance

1. **Fecha de hoy:** `web/src/data/periods.ts` fija `TODAY = 2026-12-08`. En modo API, "Esta semana" y "Este mes" se calculan con la fecha real del navegador (día local de Argentina, UTC−3); el fixture local conserva su fecha fija para que los tests y capturas sean estables. La fecha se inyecta (`clock`), no se lee suelta.
2. **Contador "Aprobar N" y la insignia de la bandeja:** cuentan solo acciones reales; en modo API, donde las acciones son de ejemplo, no se muestra contador (el botón "Aprobar" lleva a la bandeja, que conserva el rótulo "Ejemplo").
3. **`.gitignore`:** la línea `data/` de la raíz ignora también `web/src/data/`. Se corrige a `/data/` (la carpeta local de estado enviado) y se ajusta el chequeo S002-C9 para que siga verificando lo mismo; `web/src/data/` queda versionado con todos sus archivos (si algún archivo estaba excluido por esto, se agrega).
4. Pulido de textos: ningún texto del panel dice "Datos de ejemplo" en modo API salvo en las secciones rotuladas.

Fuera de alcance: nuevas pantallas, el login, nuevos datos.

## Criterios de aceptación

Cada uno tiene su chequeo en `evals/run.sh`.

1. Los tests de `web/` pasan; `npm run build` y `typecheck` terminan con código 0.
2. Con un reloj inyectado, "Esta semana" y "Este mes" cubren los 7 y 30 días hasta ese día (test con dos fechas distintas), en modo API; el fixture sigue estable.
3. En modo API no aparece el contador "Aprobar N" ni la insignia numérica de la bandeja; en modo fixture sí (test de render).
4. `git check-ignore web/src/data/contract.ts` no lo ignora y `git check-ignore data/sent.json` sí; S002-C9 sigue verificando el estado ignorado.
5. Ningún color hexadecimal en `web/src` fuera de los tokens; sin regresión de los criterios de 003, 008 y 010.

## Capability changes

### brand-dashboard · DIAGRAM

Diagram: unchanged

### brand-dashboard · ADDED

#### Requirement: "Esta semana" y "Este mes" siguen al día real en modo API
Con `VITE_API_URL` el panel SHALL calcular "Esta semana" (7 días) y "Este mes" (30 días) hasta el día local de Argentina (UTC−3) que da un reloj inyectado; el fixture SHALL conservar su fecha fija.
Evals: S018-C2

##### Scenario: Dos fechas distintas
- WHEN el reloj marca 2027-02-15 15:00 UTC y luego 2027-03-01 01:30 UTC
- THEN los períodos terminan el 2027-02-15 y el 2027-02-28 AND cubren 7 y 30 días

#### Requirement: Cuenta pendientes solo con acciones reales
El panel SHALL mostrar el contador "Aprobar N" y la insignia numérica de la bandeja solo con el fixture, y SHALL no mostrarlos en modo API, donde las acciones son de ejemplo.
Evals: S018-C3

##### Scenario: Modo API
- WHEN el panel corre con `VITE_API_URL`
- THEN el botón "Aprobar" y la bandeja no llevan número AND no aparece "Datos de ejemplo" fuera de las secciones rotuladas

## Evidencia

Corrida de `evals/run.sh` en la rama `feat/018-panel-correcciones` (worktree del agente):

- S018-C1: `npm run build`, `typecheck` y `test` de `web/` con código 0; 63 tests.
- S018-C2: `web/src/data/clock.test.tsx`, reloj inyectado con dos fechas; el fixture sigue en 2026-12-08.
- S018-C3: `web/src/components/badge.test.tsx`; `pendingBadge(false, …)` es `null`, el fixture cuenta las propuestas.
- S018-C4: `contract.ts` no ignorado, `data/sent.json` ignorado, S002-C9 pasa con `/data/`.
- S018-C5: S003-C5 (ningún hexadecimal fuera de los tokens) y los S003, S008 y S010 en la misma suite.

## Cierre

`status: implementada`, spec en `specs/done/`, `ARCHITECTURE.md` actualizado, trailer `Listo-para-merge: si`.
