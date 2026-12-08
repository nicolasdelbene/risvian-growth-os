# Brand api

```mermaid
flowchart TD
  P[panel con token] --> W[Worker GET /api/dashboard]
  W --> C{origen permitido?}
  C -- no --> NC[sin Access-Control-Allow-Origin]
  W --> A{token válido?}
  A -- no --> E401[401 sin leer datos]
  A -- sí --> H[hash SHA-256 en brand_access]
  H --> D[buildDashboard de la marca del token]
  D --> M[métricas y regla de alertas del núcleo]
  D --> X[contenido de ejemplo marcado source example]
  D --> R[DashboardData]
```

## Purpose
Servir a cada marca su `DashboardData` calculado en el Worker con el código del núcleo, con acceso por un token propio guardado solo como hash y sin que el navegador toque la base.

## Requirements

### Requirement: Los tests del API pasan
`workers/api/` SHALL pasar sus tests con `node --experimental-strip-types --test`, y `web/` SHALL terminar build, typecheck y test con código 0.
Evals: S010-C1

#### Scenario: Suite del API y del panel
- WHEN se corren los tests de `workers/api/` y build, typecheck y test de `web/`
- THEN todos terminan con código 0

### Requirement: Autentica con el hash del token de la marca
`authenticate` SHALL aceptar un `Authorization: Bearer` cuyo hash SHA-256 esté en `brand_access` sin `revoked_at`, SHALL rechazar un token inválido, uno revocado y la ausencia de cabecera, y la tabla SHALL guardar solo el hash, con RLS y sin políticas.
Evals: S010-C2

#### Scenario: Token revocado
- WHEN llega el token de una marca cuyo `revoked_at` tiene fecha
- THEN `authenticate` devuelve `null`

#### Scenario: Lo que guarda la base
- WHEN se da de alta un token
- THEN la fila tiene el hash de 64 caracteres hexadecimales AND no contiene el token

### Requirement: Solo devuelve datos de la marca del token
`GET /api/dashboard` SHALL armar los datos de la marca del token e ignorar cualquier marca pedida en la URL.
Evals: S010-C3

#### Scenario: Dos marcas
- WHEN la marca A pide su panel con `?brand=<B>`
- THEN la respuesta trae la marca A AND ninguna venta, campaña ni aviso de B

### Requirement: Calcula los KPIs con el núcleo y su variación contra el período anterior
`buildDashboard` SHALL calcular ventas cobradas, gasto, eficiencia de marketing y costo por compra con `src/metrics.ts`, y su variación contra el período anterior de la misma duración, con `null` ante divisor cero.
Evals: S010-C4

#### Scenario: Caso sintético
- WHEN la marca vendió 150.000 cobrados con 30.000 de gasto y 5 compras, contra 120.000, 40.000 y 4 antes
- THEN los KPIs son 150.000 (+25 %), 30.000 (−25 %), 5x (+66,7 %) y 6.000 (−40 %)

#### Scenario: Sin gasto ni período anterior
- WHEN no hubo gasto ni compras y el período anterior está vacío
- THEN eficiencia y costo por compra valen `null` AND las variaciones son `null`

### Requirement: Marca como ejemplo lo que no sale de datos reales
El Worker SHALL devolver módulos, agentes, acciones, prioridad, informes, Paid Growth y Store Conversion con `source: "example"`, y KPIs, serie, alertas y avisos sin esa marca.
Evals: S010-C5

#### Scenario: Respuesta del API
- WHEN se arma el panel de una marca
- THEN cada agente lleva `source: "example"` AND ningún KPI la lleva

### Requirement: Sin token válido responde 401 sin leer datos
`GET /api/dashboard` SHALL responder 401 sin llamar al repositorio de datos cuando falta la cabecera, no tiene forma de token o el token no es válido.
Evals: S010-C6

#### Scenario: Token desconocido
- WHEN llega un token que no está en `brand_access`
- THEN la respuesta es 401 AND el repositorio no recibió ninguna llamada

### Requirement: CORS solo para el origen configurado
El Worker SHALL poner `Access-Control-Allow-Origin` solo cuando el `Origin` del pedido es igual a `ALLOWED_ORIGIN`, y SHALL responder 403 al preflight de cualquier otro origen.
Evals: S010-C9

#### Scenario: Otro origen
- WHEN un pedido llega con un `Origin` distinto del configurado
- THEN la respuesta no trae `Access-Control-Allow-Origin`
