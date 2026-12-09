---
spec: 020
type: feature
status: implementada
agent: ambiguous-spec
depends_on: 008, 010, 014, 019, 009
---

# 020 · Agentes conectados al panel

## Objetivo

Que "Prioridad de la semana" y la "Cola de los agentes" del panel muestren recomendaciones reales de la marca (Analista de Ads y Analista de tienda) en lugar del contenido de ejemplo, y que una persona pueda aprobarlas o rechazarlas. Los agentes solo proponen; aprobar o rechazar solo cambia el estado de la recomendación, nunca ejecuta nada en Meta ni en Tiendanube.

## Reglas

- Los agentes corren dentro del proceso diario (`workers/daily`), después de sincronizar, para cada marca activa: Analista de Ads (spec 014) y Analista de tienda (spec 019), sobre la ventana de los últimos 30 días hasta el día anterior. Guardan con `saveRecommendations` (idempotente por regla, ventana y sujeto). Si un agente falla, el aviso diario y el otro agente siguen; el error se registra sin datos sensibles.
- La redacción usa el `LlmClient` ya existente si hay `ANTHROPIC_API_KEY`; sin clave, plantilla (sin cambios de comportamiento).
- El API (`workers/api`) suma: `GET /api/recommendations?status=` (de la marca de la sesión o del token; con `brand_id` siempre del acceso, nunca del cliente) y `POST /api/recommendations/:id` con `{status: "approved"|"rejected"}`; solo transiciones desde `proposed`; una marca no puede tocar recomendaciones de otra (test con dos marcas).
- El panel (`web/`) en modo API: "Prioridad de la semana" muestra la recomendación de mayor prioridad con su evidencia; la cola muestra el resto con el agente que la propuso y su estado; botones Aprobar/Rechazar que llaman al API y actualizan la pantalla; el contador "Aprobar N" vuelve a mostrarse en modo API y cuenta solo recomendaciones reales en estado `proposed`. El cartel "Ejemplo" desaparece de esas secciones cuando hay datos reales; sin recomendaciones, un estado vacío claro ("Todavía no hay recomendaciones esta semana"), sin contenido inventado. El modo fixture queda como está.
- Los agentes de la lista que no tienen implementación siguen rotulados como "Próximamente" o de ejemplo; solo los dos reales aparecen como activos.
- Repo público: datos sintéticos; ningún secreto ni dato real.

## Alcance

`workers/daily` (paso de agentes), `workers/api` (2 rutas, repos), `web/` (pantallas Prioridad y Cola, contador, estado vacío, llamadas), `evals/run.sh`, docs de despliegue si cambia algún secreto o ruta (la ruta del API `/api/*` ya está cubierta).

Fuera de alcance: ejecutar las acciones, programación por marca, nuevas reglas, desplegar.

## Criterios de aceptación

Cada uno con su chequeo en `evals/run.sh`.

1. El proceso diario, con repos y `fetch` falsos, guarda las recomendaciones de ambos agentes para una marca; con el Analista de Ads fallando, igual guarda las de tienda y envía el aviso.
2. Correr dos veces el mismo día no duplica recomendaciones.
3. `GET /api/recommendations` devuelve solo las de la marca del acceso; con dos marcas, no cruza datos; sin acceso 401.
4. `POST /api/recommendations/:id` cambia `proposed` → `approved`/`rejected`; otra transición da 409; id de otra marca da 404; no hace ninguna llamada a Meta ni a Tiendanube.
5. El panel en modo API renderiza la recomendación principal y la cola desde datos de prueba, el estado vacío sin datos, y los botones llaman al API y actualizan el estado (tests de render con proveedor falso).
6. En modo API el contador "Aprobar N" cuenta solo `proposed` reales; en fixture sigue igual.
7. Ningún color hexadecimal fuera de los tokens; sin regresión en 003, 008, 010, 011 y 018.

## Capability changes

### daily-run · DIAGRAM

```mermaid
flowchart TD
  EV[evento programado] --> PJ{pickJob: event.cron}
  PJ -- semanal --> WK[runWeeklyForAllBrands, capacidad weekly-report]
  PJ -- otro --> NADA[log, no corre nada]
  PJ -- diario --> LB[marcas activas]
  LB --> CRED{credenciales completas y descifradas?}
  CRED -- no --> ERR[sync_runs error, sigue la próxima marca]
  CRED -- si --> SY[syncBrand: Tiendanube y Meta]
  SY --> AU{401 o 403?}
  AU -- si --> NR[credencial needs_reconnect]
  NR --> RC[aviso de reconexion, una vez por dia]
  RC --> MT
  AU -- no --> MT{Meta leido hoy?}
  MT -- no --> FIN[sin deteccion]
  MT -- si --> DT[detect sobre dias completos]
  DT --> TX{hay alerta?}
  TX -- no --> FIN
  TX -- si --> SV[alerts: una fila por dia]
  SV --> DL[deliver con sent_alerts]
  DL --> AG[agentes: ventana de 30 dias hasta ayer]
  FIN --> AG
  AG --> ADS{Meta leido hoy?}
  ADS -- si --> AA[Analista de Ads, aislado]
  AG --> STO{Tiendanube leido hoy?}
  STO -- si --> SA[Analista de tienda, aislado]
  AA --> REC[saveRecommendations: proposed, idempotente]
  SA --> REC
```

