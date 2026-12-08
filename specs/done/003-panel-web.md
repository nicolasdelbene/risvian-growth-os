---
spec: 003
type: feature
status: implementada
agent: complete-spec
depends_on: 001
---

# 003 · Panel web de la marca

## Objetivo

Un panel visual tipo dashboard/CRM para una marca: resumen del negocio, alertas e historial. Sin backend en esta spec: lee un contrato de datos (`DashboardData`) desde un proveedor intercambiable; hoy el proveedor es un fixture sintético, luego será la API.

## Reglas

- Identidad visual: `docs/design-system.md` (tokens, tipografía, formas, reglas de color). Lo que ese documento prohíbe no se hace.
- Carpeta propia `web/`: Vite + React + TypeScript. Gráficos en SVG propio, sin librería de gráficos. Sin otras dependencias de UI.
- Los números no se calculan en el front: llegan en `DashboardData` ya calculados.
- Todo dato de ejemplo es sintético. El repo es público.
- Voz de los textos: acciones, con evidencia, directa, en voseo.
- Accesible: contraste AA, foco visible, `prefers-reduced-motion` respetado, navegable con teclado.
- Responsive: usable en 375 px de ancho.

## Alcance

- `web/src/data/contract.ts`: tipo `DashboardData` = marca, rango de fechas, tarjetas KPI (ventas cobradas, gasto en anuncios, eficiencia de marketing, costo por compra; cada una con valor, variación contra el período anterior y moneda), serie diaria de ventas y gasto, lista de alertas (campaña, gasto, días, severidad, fecha, estado), historial de avisos enviados.
- `web/src/data/fixture.ts` y `web/src/data/provider.ts`: `DataProvider` con `load(brandId, range)`; implementación `fixtureProvider`.
- Pantallas: Resumen (KPIs, gráfico de ventas vs. gasto, alertas activas), Alertas (lista con filtros por estado), Historial (avisos enviados). Barra lateral en tinta cálida con la marca activa.
- Estados: cargando, vacío ("Sin alertas hoy") y error en cada pantalla.
- `web/README.md`: cómo correrlo (`npm install`, `npm run dev`, `npm run build`).

Fuera de alcance: autenticación, base de datos, conexión a la API real, varias marcas, edición de umbrales, despliegue.

## Criterios de aceptación

Cada uno tiene su chequeo en `evals/run.sh`.

1. `npm run build` en `web/` termina con código 0.
2. `npm run typecheck` en `web/` termina con código 0.
3. Los tests de `web/` (formateo de moneda y porcentajes, selección de estado vacío, filtros de alertas) pasan.
4. `web/src/styles/tokens.css` define todos los tokens de color, tipografía y forma de `docs/design-system.md`, y el eval verifica que cada token del documento aparece.
5. Ningún archivo de `web/src` usa un color hexadecimal que no sea un token del documento.
6. Hay 3 pantallas (Resumen, Alertas, Historial) y cada una renderiza sus estados cargando, vacío y error (test de render).
7. El fixture cumple `DashboardData` y no contiene datos reales: el eval verifica el tipo y que no existen los valores de `.env` si el archivo existe.
8. Capturas en 1280 px y 375 px de cada pantalla, guardadas en `docs/screens/` (sin Playwright instalado en el repo: usá la herramienta de navegador de tu sesión si la tenés; si no, dejalo declarado como no verificado visualmente en el reporte).

## Capability changes

### brand-dashboard · ADDED
Purpose: Mostrar a la marca su resumen, sus alertas y el historial de avisos desde un contrato de datos ya calculado, con la identidad visual del design system.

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

### brand-dashboard · DIAGRAM

```mermaid
flowchart TD
  P[DataProvider] --> D[DashboardData]
  F[fixtureProvider] --> P
  D --> R[Resumen]
  D --> A[Alertas]
  D --> H[Historial]
  T[tokens.css] --> R
  T --> A
  T --> H
```

## Evidencia

Salida de `evals/run.sh` (2026-12-08):

```
PASS S001-C1
     | ℹ tests 13 ℹ pass 13 ℹ fail 0 
PASS S001-C2
     | src/connectors/tiendanube.test.ts: ℹ pass 2 
PASS S001-C3
     | src/connectors/meta.test.ts: ℹ pass 2 
PASS S001-C4
     | src/metrics.test.ts: ℹ pass 4 
PASS S001-C5
     | src/alerts/spend-without-purchases.test.ts: ℹ pass 3 
PASS S001-C6
     | src/render.test.ts: ℹ pass 2 
PASS S001-C7
     | sin patrón EAA ni valores de .env en src/, scripts/, db/
PASS S001-C8
     | exit 1: Faltan variables de entorno: TN_ACCESS_TOKEN, TN_STORE_ID, META_AD_ACCOUNT_ID
PASS S001-C9
     | 4 tablas, brand_id y RLS
PASS S003-C1
     | npm run build: exit 0
PASS S003-C2
     | npm run typecheck: exit 0
PASS S003-C3
     |  Test Files 4 passed (4)  Tests 21 passed (21) 
PASS S003-C4
     | 22 tokens del documento; todos presentes en web/src/styles/tokens.css con su valor
PASS S003-C5
     | 23 archivos revisados, 14 colores permitidos; ningún hexadecimal fuera de los tokens
PASS S003-C6
     | 3 pantallas x (cargando, vacío, error, datos):  Tests 12 passed (12)
PASS S003-C7
     | fixture tipado DashboardData (typecheck, C2) + test del fixture; sin valores de .env ni tokens
PASS S003-C8
     | 6 capturas PNG con el ancho correcto: resumen-1280 resumen-375 alertas-1280 alertas-375 historial-1280 historial-375
17 pasan · 0 fallan
```

Verificación visual: Chrome headless vía CDP contra `vite preview` (sin Playwright en el repo); capturas en `docs/screens/` (resumen, alertas, historial a 1280 y 375 px). Se midió además que no hay desborde horizontal a 375 px en las tres pantallas. Pendiente, como dice el cierre: la revisión visual la hace la persona. Las tipografías se cargaron desde Google Fonts en el navegador; sin red cae a fuentes del sistema.

También verde: `scripts/apply-capability-changes.sh` sobre esta spec y `scripts/check-capability-diagrams.sh`. `scripts/render-mermaid.sh` quedó en SKIPPED (sin `@mermaid-js/mermaid-cli` en el caché de npm): los 4 diagramas no se dibujaron localmente.

## Cierre

`status: implementada`, spec en `specs/done/`, `ARCHITECTURE.md` actualizado, trailer `Listo-para-merge: si`. La revisión visual la hace la persona.
