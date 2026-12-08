# risvian-growth-os — Arquitectura (as-built)

```mermaid
flowchart TD
  TN[Tiendanube API] --> DC[data-core]
  META[Meta Ads API] --> DC
  DC --> AL[alert-spend-without-purchases]
  AL --> OUT[texto de alerta en stdout]
  FX[fixtureProvider, luego API] --> BD[brand-dashboard]
  BD --> WEB[panel web en web/]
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

Front Vite + React + TypeScript, sin backend: lee un `DashboardData` ya calculado desde un `DataProvider`. Hoy el proveedor es el fixture sintético; luego será la API. Gráfico en SVG propio, sin librerías de UI ni de gráficos. Tres pantallas (Resumen, Alertas, Historial), cada una con estados cargando, vacío y error. Identidad: `docs/design-system.md`, volcada en `web/src/styles/tokens.css`.

| Pieza | Ruta |
|---|---|
| Contrato `DashboardData` | `web/src/data/contract.ts` |
| Proveedor y fixture sintético | `web/src/data/provider.ts`, `web/src/data/fixture.ts` |
| Formateo y filtros (sin cálculo de negocio) | `web/src/lib/format.ts`, `web/src/lib/alerts.ts` |
| Pantallas | `web/src/screens/{Resumen,Alertas,Historial}.tsx` |
| Componentes (barra lateral, KPI, gráfico, estados) | `web/src/components/` |
| Tokens y estilos | `web/src/styles/tokens.css`, `web/src/styles/app.css` |
| Tests (`vitest`, junto al código) | `web/src/**/*.test.{ts,tsx}` |
| Capturas 1280 y 375 px | `docs/screens/` |

Correrlo: `web/README.md`. Los evals instalan `web/node_modules` con `npm ci` si falta.

Runtime del núcleo: Node con `--experimental-strip-types`, sin dependencias. Los agentes futuros leen solo los tipos normalizados.
