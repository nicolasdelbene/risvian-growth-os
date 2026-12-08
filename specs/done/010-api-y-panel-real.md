---
spec: 010
type: feature
status: implementada
agent: ambiguous-spec
depends_on: 005, 008
---

# 010 · API de la marca y panel con datos reales

## Objetivo

El panel muestra los datos reales de una marca. Un Worker de API lee la base con la clave de servicio, calcula todo con el código del núcleo y devuelve `DashboardData`; el navegador nunca toca la base ni recibe claves.

## Reglas

- Los números los calcula código en el Worker, con `src/metrics.ts` y las reglas de alertas del núcleo; el front no calcula (regla de la spec 003).
- Acceso por marca con un token de acceso propio de cada marca (cabecera `Authorization: Bearer`), guardado como hash SHA-256 en la tabla `brand_access`; nunca en claro. Sin token válido responde 401 y no consulta datos.
- El Worker solo devuelve datos de la marca del token. Test con dos marcas.
- `fetch` y repositorio inyectados; los tests no usan red.
- La clave de servicio nunca llega al navegador ni al bundle del front.
- Repo público: datos sintéticos. El `.env` real no se lee en tests.

## Alcance

- `db/migrations/0003_brand_access.sql`: tabla `brand_access` (brand_id, token_hash, created_at, revoked_at) con RLS y sin política de lectura para el rol de marca.
- `workers/api/src/auth.ts` (`hashToken`, `authenticate`), `src/dashboard.ts` (`buildDashboard(repo, brandId, range)` que arma `DashboardData` desde pedidos, anuncios y alertas con las métricas del núcleo, con el período anterior para las variaciones), `src/index.ts` (router: `GET /api/dashboard?from=&to=`, CORS restringido al origen configurado, `GET /health`), `wrangler.toml` de ejemplo.
- Reutilizar el contrato `DashboardData` de `web/src/data/contract.ts`. Donde la base aún no tiene el dato (módulos no activos, agentes, evidencias de agentes, informes), el Worker devuelve el contenido estático del fixture marcado como `source: "example"` y el panel lo rotula "ejemplo". Los KPIs, series, alertas e historial de avisos salen de datos reales.
- `web/src/data/apiProvider.ts`: `DataProvider` que llama al API con `VITE_API_URL` y el token (guardado en `sessionStorage` tras pegarlo en una pantalla de acceso mínima); si no hay `VITE_API_URL`, sigue usando `fixtureProvider`.
- Pantalla de acceso (token) con estados de error claros.

Fuera de alcance: login por email, múltiples usuarios por marca, edición desde el panel, despliegue, agentes reales detrás de las vistas de agentes.

## Criterios de aceptación

Cada uno tiene su chequeo en `evals/run.sh`.

1. Los tests de `workers/api/` y los nuevos de `web/` pasan; `npm run build` y `typecheck` de `web/` terminan con código 0.
2. `authenticate` acepta un token válido, rechaza uno inválido, uno revocado y la ausencia de cabecera; la base guarda solo el hash.
3. Con dos marcas, el token de la marca A nunca devuelve datos de la marca B.
4. `buildDashboard` sobre un caso sintético da exactamente los KPIs esperados (ventas cobradas, gasto, eficiencia de marketing, costo por compra) y sus variaciones contra el período anterior, con `null` ante divisor cero.
5. Lo que no sale de datos reales viene marcado `source: "example"` y el panel lo rotula; lo real no lleva esa marca (test de render).
6. Sin token válido el Worker responde 401 sin consultar el repositorio (spy).
7. El bundle de `web/` no contiene `SUPABASE_SERVICE_KEY` ni ningún valor con forma de clave (eval sobre `web/dist`).
8. `apiProvider` carga `DashboardData` válido contra un fetch fake y muestra el estado de error ante 401 o falla de red; sin `VITE_API_URL` usa el fixture.
9. CORS: solo el origen configurado recibe `Access-Control-Allow-Origin`.

## Capability changes

### brand-api · DIAGRAM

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

