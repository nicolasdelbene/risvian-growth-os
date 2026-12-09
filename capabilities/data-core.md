# Data core

```mermaid
flowchart TD
  TN[Tiendanube] --> NO[normalizeOrders]
  META[Meta] --> NA[normalizeAdDays]
  NO --> M[metrics]
  NA --> M
```

## Purpose
Normalizar pedidos de Tiendanube y días de anuncios de Meta a tipos propios y calcular los números con código.

## Requirements

### Requirement: Normaliza pedidos y solo cuenta como paid los cobrados
`normalizeOrders` SHALL convertir la respuesta de Tiendanube a `Order[]` y SHALL marcar `paid` solo los pedidos con pago cobrado y no cancelados.
Evals: S001-C2

#### Scenario: Pedidos con distintos estados
- WHEN `normalizeOrders` recibe pedidos cobrado, pendiente, cancelado y anulado
- THEN los estados resultantes son `paid`, `pending`, `cancelled` y `cancelled`

### Requirement: Normaliza días de anuncios con compras desde actions
`normalizeAdDays` SHALL extraer las compras de la acción `purchase` de `actions` y SHALL usar 0 compras en filas sin `actions`.
Evals: S001-C3

#### Scenario: Fila sin actions
- WHEN `normalizeAdDays` recibe una fila sin `actions`
- THEN `purchases` es 0 y el resto de los campos se conserva

### Requirement: Las métricas son exactas y no devuelven Infinity
`marketingEfficiency` y `cpa` SHALL devolver el cociente exacto y SHALL devolver `null` cuando el divisor es cero.
Evals: S001-C4

#### Scenario: Divisor cero
- WHEN `marketingEfficiency` se llama sin gasto
- THEN devuelve `null`

### Requirement: La corrida diaria falla con mensaje claro si falta configuración
`scripts/run-daily.ts` SHALL salir con código distinto de 0 y nombrar las variables faltantes sin imprimir ningún valor.
Evals: S001-C8

#### Scenario: Faltan variables
- WHEN el script corre sin `TN_STORE_ID`
- THEN sale con código distinto de 0 AND el mensaje nombra `TN_STORE_ID`

### Requirement: Normaliza el valor de las compras atribuidas sin suponer cero
`normalizeAdDays` SHALL tomar `purchaseValue` de `action_values` de tipo `purchase`, SHALL dejarlo en 0 en filas sin compras y SHALL dejarlo ausente en filas con compras sin ese dato; `fetchAdDays` SHALL pedir `action_values`.
Evals: S021-C12

#### Scenario: Tres filas
- WHEN llegan una fila con compras y valor, una sin compras y una con compras sin valor
- THEN los valores son 450,5, 0 y ausente