### daily-run · ADDED

#### Requirement: Los dos agentes proponen después del aviso y uno que falla no frena al otro
Para cada marca activa, después del aviso, el proceso diario SHALL correr el Analista de Ads (si Meta se leyó en la corrida) y el Analista de tienda (si Tiendanube se leyó) sobre los 30 días completos hasta el día anterior, y SHALL guardar sus recomendaciones `proposed` con `saveRecommendations`; si un agente falla, SHALL guardar las del otro, SHALL enviar el aviso igual y SHALL registrar el error sin datos sensibles.
Evals: S020-C1

##### Scenario: Las dos fuentes leídas
- WHEN corre el proceso diario de una marca con una campaña que gasta sin comprar y pedidos pendientes viejos
- THEN hay recomendaciones `proposed` de `ads-analyst` y de `store-analyst` con la ventana de 30 días hasta ayer AND el aviso se envió

##### Scenario: El Analista de Ads falla
- WHEN el Analista de Ads lanza un error que menciona el token de Meta
- THEN se guardan las del Analista de tienda AND el aviso se envía AND el resultado dice `error` para Ads AND ni el resultado ni el log contienen el token

#### Requirement: Correr dos veces el mismo día no duplica recomendaciones
Una segunda corrida del mismo día SHALL no agregar recomendaciones ni cambiar el estado de las ya guardadas.
Evals: S020-C2

##### Scenario: Segunda corrida con una aprobada
- WHEN se aprueba una recomendación y el proceso diario vuelve a correr el mismo día
- THEN la cantidad y los ids de las recomendaciones son los mismos AND la aprobada sigue `approved`

### brand-api · DIAGRAM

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

### brand-api · ADDED

#### Requirement: Lista las recomendaciones vigentes de la marca del acceso
`GET /api/recommendations` SHALL devolver solo las recomendaciones de la marca del acceso (token de la marca, o sesión con una marca propia), solo las de la ventana más reciente de cada agente, ordenadas por prioridad, agente e id, filtradas por `?status=` si viene; SHALL responder 401 sin acceso, 403 con una marca ajena y 400 con un estado desconocido.
Evals: S020-C3

##### Scenario: Dos marcas
- WHEN la marca A pide sus recomendaciones con `?brand=<B>`
- THEN la respuesta trae solo las de A AND ninguna de B

##### Scenario: Sin acceso
- WHEN el pedido llega sin token o con uno desconocido
- THEN la respuesta es 401

#### Requirement: Aprobar o rechazar solo cambia el estado desde proposed
`POST /api/recommendations/:id` con `{status: "approved"|"rejected"}` SHALL pasar la recomendación de `proposed` al estado pedido, SHALL responder 409 con el estado actual a cualquier otra transición, 404 a un id de otra marca y 400 a otro cuerpo, y SHALL no hacer ninguna llamada a Meta ni a Tiendanube.
Evals: S020-C4

##### Scenario: Segunda decisión
- WHEN se rechaza una recomendación ya aprobada
- THEN la respuesta es 409 AND sigue `approved`

##### Scenario: Id de otra marca
- WHEN la marca A decide sobre un id de la marca B
- THEN la respuesta es 404 AND la de B sigue `proposed`

##### Scenario: Solo la base
- WHEN se decide con el repositorio de Supabase y un fetch falso
- THEN todas las llamadas van a `/rest/v1/` de la base AND el `PATCH` filtra por la marca y por `status=eq.proposed`

#### Requirement: Solo los agentes con implementación figuran activos
`buildDashboard` SHALL devolver con `status: "activo"` solo a `analista-ads` y `analista-tienda`, SHALL marcar `proximamente` a los demás agentes activos del contenido y SHALL dejar al Creativo "despues-del-curso".
Evals: S020-C3

##### Scenario: Panel de una marca
- WHEN se arma el panel de una marca
- THEN los agentes activos son solo el Analista de Ads y el Analista de tienda AND el Estratega figura `proximamente`

### brand-dashboard · DIAGRAM