### brand-api · ADDED
Purpose: Servir a cada marca su `DashboardData` calculado en el Worker con el código del núcleo, con acceso por un token propio guardado solo como hash y sin que el navegador toque la base.

#### Requirement: Los tests del API pasan
`workers/api/` SHALL pasar sus tests con `node --experimental-strip-types --test`, y `web/` SHALL terminar build, typecheck y test con código 0.
Evals: S010-C1

##### Scenario: Suite del API y del panel
- WHEN se corren los tests de `workers/api/` y build, typecheck y test de `web/`
- THEN todos terminan con código 0

#### Requirement: Autentica con el hash del token de la marca
`authenticate` SHALL aceptar un `Authorization: Bearer` cuyo hash SHA-256 esté en `brand_access` sin `revoked_at`, SHALL rechazar un token inválido, uno revocado y la ausencia de cabecera, y la tabla SHALL guardar solo el hash, con RLS y sin políticas.
Evals: S010-C2

##### Scenario: Token revocado
- WHEN llega el token de una marca cuyo `revoked_at` tiene fecha
- THEN `authenticate` devuelve `null`

##### Scenario: Lo que guarda la base
- WHEN se da de alta un token
- THEN la fila tiene el hash de 64 caracteres hexadecimales AND no contiene el token

#### Requirement: Solo devuelve datos de la marca del token
`GET /api/dashboard` SHALL armar los datos de la marca del token e ignorar cualquier marca pedida en la URL.
Evals: S010-C3

##### Scenario: Dos marcas
- WHEN la marca A pide su panel con `?brand=<B>`
- THEN la respuesta trae la marca A AND ninguna venta, campaña ni aviso de B

#### Requirement: Calcula los KPIs con el núcleo y su variación contra el período anterior
`buildDashboard` SHALL calcular ventas cobradas, gasto, eficiencia de marketing y costo por compra con `src/metrics.ts`, y su variación contra el período anterior de la misma duración, con `null` ante divisor cero.
Evals: S010-C4

##### Scenario: Caso sintético
- WHEN la marca vendió 150.000 cobrados con 30.000 de gasto y 5 compras, contra 120.000, 40.000 y 4 antes
- THEN los KPIs son 150.000 (+25 %), 30.000 (−25 %), 5x (+66,7 %) y 6.000 (−40 %)

##### Scenario: Sin gasto ni período anterior
- WHEN no hubo gasto ni compras y el período anterior está vacío
- THEN eficiencia y costo por compra valen `null` AND las variaciones son `null`

#### Requirement: Marca como ejemplo lo que no sale de datos reales
El Worker SHALL devolver módulos, agentes, acciones, prioridad, informes, Paid Growth y Store Conversion con `source: "example"`, y KPIs, serie, alertas y avisos sin esa marca.
Evals: S010-C5

##### Scenario: Respuesta del API
- WHEN se arma el panel de una marca
- THEN cada agente lleva `source: "example"` AND ningún KPI la lleva

#### Requirement: Sin token válido responde 401 sin leer datos
`GET /api/dashboard` SHALL responder 401 sin llamar al repositorio de datos cuando falta la cabecera, no tiene forma de token o el token no es válido.
Evals: S010-C6

##### Scenario: Token desconocido
- WHEN llega un token que no está en `brand_access`
- THEN la respuesta es 401 AND el repositorio no recibió ninguna llamada

#### Requirement: CORS solo para el origen configurado
El Worker SHALL poner `Access-Control-Allow-Origin` solo cuando el `Origin` del pedido es igual a `ALLOWED_ORIGIN`, y SHALL responder 403 al preflight de cualquier otro origen.
Evals: S010-C9

##### Scenario: Otro origen
- WHEN un pedido llega con un `Origin` distinto del configurado
- THEN la respuesta no trae `Access-Control-Allow-Origin`

### brand-dashboard · DIAGRAM

