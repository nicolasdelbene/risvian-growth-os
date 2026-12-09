# Brand api

```mermaid
flowchart TD
  P[panel] --> W[Worker GET /api/dashboard, /api/me y /api/recommendations, POST /api/recommendations/:id]
  W --> C{origen permitido?}
  C -- no --> NC[sin Access-Control-Allow-Origin]
  W --> F{forma de JWT?}
  F -- sí --> J[verifyJwt: firma JWKS ES256 o RS256, aud, exp]
  J -- inválido --> E401[401 sin leer datos]
  J -- válido --> RB[resolveBrand en brand_members]
  RB -- marca ajena --> E403[403 sin leer datos]
  RB --> MB[marca del acceso]
  F -- no --> A{token de marca válido?}
  A -- no --> E401
  A -- sí --> H[hash SHA-256 en brand_access]
  H --> MB
  MB --> D[buildDashboard de esa marca]
  D --> M[métricas y regla de alertas del núcleo]
  D --> X[contenido de ejemplo marcado source example]
  D --> R[DashboardData]
  MB --> RL[recomendaciones vigentes de esa marca]
  MB --> DEC{id de esa marca y proposed?}
  DEC -- no es de la marca --> E404[404]
  DEC -- ya decidida --> E409[409 con el estado actual]
  DEC -- sí --> UP[approved o rejected, sin llamar a Meta ni a Tiendanube]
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

### Requirement: Verifica el JWT de Supabase con el JWKS del proyecto
`verifyJwt` SHALL aceptar un JWT firmado con ES256 o RS256 por una clave del JWKS, con `aud` `authenticated` y `exp` futuro, y SHALL rechazar uno vencido, con `aud` incorrecto, con la firma alterada, sin firma con `alg: none` y con HS256.
Evals: S011-C2

#### Scenario: Firma alterada
- WHEN se cambia el contenido de un JWT válido sin volver a firmarlo
- THEN `verifyJwt` lo rechaza por firma

#### Scenario: alg none
- WHEN llega un JWT con `alg: none` y sin firma
- THEN `verifyJwt` lo rechaza

### Requirement: Cada persona solo obtiene datos de sus marcas
Con un JWT válido, `GET /api/dashboard` SHALL resolver la marca con `brand_members` y SHALL responder 403 sin llamar al repositorio de datos cuando la marca pedida en `brand` no es de la persona.
Evals: S011-C3

#### Scenario: Dos marcas y dos usuarios
- WHEN el usuario de la marca A pide `?brand=<B>`
- THEN la respuesta es 403 AND el repositorio no recibió ninguna llamada

### Requirement: El token por marca sigue autenticando como respaldo
Con el ingreso por email configurado, `GET /api/dashboard` y `GET /api/me` SHALL seguir aceptando el token por marca de la spec 010 y devolviendo solo su marca.
Evals: S011-C8

#### Scenario: Token de la marca A con login configurado
- WHEN llega el token de la marca A con `?brand=<B>`
- THEN la respuesta es 200 con la marca A

### Requirement: Lista las recomendaciones vigentes de la marca del acceso
`GET /api/recommendations` SHALL devolver solo las recomendaciones de la marca del acceso (token de la marca, o sesión con una marca propia), solo las de la ventana más reciente de cada agente, ordenadas por prioridad, agente e id, filtradas por `?status=` si viene; SHALL responder 401 sin acceso, 403 con una marca ajena y 400 con un estado desconocido.
Evals: S020-C3

#### Scenario: Dos marcas
- WHEN la marca A pide sus recomendaciones con `?brand=<B>`
- THEN la respuesta trae solo las de A AND ninguna de B

#### Scenario: Sin acceso
- WHEN el pedido llega sin token o con uno desconocido
- THEN la respuesta es 401

### Requirement: Aprobar o rechazar solo cambia el estado desde proposed
`POST /api/recommendations/:id` con `{status: "approved"|"rejected"}` SHALL pasar la recomendación de `proposed` al estado pedido, SHALL responder 409 con el estado actual a cualquier otra transición, 404 a un id de otra marca y 400 a otro cuerpo, y SHALL no hacer ninguna llamada a Meta ni a Tiendanube.
Evals: S020-C4

#### Scenario: Segunda decisión
- WHEN se rechaza una recomendación ya aprobada
- THEN la respuesta es 409 AND sigue `approved`

#### Scenario: Id de otra marca
- WHEN la marca A decide sobre un id de la marca B
- THEN la respuesta es 404 AND la de B sigue `proposed`

#### Scenario: Solo la base
- WHEN se decide con el repositorio de Supabase y un fetch falso
- THEN todas las llamadas van a `/rest/v1/` de la base AND el `PATCH` filtra por la marca y por `status=eq.proposed`

### Requirement: Solo los agentes con implementación figuran activos
`buildDashboard` SHALL devolver con `status: "activo"` solo a `analista-ads` y `analista-tienda`, SHALL marcar `proximamente` a los demás agentes activos del contenido y SHALL dejar al Creativo "despues-del-curso".
Evals: S020-C3

#### Scenario: Panel de una marca
- WHEN se arma el panel de una marca
- THEN los agentes activos son solo el Analista de Ads y el Analista de tienda AND el Estratega figura `proximamente`
