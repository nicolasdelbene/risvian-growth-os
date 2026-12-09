---
spec: 021
type: feature
status: implementada
agent: ambiguous-spec
depends_on: 010, 020
---

# 021 · Paid Growth y Store Conversion con datos reales

## Objetivo

Hoy las pantallas "Paid Growth" y "Store Conversion" del panel muestran una tabla de campañas, KPIs y un embudo que salen de series de ejemplo (`paidKpis`, `campaignsFor`, `storeKpis`, `funnelFor` en `web/src/data/series.ts`; en `workers/api/src/dashboard.ts` van con `source: "example"`), aunque la base ya tiene los pedidos y los anuncios reales de la marca. Pasan a calcularse por código sobre `orders` y `ad_days` de la marca y del período elegido, y a rotularse como reales. Nada de lo que no se pueda calcular con datos reales se inventa.

**Ampliación (decidida por el dueño del producto durante la implementación: "todo debe ser con los datos reales de la empresa que nos use")**: (A) en modo API no queda ningún contenido de ejemplo mostrado como si fuera de la marca; (B) los agentes no vuelven a proponer lo que una persona ya decidió hace poco (opción c de la spec 020).

## Reglas

- Todo número lo calcula el código del API en `workers/api/src/` (el front no calcula negocio), reutilizando `src/metrics.ts` donde exista la función, sobre las filas de la marca y el rango pedido (`from`, `to`).
- **Paid Growth**: KPIs reales (gasto, compras atribuidas, valor de compras, retorno sobre el gasto, costo por compra) del rango; tabla de campañas agrupada por campaña desde `ad_days` (gasto, compras, retorno, costo por compra), ordenada de más a menos retorno, con el mismo marcado de campañas con retorno bajo que ya usa el diseño; los umbrales del marcado se declaran como constante documentada. Campañas sin compras: retorno 0 y costo por compra "—" (sin dividir por cero).
- **Valor de compras**: `ad_days` no lo guardaba. Se lee de Meta (`action_values` de tipo `purchase`) y se guarda en `ad_days.purchase_value` (migración 0007). Sin el dato (filas anteriores), el retorno queda "Sin dato", nunca 0.
- **Store Conversion**: KPIs reales calculables desde pedidos (pedidos cobrados, ticket promedio, tasa de pedidos pendientes, ventas cobradas) con variación contra el período anterior de igual largo. El **embudo** (visitas, carrito, checkout) necesita datos que hoy no se leen: se muestra un estado vacío claro, "Todavía no medimos visitas: falta conectar la analítica de la tienda", sin cifras inventadas.
- Los rótulos "Ejemplo" desaparecen de lo que pasó a ser real (`source` de esas secciones deja de ser `"example"`).
- **(A)** En modo API: la bandeja son las recomendaciones reales (spec 020) y decidir llama al API; los informes son los semanales guardados (spec 013, tabla `reports`); los agentes reales muestran su última corrida y sus recomendaciones desde la base; la prioridad de ejemplo no viaja (`priority: null`); módulos y agentes sin implementación quedan como catálogo del producto rotulado "Próximamente", sin cifras, corridas ni textos de una marca inventada. Nunca cifras, nombres de campañas ni textos de ejemplo presentados como de la marca.
- **(B)** El paso de agentes no vuelve a proponer una (regla, sujeto) que una persona aprobó o rechazó en los últimos `RECENT_DECISION_DAYS = 14` días, contados desde la decisión (`recommendations.decided_at`, migración 0007).
- Rango sin datos de anuncios o de pedidos: estados vacíos claros, nunca ceros disfrazados de dato.
- El modo fixture (datos de ejemplo locales del panel) queda como está.
- Repo público: datos sintéticos; sin claves ni datos reales.

## Alcance

