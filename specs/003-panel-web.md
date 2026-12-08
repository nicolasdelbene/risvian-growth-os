---
spec: 003
type: feature
status: aprobada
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

El agente escribe la sección en el formato exacto de `capabilities/README.md`: agrega la capacidad `brand-dashboard`.

## Cierre

`status: implementada`, spec en `specs/done/`, `ARCHITECTURE.md` actualizado, trailer `Listo-para-merge: si`. La revisión visual la hace la persona.
