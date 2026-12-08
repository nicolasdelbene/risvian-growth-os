---
spec: 001
type: feature
status: aprobada
agent: complete-spec
---

# 001 · Núcleo de datos y primera alerta

## Objetivo

Un comando que lee Tiendanube y Meta de una marca, normaliza los datos, calcula los números con código y emite el texto de la primera alerta diaria. Sin IA, sin base de datos, sin envío. Es la base sobre la que se montan los agentes.

## Reglas

- TypeScript sin dependencias; Node ejecuta `.ts` directo (`node --experimental-strip-types`). Tests con `node:test`.
- Los números los calcula código. Ningún texto de alerta contiene un número que no venga de una función de métricas.
- Los agentes futuros leen solo los tipos normalizados, nunca la respuesta cruda de una API.
- El repo es público: fixtures y tests usan datos sintéticos. Nunca datos de Nikita ni tokens.
- Dinero en moneda de la cuenta, sin conversión. La moneda viaja con el dato.

## Alcance

Directorio `src/`:

- `src/types.ts`: `Order {id, createdAt, status: "paid"|"pending"|"cancelled", total, currency}` y `AdDay {date, campaignId, campaignName, spend, purchases, currency}`.
- `src/connectors/tiendanube.ts`: `normalizeOrders(raw)` (pura) y `fetchOrders({storeId, token, from, to})` (paginada, solo lectura).
- `src/connectors/meta.ts`: `normalizeAdDays(raw)` (pura) y `fetchAdDays({accountId, token, from, to})`; compras salen de la acción `purchase` de `actions`.
- `src/metrics.ts`: `marketingEfficiency(orders, adDays)` = ventas cobradas / gasto; `cpa(adDays)` = gasto / compras; `salesByDay`. Divisor cero devuelve `null`, nunca `Infinity`.
- `src/alerts/spend-without-purchases.ts`: `detect(adDays, {minSpend, windowDays})` devuelve campañas con gasto acumulado en la ventana ≥ `minSpend` y 0 compras en la ventana.
- `src/render.ts`: `renderAlert(findings)` produce el texto en español rioplatense, corto, con campaña, gasto y días; sin hallazgos devuelve `null`.
- `scripts/run-daily.ts`: lee `.env` (`META_ACCESS_TOKEN`, `TN_ACCESS_TOKEN`, `TN_STORE_ID`, `META_AD_ACCOUNT_ID`), ejecuta el flujo sobre los últimos 7 días y escribe el texto en stdout. No escribe archivos ni imprime tokens.
- `db/schema.sql`: borrador del esquema Postgres (`brands`, `orders`, `ad_days`, `alerts`) con `brand_id` y políticas RLS por marca. No se aplica a ninguna base en esta spec.

Fuera de alcance: IA, Telegram/email, Supabase real, Cloudflare, panel, otras alertas.

## Criterios de aceptación

Cada uno tiene su chequeo en `evals/run.sh`, una función por criterio.

1. `node --experimental-strip-types --test` corre los tests de `src/` y pasan.
2. `normalizeOrders` convierte un fixture sintético de Tiendanube a `Order[]`; estados no cobrados no cuentan como `paid`.
3. `normalizeAdDays` extrae compras de `actions` y tolera filas sin `actions` (0 compras).
4. `marketingEfficiency` y `cpa` devuelven valores exactos en un caso conocido y `null` con divisor cero.
5. `detect` marca una campaña con gasto ≥ `minSpend` y 0 compras, y no marca una con compras ni una con gasto bajo.
6. `renderAlert` incluye campaña, gasto y días tomados de los hallazgos, y devuelve `null` sin hallazgos.
7. Ningún archivo versionado contiene el valor de un token ni datos reales: el eval busca en `src/`, `scripts/`, `db/` los patrones `EAA` seguido de 20+ caracteres y los valores de `.env` si existe.
8. `scripts/run-daily.ts` sale con código distinto de 0 y mensaje claro si falta una variable de entorno, sin imprimir ninguna.
9. `db/schema.sql` existe, define las 4 tablas con `brand_id` y `enable row level security` en cada una.

## Capability changes

- agrega `capabilities/data-core.md`: normalización de pedidos y anuncios, métricas exactas.
- agrega `capabilities/alert-spend-without-purchases.md`: regla, parámetros y texto de la alerta.

## Cierre

`status: implementada` en esta spec al terminar, y moverla a `specs/done/`. Prueba manual (la hace la persona, no el eval): `node --env-file=.env --experimental-strip-types scripts/run-daily.ts` contra Nikita.