`workers/api/src/` (`dashboard.ts`, `modules.ts` y `brand-content.ts` nuevos, `repo.ts`), `workers/daily/src/agents.ts`, `src/` (tipo `AdDay`, `metrics.ts`, conector de Meta, repositorios), `db/migrations/0007_purchase_value_and_decided_at.sql`, `web/src/data/contract.ts`, pantallas `Modulo.tsx`, `Bandeja.tsx`, `Informes.tsx`, `Agentes.tsx`, `Prioridad.tsx`, `App.tsx`, tests y `evals/run.sh`.

Fuera de alcance: visitas y embudo reales, desplegar, aplicar la migración.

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
9. (A) Con una marca sintética sin datos, ninguna cadena del contenido de ejemplo (acciones, prioridad, informes, lo que hizo y recomienda cada agente, nombres de campañas de las series) aparece en la respuesta del API ni en el render de ninguna pantalla en modo API, y nada viaja con `source: "example"`; el API no importa las series ni las listas de ejemplo.
10. (A) Con recomendaciones e informes guardados, la bandeja muestra las recomendaciones reales con su estado y decidir llama al API; el agente real muestra su última corrida y sus recomendaciones de la base; los informes muestran el texto guardado y su semana; las semanas sin texto no se muestran.
11. (B) Decidida una recomendación, el paso de agentes del día siguiente (ventana corrida) no guarda una fila nueva `proposed` para esa (regla, sujeto); pasados 14 días sí. Sin fecha de decisión cuenta la de creación.
12. El conector de Meta trae el valor de las compras atribuidas (sin compras, 0; con compras y sin el dato, ausente), la base lo guarda (`null` = no medido) y la migración 0007 agrega `ad_days.purchase_value` y `recommendations.decided_at`.

## Capability changes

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
  D --> PS[Paid Growth y Store Conversion sobre ad_days y orders]
  PS --> EMPTY{rango con filas?}
  EMPTY -- no --> VAC[bloque vacío con su motivo]
  D --> BC[bandeja, agentes e informes desde recommendations y reports]
  D --> CAT[catálogo de módulos y agentes sin cifras]
  D --> R[DashboardData sin nada marcado example]
  MB --> RL[recomendaciones vigentes de esa marca]
  MB --> DEC{id de esa marca y proposed?}
  DEC -- no es de la marca --> E404[404]
  DEC -- ya decidida --> E409[409 con el estado actual]
  DEC -- sí --> UP[approved o rejected con decided_at, sin llamar a Meta ni a Tiendanube]