```mermaid
flowchart TD
  ENV{VITE_API_URL?} -- no --> F[fixtureProvider]
  ENV -- sí --> AC[pantalla de acceso con token]
  AC --> API[apiProvider con Bearer]
  API -- 401 --> AC
  F --> P[DataProvider]
  API --> P
  PER[filtro de período] --> P
  P --> D[DashboardData]
  D --> PR[Prioridad de la semana]
  D --> R[Resumen, Alertas, Historial]
  D --> M[Módulos activos y no disponibles]
  D --> AG[Agentes y su evidencia]
  D --> B[Bandeja de aprobaciones]
  D --> EX[rótulo Ejemplo en lo marcado example]
  B --> Q[decisiones en memoria]
  Q --> PR
  T[tokens.css] --> PR
```

### brand-dashboard · MODIFIED

#### Requirement: La bandeja solo cambia estados locales y se refleja en la Prioridad
Aprobar o rechazar una acción propuesta SHALL cambiar su estado solo en memoria, SHALL verse en la cola de la Prioridad de la semana, y ningún archivo de `web/src` salvo `web/src/data/apiProvider.ts` SHALL hacer llamadas de red.
Evals: S008-C5

##### Scenario: Aprobar una propuesta
- WHEN se aprueba "Mover presupuesto de las campañas que no venden a las que sí"
- THEN la cola de la Prioridad la muestra "Aprobado" AND no hubo ninguna llamada de red

##### Scenario: Acción que ya se está midiendo
- WHEN se intenta rechazar una acción en estado "midiendo"
- THEN su estado no cambia

### brand-dashboard · ADDED

#### Requirement: Lee el API con el token de la marca o, sin API, el fixture
Con `VITE_API_URL` el panel SHALL pedir los datos al API con el token guardado en `sessionStorage` y SHALL mostrar la pantalla de acceso si no hay token o el API responde 401; ante una falla de red SHALL mostrar el estado de error con reintento; sin `VITE_API_URL` SHALL usar el `fixtureProvider`.
Evals: S010-C8

##### Scenario: Token rechazado
- WHEN el API responde 401
- THEN se borra el token AND se ve la pantalla de acceso con "Ese código no funciona"

##### Scenario: Sin red
- WHEN el pedido al API falla por red
- THEN la pantalla muestra el error con "Reintentar"

#### Requirement: Rotula "Ejemplo" lo que viene marcado como ejemplo
Las pantallas SHALL mostrar el rótulo "Ejemplo" sobre el contenido marcado `source: "example"` y SHALL no mostrarlo sobre KPIs, serie, alertas ni avisos.
Evals: S010-C5

##### Scenario: Panel con datos del API
- WHEN se abren Prioridad, Informes, un módulo activo, Agentes o la Bandeja con datos del Worker
- THEN se ve "Ejemplo" AND Resumen, Alertas e Historial no lo muestran

#### Requirement: La barra lateral es fija y la persona la oculta o la muestra
La barra lateral SHALL quedar fija al hacer scroll y, en escritorio, SHALL ocultarse con "Ocultar menú" y volver con "Mostrar menú" del encabezado, recordando la elección entre visitas; la nota de datos de ejemplo SHALL aparecer solo con el fixture.
Evals: S010-C1

##### Scenario: La persona oculta el menú y recarga
- WHEN la persona toca "Ocultar menú" y vuelve a abrir el panel
- THEN la barra sigue oculta AND el encabezado ofrece "Mostrar menú"

##### Scenario: Panel con datos reales
- WHEN el panel usa el API
- THEN la barra no dice "Datos de ejemplo"

#### Requirement: El bundle no lleva claves
El build de `web/`, con y sin `VITE_API_URL`, SHALL no contener `SUPABASE_SERVICE_KEY` ni valores con forma de clave aunque la variable esté en el entorno del build.
Evals: S010-C7

##### Scenario: Build con la clave en el entorno
- WHEN se construye `web/` con `SUPABASE_SERVICE_KEY` definida
- THEN ningún archivo de la salida contiene su nombre, su valor ni un patrón de clave

## Cierre

`status: implementada`, spec en `specs/done/`, `ARCHITECTURE.md` actualizado, decisiones en `decisions.md`, trailer `Listo-para-merge: si`. Aplicar la migración, crear el token de acceso y desplegar lo hace la persona.
