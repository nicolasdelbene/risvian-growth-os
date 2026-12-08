---
spec: 001
type: feature
status: implementada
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

### data-core · ADDED
Purpose: Normalizar pedidos de Tiendanube y días de anuncios de Meta a tipos propios y calcular los números con código.

#### Requirement: Normaliza pedidos y solo cuenta como paid los cobrados
`normalizeOrders` SHALL convertir la respuesta de Tiendanube a `Order[]` y SHALL marcar `paid` solo los pedidos con pago cobrado y no cancelados.
Evals: S001-C2

##### Scenario: Pedidos con distintos estados
- WHEN `normalizeOrders` recibe pedidos cobrado, pendiente, cancelado y anulado
- THEN los estados resultantes son `paid`, `pending`, `cancelled` y `cancelled`

#### Requirement: Normaliza días de anuncios con compras desde actions
`normalizeAdDays` SHALL extraer las compras de la acción `purchase` de `actions` y SHALL usar 0 compras en filas sin `actions`.
Evals: S001-C3

##### Scenario: Fila sin actions
- WHEN `normalizeAdDays` recibe una fila sin `actions`
- THEN `purchases` es 0 y el resto de los campos se conserva

#### Requirement: Las métricas son exactas y no devuelven Infinity
`marketingEfficiency` y `cpa` SHALL devolver el cociente exacto y SHALL devolver `null` cuando el divisor es cero.
Evals: S001-C4

##### Scenario: Divisor cero
- WHEN `marketingEfficiency` se llama sin gasto
- THEN devuelve `null`

#### Requirement: La corrida diaria falla con mensaje claro si falta configuración
`scripts/run-daily.ts` SHALL salir con código distinto de 0 y nombrar las variables faltantes sin imprimir ningún valor.
Evals: S001-C8

##### Scenario: Faltan variables
- WHEN el script corre sin `TN_STORE_ID`
- THEN sale con código distinto de 0 AND el mensaje nombra `TN_STORE_ID`

### data-core · DIAGRAM

```mermaid
flowchart TD
  TN[Tiendanube] --> NO[normalizeOrders]
  META[Meta] --> NA[normalizeAdDays]
  NO --> M[metrics]
  NA --> M
```

### alert-spend-without-purchases · ADDED
Purpose: Avisar cuando una campaña gasta sin traer compras en la ventana, con un texto corto en español rioplatense.

#### Requirement: Detecta campañas con gasto sin compras
`detect` SHALL devolver las campañas con gasto acumulado en la ventana mayor o igual a `minSpend` y 0 compras en la ventana.
Evals: S001-C5

##### Scenario: Tres campañas
- WHEN hay una campaña con gasto alto y sin compras, otra con compras y otra con gasto bajo
- THEN solo la primera es un hallazgo

#### Requirement: El texto de la alerta usa solo datos de los hallazgos
`renderAlert` SHALL incluir campaña, gasto y días de cada hallazgo y SHALL devolver `null` sin hallazgos.
Evals: S001-C6

##### Scenario: Sin hallazgos
- WHEN `renderAlert` recibe una lista vacía
- THEN devuelve `null`

### alert-spend-without-purchases · DIAGRAM

```mermaid
flowchart TD
  A[adDays] --> B[detect]
  B --> C{hay hallazgos?}
  C -- si --> D[renderAlert: texto]
  C -- no --> E[null]
```

## Cierre

`status: implementada` en esta spec al terminar, y moverla a `specs/done/`. Prueba manual (la hace la persona, no el eval): `node --env-file=.env --experimental-strip-types scripts/run-daily.ts` contra Nikita.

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
9 pasan · 0 fallan
```

También verde: `scripts/apply-capability-changes.sh` (idempotente) y `scripts/check-capability-diagrams.sh`.