```

### brand-api · REMOVED

#### Requirement: Marca como ejemplo lo que no sale de datos reales

### brand-api · ADDED

#### Requirement: No devuelve contenido de ejemplo como dato de la marca
`buildDashboard` SHALL no marcar nada con `source: "example"`, SHALL devolver `priority: null`, SHALL armar acciones, agentes e informes desde las recomendaciones y los informes guardados de la marca, y SHALL devolver los módulos y agentes sin implementación como catálogo "proximamente" (el Creativo "despues-del-curso") sin corrida, sin "qué hizo" y sin recomendaciones; una marca sin datos SHALL no recibir ninguna cadena del contenido de ejemplo.
Evals: S010-C5, S021-C9

##### Scenario: Marca sin datos
- WHEN se arma el panel de una marca sin pedidos, anuncios, recomendaciones ni informes
- THEN la respuesta no contiene ningún título, texto ni nombre de campaña del contenido de ejemplo AND acciones e informes vienen vacíos AND `priority` es `null`

##### Scenario: Agente sin implementación
- WHEN se arma el panel de cualquier marca
- THEN el Estratega viene `proximamente` sin `lastRunAt`, sin "qué hizo" y sin recomendaciones

#### Requirement: Bandeja, agentes e informes salen de la base de la marca
`buildDashboard` SHALL devolver como acciones las recomendaciones vigentes de la marca con su estado, módulo y agente; SHALL dar a cada agente real como `lastRunAt` la creación más nueva de sus recomendaciones y como recomendaciones las vigentes; y SHALL devolver los informes semanales `generated` del más nuevo al más viejo, con la primera línea del texto como titular y la semana como período, sin las semanas `skipped`.
Evals: S021-C10

##### Scenario: Una recomendación aprobada y dos semanas de informe
- WHEN la marca tiene una recomendación aprobada del Analista de Ads, un informe generado y una semana sin actividad
- THEN la bandeja trae esa acción `aprobado` en Paid Growth AND el Analista de Ads muestra su última corrida AND hay un solo informe con su titular y su cuerpo

#### Requirement: Calcula Paid Growth por campaña sobre ad_days del rango
`paidGrowthFor` SHALL devolver retorno sobre el gasto, gasto, compras atribuidas, valor de las compras y costo por compra del rango, con `src/metrics.ts` y variación contra el período anterior de igual largo, y una fila por campaña con gasto, compras, valor, retorno y costo por compra ordenada por retorno de mayor a menor; una campaña sin compras SHALL tener retorno 0 y costo por compra `null`, una con compras sin valor informado SHALL tener retorno `null` e ir al final, y SHALL marcarse `sin-compras` o `retorno-bajo` (retorno menor a `LOW_RETURN_THRESHOLD = 1`).
Evals: S021-C1, S021-C2, S021-C3

##### Scenario: Tres campañas
- WHEN Alfa gastó 1500 con 5 compras de 7500, Beta 2000 con 2 de 1600 y Gamma 1000 sin compras
- THEN el orden es Alfa (5x, 300), Beta (0,8x, 1000, retorno bajo), Gamma (0x, sin costo por compra, sin compras) AND los KPIs son 4500 de gasto, 7 compras, 9100 de valor, 2,02x y 642,86

##### Scenario: Gasto sin compras
- WHEN la única campaña gastó 900 sin compras
- THEN su retorno es 0 AND su costo por compra es `null` AND la respuesta no contiene NaN ni Infinity

#### Requirement: Calcula Store Conversion sobre los pedidos del rango
`storeConversionFor` SHALL devolver ventas cobradas, pedidos cobrados, ticket promedio y porcentaje de pedidos pendientes sobre todos los pedidos del rango, con variación contra el período anterior de igual largo (`null` si el anterior es cero o no tiene pedidos), y el embudo vacío.
Evals: S021-C4

##### Scenario: Pedidos sintéticos
- WHEN el rango tiene 3 cobrados por 6000, 1 pendiente y 1 cancelado, y el anterior 2 cobrados por 5000 y 2 pendientes
- THEN los KPIs son 6000 (+20 %), 3 (+50 %), 2000 (−20 %) y 20 % (−60 %) AND el embudo viene vacío

##### Scenario: Período anterior sin pedidos
- WHEN el período anterior no tiene pedidos
- THEN todas las variaciones son `null`

#### Requirement: Un rango sin filas devuelve los módulos vacíos con su motivo
Sin filas de `ad_days` en el rango, Paid Growth SHALL venir con KPIs y campañas vacíos y `empty: "sin-anuncios"`; sin pedidos, Store Conversion SHALL venir con KPIs vacíos y `empty: "sin-pedidos"`; nunca con ceros.
Evals: S021-C5

##### Scenario: Rango futuro
- WHEN se piden fechas sin datos
- THEN los dos bloques vienen vacíos con su motivo

#### Requirement: Paid Growth y Store Conversion no cruzan marcas
`GET /api/dashboard` SHALL calcular Paid Growth y Store Conversion solo con las filas de la marca del acceso.
Evals: S021-C7

##### Scenario: Dos marcas
- WHEN las marcas A y B tienen campañas y pedidos distintos
- THEN cada una ve solo sus campañas y sus ventas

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
  D --> M[Módulos: datos reales, estados vacíos y catálogo Próximamente]
  D --> AG[Agentes y su evidencia]
  D --> B[Bandeja de aprobaciones]
  B -- modo API: Aprobar o Rechazar --> API
  RC --> B
  B -- fixture --> Q[decisiones en memoria]
  Q --> PR
  D --> EX[rótulo Ejemplo solo en lo marcado example]
  T[tokens.css] --> PR
```

### brand-dashboard · MODIFIED

