---
spec: 008
type: feature
status: implementada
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

Decisión del implementador (ver `decisions.md`): ADDED, porque `capabilities/brand-dashboard.md` todavía no existe. Los requisitos de la spec 003 van copiados sin cambios; si 003 se mergea antes, el aplicador los saltea por idénticos.

### brand-dashboard · ADDED
Purpose: Mostrar a la marca su prioridad de la semana, sus módulos, sus agentes con la evidencia de cada recomendación y una bandeja para aprobar, además del resumen, las alertas y el historial, desde un contrato de datos ya calculado y con la identidad visual del design system.

#### Requirement: El panel compila y tipa
`web/` SHALL compilar con `npm run build` y pasar `npm run typecheck`, ambos con código 0.
Evals: S003-C1, S003-C2

##### Scenario: Build y typecheck limpios
- WHEN se corren `npm run build` y `npm run typecheck` en `web/`
- THEN los dos terminan con código 0

#### Requirement: Cada pantalla resuelve sus estados cargando, vacío y error
Las pantallas Resumen, Alertas e Historial SHALL renderizar un estado cargando, un estado vacío ("Sin alertas hoy" en las dos primeras) y un estado de error con reintento.
Evals: S003-C6

##### Scenario: Marca sin alertas activas
- WHEN Resumen o Alertas reciben datos sin alertas activas
- THEN muestran "Sin alertas hoy" AND no muestran filas de alerta

##### Scenario: El proveedor falla
- WHEN una pantalla recibe el estado de error
- THEN muestra el aviso de error con el botón "Reintentar"

#### Requirement: Formatea moneda y porcentajes en es-AR sin calcular números
Los formateadores SHALL mostrar la moneda en es-AR sin decimales y los porcentajes con signo y coma decimal, y SHALL limitarse a formatear los valores recibidos.
Evals: S003-C3

##### Scenario: Valores de un KPI
- WHEN se formatean 8142500 ARS y una variación de 12,4
- THEN el resultado es "$ 8.142.500" y "+12,4 %"

#### Requirement: Filtra las alertas por estado
`filterAlerts` SHALL devolver solo las alertas del estado pedido, o todas con el filtro "todas".
Evals: S003-C3

##### Scenario: Filtro resueltas
- WHEN se filtra por "resuelta"
- THEN la lista tiene solo alertas resueltas

#### Requirement: Usa únicamente los tokens del design system
`web/src/styles/tokens.css` SHALL definir todos los tokens de `docs/design-system.md` con su valor, y ningún archivo de `web/src` SHALL usar un color hexadecimal que no sea uno de esos tokens.
Evals: S003-C4, S003-C5

##### Scenario: Token faltante o color suelto
- WHEN un token del documento falta en `tokens.css` o un archivo usa un hexadecimal ajeno
- THEN el eval falla

#### Requirement: Lee los datos de un proveedor intercambiable con fixture sintético
El panel SHALL leer un `DashboardData` mediante `DataProvider.load(brandId, range)`, y el `fixtureProvider` SHALL devolver datos sintéticos que cumplen el tipo y no contienen valores de `.env`.
Evals: S003-C7

##### Scenario: Fixture
- WHEN se carga el `fixtureProvider`
- THEN devuelve un `DashboardData` con 4 KPIs, 30 días de serie, alertas y avisos

#### Requirement: Hay capturas de cada pantalla en 1280 y 375 px
`docs/screens/` SHALL contener una captura PNG de cada pantalla en 1280 px y en 375 px de ancho.
Evals: S003-C8

##### Scenario: Capturas completas
- WHEN se listan los archivos de `docs/screens/`
- THEN existen las 6 capturas con el ancho correcto

#### Requirement: El panel v2 compila, tipa y pasa sus tests
`web/` SHALL terminar `npm run build`, `npm run typecheck` y `npm test` con código 0.
Evals: S008-C1

##### Scenario: Suite del panel limpia
- WHEN se corren build, typecheck y tests en `web/`
- THEN los tres terminan con código 0

#### Requirement: El menú lista los 8 módulos y los no activos muestran la pantalla no disponible
La barra lateral SHALL enlazar los 8 módulos a `#/modulos/<id>`, SHALL marcar "Próximamente" los 6 con estado `proximamente`, y la ruta de cada uno SHALL mostrar la pantalla de módulo no disponible sin números.
Evals: S008-C2

##### Scenario: Módulo no activo
- WHEN se abre `#/modulos/social-growth`
- THEN se ve "todavía no está disponible" con qué va a hacer, qué necesita y quién trabaja ahí AND no aparece ningún importe, tarjeta de métrica ni tabla

##### Scenario: Módulo activo
- WHEN se abre `#/modulos/paid-growth`
- THEN se ven sus métricas con tendencia y la tabla de campañas

#### Requirement: Cada uno de los 7 agentes tiene su vista
`#/agentes` SHALL listar los 7 agentes y `#/agentes/<id>` SHALL mostrar qué hizo, con qué datos y qué recomienda; el Creativo SHALL figurar como "Después del curso" y no mostrar números.
Evals: S008-C3

##### Scenario: Creativo
- WHEN se abre `#/agentes/creativo`
- THEN se ve "Después del curso" AND ninguna evidencia

#### Requirement: Toda recomendación lleva su evidencia
Cada recomendación, acción de la bandeja, prioridad e informe del fixture SHALL traer al menos un dato con etiqueta, valor, fuente y ventana, y la pantalla SHALL mostrar un bloque de evidencia por recomendación.
Evals: S008-C4

##### Scenario: Recomendación del Analista de Ads
- WHEN se abre `#/agentes/analista-ads`
- THEN cada recomendación muestra sus datos con fuente y ventana

