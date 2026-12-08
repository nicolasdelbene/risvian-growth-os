# Brand dashboard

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

## Purpose
Mostrar a la marca su resumen, sus alertas y el historial de avisos desde un contrato de datos ya calculado, con la identidad visual del design system.

## Requirements

### Requirement: El panel compila y tipa
`web/` SHALL compilar con `npm run build` y pasar `npm run typecheck`, ambos con código 0.
Evals: S003-C1, S003-C2

#### Scenario: Build y typecheck limpios
- WHEN se corren `npm run build` y `npm run typecheck` en `web/`
- THEN los dos terminan con código 0

### Requirement: Cada pantalla resuelve sus estados cargando, vacío y error
Las pantallas Resumen, Alertas e Historial SHALL renderizar un estado cargando, un estado vacío ("Sin alertas hoy" en las dos primeras) y un estado de error con reintento.
Evals: S003-C6

#### Scenario: Marca sin alertas activas
- WHEN Resumen o Alertas reciben datos sin alertas activas
- THEN muestran "Sin alertas hoy" AND no muestran filas de alerta

#### Scenario: El proveedor falla
- WHEN una pantalla recibe el estado de error
- THEN muestra el aviso de error con el botón "Reintentar"

### Requirement: Formatea moneda y porcentajes en es-AR sin calcular números
Los formateadores SHALL mostrar la moneda en es-AR sin decimales y los porcentajes con signo y coma decimal, y SHALL limitarse a formatear los valores recibidos.
Evals: S003-C3

#### Scenario: Valores de un KPI
- WHEN se formatean 8142500 ARS y una variación de 12,4
- THEN el resultado es "$ 8.142.500" y "+12,4 %"

### Requirement: Filtra las alertas por estado
`filterAlerts` SHALL devolver solo las alertas del estado pedido, o todas con el filtro "todas".
Evals: S003-C3

#### Scenario: Filtro resueltas
- WHEN se filtra por "resuelta"
- THEN la lista tiene solo alertas resueltas

### Requirement: Usa únicamente los tokens del design system
`web/src/styles/tokens.css` SHALL definir todos los tokens de `docs/design-system.md` con su valor, y ningún archivo de `web/src` SHALL usar un color hexadecimal que no sea uno de esos tokens.
Evals: S003-C4, S003-C5

#### Scenario: Token faltante o color suelto
- WHEN un token del documento falta en `tokens.css` o un archivo usa un hexadecimal ajeno
- THEN el eval falla

### Requirement: Lee los datos de un proveedor intercambiable con fixture sintético
El panel SHALL leer un `DashboardData` mediante `DataProvider.load(brandId, range)`, y el `fixtureProvider` SHALL devolver datos sintéticos que cumplen el tipo y no contienen valores de `.env`.
Evals: S003-C7

#### Scenario: Fixture
- WHEN se carga el `fixtureProvider`
- THEN devuelve un `DashboardData` con 4 KPIs, 30 días de serie, alertas y avisos

### Requirement: Hay capturas de cada pantalla en 1280 y 375 px
`docs/screens/` SHALL contener una captura PNG de cada pantalla en 1280 px y en 375 px de ancho.
Evals: S003-C8

#### Scenario: Capturas completas
- WHEN se listan los archivos de `docs/screens/`
- THEN existen las 6 capturas con el ancho correcto