#### Requirement: Rotula "Ejemplo" lo que viene marcado como ejemplo
Las pantallas SHALL mostrar el rótulo "Ejemplo" solo sobre contenido marcado `source: "example"`; en modo API nada viene marcado y ninguna pantalla SHALL mostrarlo, y con una marca sin datos ninguna pantalla SHALL mostrar textos del contenido de ejemplo; el fixture SHALL no llevar el rótulo.
Evals: S010-C5, S020-C5, S021-C9

##### Scenario: Panel con datos del API
- WHEN se abren Prioridad, Informes, los módulos, Agentes y la Bandeja con datos del Worker
- THEN ninguna muestra "Ejemplo" AND los módulos y agentes sin implementación muestran "Próximamente" sin cifras

### brand-dashboard · ADDED

#### Requirement: Paid Growth y Store Conversion muestran los datos reales o su estado vacío
En modo API, Paid Growth SHALL mostrar los KPIs y las campañas en el orden del API con su marca (`sin-compras`, `retorno-bajo`), "—" sin costo por compra y "Sin dato" sin retorno medido; Store Conversion SHALL mostrar sus KPIs y, sin embudo, "Todavía no medimos visitas: falta conectar la analítica de la tienda"; un bloque vacío SHALL mostrar su estado vacío sin tarjetas de indicadores.
Evals: S021-C5, S021-C6

##### Scenario: Datos reales
- WHEN se abren los dos módulos con campañas y pedidos de la marca
- THEN no se ve "Ejemplo" AND las campañas salen de más a menos retorno con sus marcas AND se ve el texto del embudo sin medir

##### Scenario: Rango sin filas
- WHEN el período no tiene anuncios ni pedidos
- THEN se ven "Todavía no hay anuncios en este período" y "Todavía no hay pedidos en este período" AND ninguna tarjeta de indicador

#### Requirement: En modo API la bandeja decide con el API
En modo API la bandeja SHALL mostrar las recomendaciones reales como acciones, Aprobar y Rechazar SHALL llamar a `POST /api/recommendations/:id`, el estado que devolvió el API SHALL reemplazar al cargado y no SHALL ofrecer "Deshacer"; sin recomendaciones SHALL mostrar "Todavía no hay recomendaciones esta semana".
Evals: S021-C10

##### Scenario: Aprobar desde la bandeja
- WHEN se aprueba una recomendación propuesta en la bandeja
- THEN se pide `approved` al API AND la bandeja la cuenta entre las decididas sin "Deshacer"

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
  AA --> NRP[sin las decididas en los ultimos 14 dias]
  SA --> NRP
  NRP --> REC[saveRecommendations: proposed, idempotente]
