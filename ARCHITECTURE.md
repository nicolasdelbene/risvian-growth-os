# risvian-growth-os — Arquitectura (as-built)

```mermaid
flowchart TD
  TN[Tiendanube API] --> DC[data-core]
  META[Meta Ads API] --> DC
  DC --> AL[alert-spend-without-purchases]
  AL --> OUT[texto de alerta en stdout]
  FX[fixtureProvider, luego API] --> BD[brand-dashboard]
  BD --> WEB[panel web en web/]
  WEB --> INB[bandeja: decisiones solo en memoria]
```

> Describe lo construido, nunca lo planeado — lo que falta vive en `specs/`.

## Qué hay

Un comando que lee Tiendanube y Meta de una marca, normaliza, calcula y emite el texto de una alerta. Sin IA, sin base de datos, sin envío.

| Pieza | Ruta |
|---|---|
| Tipos normalizados (`Order`, `AdDay`) | `src/types.ts` |
| Conectores (parte pura `normalize*`, parte de red `fetch*`) | `src/connectors/tiendanube.ts`, `src/connectors/meta.ts` |
| Métricas (`marketingEfficiency`, `cpa`, `salesByDay`) | `src/metrics.ts` |
| Alerta gasto sin compras (`detect`) | `src/alerts/spend-without-purchases.ts` |
| Texto de la alerta (`renderAlert`) | `src/render.ts` |
| Corrida diaria | `scripts/run-daily.ts` |
| Borrador del esquema Postgres (no aplicado) | `db/schema.sql` |
| Tests (`node:test`, junto al código) | `src/**/*.test.ts` |

### Panel web (`web/`)

Front Vite + React + TypeScript, sin backend: lee un `DashboardData` ya calculado desde un `DataProvider.load(brandId, range)`. Hoy el proveedor es el fixture sintético, que hace de API y arma los datos de cualquier rango; luego será la API. Gráficos en SVG propio, sin librerías de UI ni de gráficos. Identidad: `docs/design-system.md`, volcada en `web/src/styles/tokens.css`.

Pantallas (rutas en el hash, parser en `web/src/lib/routes.ts`): Prioridad de la semana (`#/prioridad`, entrada), Resumen, Informes, un módulo por ruta (`#/modulos/<id>`: Paid Growth y Store Conversion activos, los otros 6 con pantalla de módulo no disponible), Agentes (lista y `#/agentes/<id>`), Bandeja de aprobaciones, Alertas e Historial. Cada una con estados cargando, vacío y error. Encabezado con ruta y filtro de período (Esta semana, Este mes, Elegir período) común a todas.

La bandeja nunca ejecuta nada: aprobar o rechazar guarda una decisión en memoria (`web/src/lib/queue.ts`), que `App` superpone a las acciones y se ve en la cola de la Prioridad. `web/src` no hace llamadas de red.

| Pieza | Ruta |
|---|---|
| Contrato `DashboardData` (módulos, agentes, acciones, evidencia, prioridad, informes) | `web/src/data/contract.ts` |
| Proveedor y fixture sintético | `web/src/data/provider.ts`, `web/src/data/fixture.ts` |
| Serie sintética y agregados por rango (el papel de la API) | `web/src/data/series.ts` |
| Contenido sintético de módulos, agentes, acciones e informes | `web/src/data/content.ts` |
| Períodos del filtro | `web/src/data/periods.ts` |
| Rutas, decisiones de la bandeja, formateo | `web/src/lib/{routes,queue,format,alerts}.ts` |
| Pantallas | `web/src/screens/{Prioridad,Resumen,Informes,Modulo,Agentes,Bandeja,Alertas,Historial}.tsx` |
| Componentes (barra lateral y encabezado, período, KPI con tendencia, evidencia, gráfico, estados) | `web/src/components/` |
| Tokens y estilos | `web/src/styles/tokens.css`, `web/src/styles/app.css` |
| Tests (`vitest`, junto al código, uno por criterio de 008) | `web/src/**/*.test.{ts,tsx}` |
| Capturas 1280 y 375 px, y medición de desborde | `docs/screens/*.png`, `docs/screens/overflow.json` |
| Script de capturas (Chrome del sistema vía CDP) | `web/scripts/capture.mjs` |

Correrlo: `web/README.md`. Los evals instalan `web/node_modules` con `npm ci` si falta.

Runtime del núcleo: Node con `--experimental-strip-types`, sin dependencias. Los agentes futuros leen solo los tipos normalizados.
