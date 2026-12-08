# Alert spend without purchases

```mermaid
flowchart TD
  A[adDays] --> B[detect]
  B --> C{hay hallazgos?}
  C -- si --> D[renderAlert: texto]
  C -- no --> E[null]
```

## Purpose
Avisar cuando una campaña gasta sin traer compras en la ventana, con un texto corto en español rioplatense.

## Requirements

### Requirement: Detecta campañas con gasto sin compras
`detect` SHALL devolver las campañas con gasto acumulado en la ventana mayor o igual a `minSpend` y 0 compras en la ventana.
Evals: S001-C5

#### Scenario: Tres campañas
- WHEN hay una campaña con gasto alto y sin compras, otra con compras y otra con gasto bajo
- THEN solo la primera es un hallazgo

### Requirement: El texto de la alerta usa solo datos de los hallazgos
`renderAlert` SHALL incluir campaña, gasto y días de cada hallazgo y SHALL devolver `null` sin hallazgos.
Evals: S001-C6

#### Scenario: Sin hallazgos
- WHEN `renderAlert` recibe una lista vacía
- THEN devuelve `null`