```

### daily-run · ADDED

#### Requirement: No vuelve a proponer lo que una persona decidió en los últimos 14 días
El paso de agentes SHALL no guardar una recomendación cuya (regla, sujeto) fue aprobada o rechazada en los últimos `RECENT_DECISION_DAYS = 14` días contados desde `decidedAt` (o `createdAt` si falta), y SHALL volver a proponerla desde el día 14 después de la decisión.
Evals: S021-C11

##### Scenario: Decidida ayer
- WHEN se aprueba una recomendación y el paso corre al día siguiente con la ventana corrida
- THEN no hay una fila nueva `proposed` para esa (regla, sujeto) AND las no decididas se proponen igual

##### Scenario: Pasados 14 días
- WHEN el paso corre 14 días después de la decisión
- THEN se guarda una fila nueva `proposed` para esa (regla, sujeto) AND la decidida conserva su estado

### data-core · DIAGRAM

Diagram: unchanged

### data-core · ADDED

#### Requirement: Normaliza el valor de las compras atribuidas sin suponer cero
`normalizeAdDays` SHALL tomar `purchaseValue` de `action_values` de tipo `purchase`, SHALL dejarlo en 0 en filas sin compras y SHALL dejarlo ausente en filas con compras sin ese dato; `fetchAdDays` SHALL pedir `action_values`.
Evals: S021-C12

##### Scenario: Tres filas
- WHEN llegan una fila con compras y valor, una sin compras y una con compras sin valor
- THEN los valores son 450,5, 0 y ausente

### brand-data-store · DIAGRAM

Diagram: unchanged

### brand-data-store · ADDED

#### Requirement: La migración 0007 guarda el valor atribuido y la fecha de decisión
`db/migrations/0007_purchase_value_and_decided_at.sql` SHALL agregar `ad_days.purchase_value` (numérico, `null` = no medido) y `recommendations.decided_at`; `supabaseRepository` SHALL escribir `purchase_value` (`null` sin dato), SHALL leer un `null` como valor ausente y SHALL guardar `decided_at` al decidir.
Evals: S021-C12

##### Scenario: Una fila con valor y otra sin
- WHEN se guardan y se leen dos filas, una con valor 25,5 y otra sin valor
- THEN el cuerpo lleva 25,5 y `null` AND al leer la segunda no trae `purchaseValue`

## Cierre

`status: implementada`, spec en `specs/done/`, `ARCHITECTURE.md` y `decisions.md` actualizados (decidí lo abierto y avisalo), trailer `Listo-para-merge: si`. Sin push ni merge a main.

## Evidencia

Corrida de `evals/run.sh` en la rama del worktree del agente (2026-12-09): `170 pasan · 0 fallan`, exit 0 (antes de la spec: 158).

| Criterio | Chequeo | Resultado |
|---|---|---|
| S021-C1 | `workers/api/src/paid-store.test.ts` `^C1 ` | pass 2 |
| S021-C2 | `workers/api/src/paid-store.test.ts` `^C2 ` | pass 1 |
| S021-C3 | `workers/api/src/paid-store.test.ts` `^C3 ` | pass 1 |
| S021-C4 | `workers/api/src/paid-store.test.ts` `^C4 ` | pass 2 |
| S021-C5 | `paid-store.test.ts` `^C5 ` + `web/src/screens/datos-reales.test.tsx` `C5` | PASS |
| S021-C6 | `web/src/screens/datos-reales.test.tsx` `C6` | PASS |
| S021-C7 | `workers/api/src/paid-store.test.ts` `^C7 ` | pass 1 |
| S021-C8 | ningún hexadecimal fuera de los tokens (63 archivos); S003, S008, S010, S011, S018 y S020 en verde en la misma corrida | PASS |
| S021-C9 | `paid-store.test.ts` `^C9 ` (2) + `datos-reales.test.tsx` `C9` (13 pantallas) | PASS |
| S021-C10 | `paid-store.test.ts` `^C10 ` + `datos-reales.test.tsx` `C10` | PASS |
| S021-C11 | `workers/daily/src/no-repeat.test.ts` `^C11 ` | pass 3 |
| S021-C12 | `src/connectors/meta.test.ts` `^S021 ` + `src/repo/supabase-021.test.ts` `^S021 ` + 0007 y `action_values` | PASS |

`## Capability changes` probado sobre una copia: `apply-capability-changes.sh` exit 0 (brand-api, brand-dashboard, daily-run, data-core, brand-data-store), `check-capability-diagrams.sh` exit 0, `check-capability-evals.sh` exit 0 con la salida de la corrida. `render-mermaid.sh`: SKIPPED (sin `@mermaid-js/mermaid-cli` en la caché de npm; sin red).

Tests de otras specs ajustados a la regla nueva: `workers/api/src/api.test.ts` (S010-C5: nada marcado `example`), `web/src/screens/ejemplo.test.tsx` (S010-C5: ninguna pantalla con "Ejemplo" en modo API), `workers/api/src/recommendations.test.ts` (S020-C3 sin `source`; S020-C4 el `PATCH` lleva `decided_at`), y los repositorios espía de `api.test.ts` y `login.test.ts` suman `listRecommendations` y `listReports`.

Decisiones: `decisions.md`, entradas del 2026-12-09 `[paid-growth]`, `[store-conversion]`, `[panel]`, `[api]`, `[agentes]` y `[base]`.
