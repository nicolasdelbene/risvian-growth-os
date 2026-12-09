---
spec: 021
type: feature
status: aprobada
agent: ambiguous-spec
depends_on: 010, 020
---

# 021 · Paid Growth y Store Conversion con datos reales

## Objetivo

Hoy las pantallas "Paid Growth" y "Store Conversion" del panel muestran una tabla de campañas, KPIs y un embudo que salen de series de ejemplo (`paidKpis`, `campaignsFor`, `storeKpis`, `funnelFor` en `web/src/data/series.ts`; en `workers/api/src/dashboard.ts` van con `source: "example"`), aunque la base ya tiene los pedidos y los anuncios reales de la marca. Pasan a calcularse por código sobre `orders` y `ad_days` de la marca y del período elegido, y a rotularse como reales. Nada de lo que no se pueda calcular con datos reales se inventa.

## Reglas

- Todo número lo calcula el código del API en `workers/api/src/` (el front no calcula negocio), reutilizando `src/metrics.ts` donde exista la función, sobre las filas de la marca y el rango pedido (`from`, `to`).
- **Paid Growth**: KPIs reales (gasto, compras atribuidas, valor de compras, retorno sobre el gasto, costo por compra) del rango; tabla de campañas agrupada por campaña desde `ad_days` (gasto, compras, retorno, costo por compra), ordenada de más a menos retorno, con el mismo marcado de campañas con retorno bajo que ya usa el diseño; los umbrales del marcado se declaran como constante documentada. Campañas sin compras: retorno 0 y costo por compra "—" (sin dividir por cero).
- **Store Conversion**: KPIs reales calculables desde pedidos (pedidos cobrados, ticket promedio, tasa de pedidos pendientes, ventas cobradas) con variación contra el período anterior de igual largo. El **embudo** (visitas, carrito, checkout) necesita datos que hoy no se leen: se muestra un estado vacío claro, "Todavía no medimos visitas: falta conectar la analítica de la tienda", sin cifras inventadas.
- Los rótulos "Ejemplo" desaparecen de lo que pasó a ser real (`source` de esas secciones deja de ser `"example"`); lo que siga siendo de muestra (agentes no implementados, módulos futuros, informes si todavía no se leen de la base) conserva su rótulo.
- Rango sin datos de anuncios o de pedidos: estados vacíos claros, nunca ceros disfrazados de dato.
- El modo fixture (datos de ejemplo locales del panel) queda como está.
- Repo público: datos sintéticos; sin claves ni datos reales.

## Alcance

`workers/api/src/dashboard.ts` (y un módulo nuevo para el cálculo si conviene), `web/src/data/contract.ts` (tipos), `web/src/screens/PaidGrowth.tsx` y `StoreConversion.tsx` (o como se llamen) para los estados vacíos y los rótulos, tests y `evals/run.sh`.

Fuera de alcance: visitas y embudo reales, informes leídos de la base, desplegar.

## Criterios de aceptación

Cada uno con su chequeo en `evals/run.sh`.

1. Con filas sintéticas de `ad_days` de 3 campañas, la tabla devuelve gasto, compras, retorno y costo por compra exactos por campaña, ordenados por retorno descendente (valores esperados calculados a mano en el test).
2. Los KPIs de Paid Growth coinciden con la suma de esas filas y con `src/metrics.ts`.
3. Campaña con gasto y cero compras: retorno 0 y costo por compra nulo, sin NaN ni Infinity.
4. Store Conversion: KPIs exactos sobre pedidos sintéticos (cobrados, ticket, tasa de pendientes, ventas) y variación contra el período anterior; con período anterior sin pedidos, variación nula (no infinito).
5. Rango sin filas: las dos secciones devuelven estado vacío, no ceros.
6. `source` de Paid Growth y Store Conversion deja de ser `"example"` cuando hay datos; el panel (test de render) no muestra "Ejemplo" en esas dos pantallas con datos reales y sí muestra el estado vacío del embudo.
7. Con dos marcas con datos distintos, cada una ve solo lo suyo.
8. Ningún color hexadecimal fuera de los tokens; sin regresión en 003, 008, 010, 011, 018 y 020.

## Capability changes

Modifica `brand-dashboard` y `brand-api`; formato exacto de `capabilities/README.md`.

## Cierre

`status: implementada`, spec en `specs/done/`, `ARCHITECTURE.md` y `decisions.md` actualizados (decidí lo abierto y avisalo), trailer `Listo-para-merge: si`. Sin push ni merge a main.