#### Requirement: La bandeja solo cambia estados locales y se refleja en la Prioridad
Aprobar o rechazar una acción propuesta SHALL cambiar su estado solo en memoria, SHALL verse en la cola de la Prioridad de la semana, y `web/src` SHALL no hacer llamadas de red.
Evals: S008-C5

##### Scenario: Aprobar una propuesta
- WHEN se aprueba "Mover presupuesto de las campañas que no venden a las que sí"
- THEN la cola de la Prioridad la muestra "Aprobado" AND no hubo ninguna llamada de red

##### Scenario: Acción que ya se está midiendo
- WHEN se intenta rechazar una acción en estado "midiendo"
- THEN su estado no cambia

#### Requirement: El filtro de período cambia los datos mostrados
"Esta semana", "Este mes" y "Elegir período" SHALL pedir al proveedor el rango correspondiente, y las pantallas con números SHALL mostrar los del rango pedido.
Evals: S008-C6

##### Scenario: De semana a mes
- WHEN se pasa de "Esta semana" a "Este mes"
- THEN cambian las ventas cobradas, las campañas y el embudo

#### Requirement: El panel v2 sigue usando solo los tokens del design system
Ningún archivo de `web/src` SHALL usar un color hexadecimal que no sea un token de `docs/design-system.md`.
Evals: S008-C7

##### Scenario: Color suelto
- WHEN un archivo de `web/src` usa un hexadecimal ajeno a los tokens
- THEN el eval falla

#### Requirement: Hay capturas de cada pantalla nueva sin desborde a 375 px
`docs/screens/` SHALL contener cada pantalla nueva a 1280 y 375 px, y `docs/screens/overflow.json` SHALL registrar que ninguna es más ancha que su ventana.
Evals: S008-C8

##### Scenario: Capturas del panel v2
- WHEN se listan las capturas y se lee `overflow.json`
- THEN están las 18 capturas con su ancho AND ningún `scrollWidth` supera el ancho de la ventana

### brand-dashboard · DIAGRAM

```mermaid
flowchart TD
  F[fixtureProvider] --> P[DataProvider]
  PER[filtro de período] --> P
  P --> D[DashboardData]
  D --> PR[Prioridad de la semana]
  D --> R[Resumen, Alertas, Historial]
  D --> M[Módulos activos y no disponibles]
  D --> AG[Agentes y su evidencia]
  D --> B[Bandeja de aprobaciones]
  B --> Q[decisiones en memoria]
  Q --> PR
  T[tokens.css] --> PR
```

## Evidencia

Salida de `evals/run.sh` (2026-12-08), líneas de 008 y resumen; los 17 chequeos de 001 y 003 también en verde:

```
PASS S008-C1
     | build, typecheck y test: exit 0;  Tests 41 passed (41)
PASS S008-C2
     | 8 módulos en el menú, 6 Próximamente con pantalla no disponible y sin números — src/screens/modulos.test.tsx: Tests 4 passed (4)
PASS S008-C3
     | 7 agentes con vista propia, Creativo 'Después del curso' — src/screens/agentes.test.tsx: Tests 4 passed (4)
PASS S008-C4
     | toda recomendación con evidencia, en el fixture y en el render — src/data/evidence.test.tsx: Tests 6 passed (6)
PASS S008-C5
     | aprobar/rechazar se reflejan en la cola de Prioridad, fetch/XHR espiados sin llamadas; web/src sin APIs de red — src/screens/bandeja.test.tsx: Tests 3 passed (3)
PASS S008-C6
     | semana, mes y período elegido dan datos y pantallas distintas — src/data/period.test.tsx: Tests 3 passed (3)
PASS S008-C7
     | 42 archivos revisados, 14 colores permitidos; ningún hexadecimal fuera de los tokens; los S003-* corren en esta misma suite
PASS S008-C8
     | 18 capturas nuevas (9 pantallas x 1280/375) con el ancho correcto
     | 24 mediciones, ninguna más ancha que su ventana
25 pasan · 0 fallan
```

Verificación visual: Chrome headless del sistema por CDP (`web/scripts/capture.mjs`) contra `vite`, con movimiento reducido; 24 capturas en `docs/screens/` (las 9 pantallas nuevas y las 3 de 003, a 1280 y 375 px) y `docs/screens/overflow.json` con el ancho real: ninguna desborda. Además se probó a mano en el navegador: aprobar en la bandeja cambia la cola de la Prioridad y el contador de pendientes, sin pedidos de red salvo las fuentes; "Este mes" y un período elegido (1–14 oct) cambian las cifras y mantienen las decisiones; el menú desplegable abre y cierra a 375 px. Las tipografías se cargaron de Google Fonts.

Capacidades: `scripts/apply-capability-changes.sh` sobre esta spec en una copia, en las dos órdenes (sin 003 aplicada y con 003 aplicada antes), exit 0 y mismo resultado salvo el propósito; aplicar dos veces no cambia nada. `scripts/check-capability-diagrams.sh` y `scripts/check-capability-evals.sh` en verde sobre el resultado. `scripts/render-mermaid.sh` en SKIPPED (sin `@mermaid-js/mermaid-cli` en el caché de npm).

Decisiones abiertas por la spec y tomadas acá: `decisions.md`, entradas del 2026-12-08 marcadas [panel], [capacidades] y [datos].

## Cierre

`status: implementada`, spec en `specs/done/`, `ARCHITECTURE.md` actualizado, decisiones nuevas en `decisions.md`, trailer `Listo-para-merge: si`. La revisión visual la hace la persona.