```mermaid
flowchart TD
  ENV{VITE_API_URL?} -- no --> F[fixtureProvider]
  ENV -- sí --> IN[ingreso por email]
  IN -- código de respaldo --> AC[pantalla de acceso con token]
  IN --> SES[sesión y marca elegida]
  SES --> API[apiProvider con Bearer y brand]
  AC --> API
  API -- 401 --> IN
  F --> P[DataProvider]
  API --> P
  API --> RC[recomendaciones reales de los agentes]
  PER[filtro de período] --> P
  P --> D[DashboardData]
  D --> PR[Prioridad de la semana]
  RC --> PR
  PR -- Aprobar o Rechazar --> API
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

#### Requirement: Cuenta pendientes solo con acciones reales
El contador "Aprobar N" SHALL contar con el fixture las acciones propuestas y llevar a la bandeja, y en modo API SHALL contar solo las recomendaciones reales `proposed` y llevar a la Prioridad, sin número antes de que lleguen; la insignia numérica de la bandeja SHALL mostrarse solo con el fixture.
Evals: S018-C3, S020-C6

##### Scenario: Modo API
- WHEN el panel corre con `VITE_API_URL` y el API devuelve dos recomendaciones `proposed`, una `approved` y una `rejected`
- THEN el botón "Aprobar" muestra 2 y lleva a `#/prioridad` AND la bandeja no lleva número

##### Scenario: Fixture
- WHEN el panel corre sin `VITE_API_URL`
- THEN el contador cuenta las acciones propuestas como antes AND el botón lleva a `#/bandeja`

#### Requirement: Rotula "Ejemplo" lo que viene marcado como ejemplo
Las pantallas SHALL mostrar el rótulo "Ejemplo" sobre el contenido marcado `source: "example"` y SHALL no mostrarlo sobre KPIs, serie, alertas ni avisos; en modo API la Prioridad y su cola SHALL no llevarlo, porque salen de las recomendaciones reales.
Evals: S010-C5, S020-C5

##### Scenario: Panel con datos del API
- WHEN se abren Informes, un módulo activo, Agentes o la Bandeja con datos del Worker
- THEN se ve "Ejemplo" AND Resumen, Alertas e Historial no lo muestran AND la Prioridad con recomendaciones reales tampoco

### brand-dashboard · ADDED

#### Requirement: La Prioridad muestra las recomendaciones reales y decide con el API
En modo API la Prioridad SHALL mostrar como principal la primera recomendación `proposed` del orden del API, con su evidencia y su agente, y en la cola las demás con su agente y su estado; Aprobar y Rechazar SHALL llamar a `POST /api/recommendations/:id` y la pantalla SHALL mostrar el estado que devolvió el API; sin recomendaciones SHALL mostrar "Todavía no hay recomendaciones esta semana" sin contenido de ejemplo; con el fixture SHALL quedar como antes.
Evals: S020-C5

##### Scenario: Aprobar la principal
- WHEN se aprueba la recomendación principal
- THEN se hace un `POST` con su id y `{status: "approved"}` AND la cola la muestra "Aprobado" AND la siguiente propuesta pasa a principal

##### Scenario: Sin recomendaciones
- WHEN el API devuelve la lista vacía
- THEN se ve "Todavía no hay recomendaciones esta semana" AND no se ve "Hacer primero" ni el rótulo "Ejemplo"

## Cierre

`status: implementada`, spec en `specs/done/`, `ARCHITECTURE.md` y `decisions.md` actualizados (decidí lo abierto y avisá), trailer `Listo-para-merge: si`. Sin push ni merge a main.

## Evidencia

Corrida de `evals/run.sh` en la rama del worktree del agente (2026-12-09): `158 pasan · 0 fallan`, exit 0.

| Criterio | Chequeo | Resultado |
|---|---|---|
| S020-C1 | `workers/daily/src/agents.test.ts` `^C1 ` | pass 5 |
| S020-C2 | `workers/daily/src/agents.test.ts` `^C2 ` | pass 2 |
| S020-C3 | `workers/api/src/recommendations.test.ts` `^C3 ` | pass 5 |
| S020-C4 | `workers/api/src/recommendations.test.ts` `^C4 ` | pass 4 |
| S020-C5 | `web/src/screens/recomendaciones.test.tsx` + red solo en `apiProvider.ts` y `auth/client.ts` | 10 passed |
| S020-C6 | `web/src/components/recs-badge.test.tsx` + `badge.test.tsx` (018) | PASS |
| S020-C7 | 61 archivos, ningún hexadecimal fuera de los tokens; S003, S008, S010, S011 y S018 en verde en la misma corrida | PASS |

`## Capability changes` probado sobre una copia: `apply-capability-changes.sh` exit 0, `check-capability-diagrams.sh` exit 0, `check-capability-evals.sh` exit 0. `render-mermaid.sh`: SKIPPED (sin `@mermaid-js/mermaid-cli` en la caché de npm; sin red en esta corrida).

Decisiones tomadas y el abierto (❓ un hallazgo vigente vuelve a proponerse cada día): `decisions.md`, entradas `[panel-agentes]` del 2026-12-09. `daily-run` suma requisitos aunque la spec nombraba solo `brand-dashboard` y `brand-api`: los criterios 1 y 2 prueban comportamiento de esa capacidad.
