# Brand dashboard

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

### Requirement: El panel v2 compila, tipa y pasa sus tests
`web/` SHALL terminar `npm run build`, `npm run typecheck` y `npm test` con código 0.
Evals: S008-C1

#### Scenario: Suite del panel limpia
- WHEN se corren build, typecheck y tests en `web/`
- THEN los tres terminan con código 0

### Requirement: El menú lista los 8 módulos y los no activos muestran la pantalla no disponible
La barra lateral SHALL enlazar los 8 módulos a `#/modulos/<id>`, SHALL marcar "Próximamente" los 6 con estado `proximamente`, y la ruta de cada uno SHALL mostrar la pantalla de módulo no disponible sin números.
Evals: S008-C2

#### Scenario: Módulo no activo
- WHEN se abre `#/modulos/social-growth`
- THEN se ve "todavía no está disponible" con qué va a hacer, qué necesita y quién trabaja ahí AND no aparece ningún importe, tarjeta de métrica ni tabla

#### Scenario: Módulo activo
- WHEN se abre `#/modulos/paid-growth`
- THEN se ven sus métricas con tendencia y la tabla de campañas

### Requirement: Cada uno de los 7 agentes tiene su vista
`#/agentes` SHALL listar los 7 agentes y `#/agentes/<id>` SHALL mostrar qué hizo, con qué datos y qué recomienda; el Creativo SHALL figurar como "Después del curso" y no mostrar números.
Evals: S008-C3

#### Scenario: Creativo
- WHEN se abre `#/agentes/creativo`
- THEN se ve "Después del curso" AND ninguna evidencia

### Requirement: Toda recomendación lleva su evidencia
Cada recomendación, acción de la bandeja, prioridad e informe del fixture SHALL traer al menos un dato con etiqueta, valor, fuente y ventana, y la pantalla SHALL mostrar un bloque de evidencia por recomendación.
Evals: S008-C4

#### Scenario: Recomendación del Analista de Ads
- WHEN se abre `#/agentes/analista-ads`
- THEN cada recomendación muestra sus datos con fuente y ventana

### Requirement: La bandeja solo cambia estados locales y se refleja en la Prioridad
Aprobar o rechazar una acción propuesta SHALL cambiar su estado solo en memoria, SHALL verse en la cola de la Prioridad de la semana, y ningún archivo de `web/src` salvo `web/src/data/apiProvider.ts` y `web/src/auth/client.ts` SHALL hacer llamadas de red.
Evals: S008-C5

#### Scenario: Aprobar una propuesta
- WHEN se aprueba "Mover presupuesto de las campañas que no venden a las que sí"
- THEN la cola de la Prioridad la muestra "Aprobado" AND no hubo ninguna llamada de red

#### Scenario: Acción que ya se está midiendo
- WHEN se intenta rechazar una acción en estado "midiendo"
- THEN su estado no cambia

### Requirement: El filtro de período cambia los datos mostrados
"Esta semana", "Este mes" y "Elegir período" SHALL pedir al proveedor el rango correspondiente, y las pantallas con números SHALL mostrar los del rango pedido.
Evals: S008-C6

#### Scenario: De semana a mes
- WHEN se pasa de "Esta semana" a "Este mes"
- THEN cambian las ventas cobradas, las campañas y el embudo

### Requirement: El panel v2 sigue usando solo los tokens del design system
Ningún archivo de `web/src` SHALL usar un color hexadecimal que no sea un token de `docs/design-system.md`.
Evals: S008-C7

#### Scenario: Color suelto
- WHEN un archivo de `web/src` usa un hexadecimal ajeno a los tokens
- THEN el eval falla

### Requirement: Hay capturas de cada pantalla nueva sin desborde a 375 px
`docs/screens/` SHALL contener cada pantalla nueva a 1280 y 375 px, y `docs/screens/overflow.json` SHALL registrar que ninguna es más ancha que su ventana.
Evals: S008-C8

#### Scenario: Capturas del panel v2
- WHEN se listan las capturas y se lee `overflow.json`
- THEN están las 18 capturas con su ancho AND ningún `scrollWidth` supera el ancho de la ventana

### Requirement: "Esta semana" y "Este mes" siguen al día real en modo API
Con `VITE_API_URL` el panel SHALL calcular "Esta semana" (7 días) y "Este mes" (30 días) hasta el día local de Argentina (UTC−3) que da un reloj inyectado; el fixture SHALL conservar su fecha fija.
Evals: S018-C2

#### Scenario: Dos fechas distintas
- WHEN el reloj marca 2027-02-15 15:00 UTC y luego 2027-03-01 01:30 UTC
- THEN los períodos terminan el 2027-02-15 y el 2027-02-28 AND cubren 7 y 30 días

### Requirement: Cuenta pendientes solo con acciones reales
El contador "Aprobar N" SHALL contar con el fixture las acciones propuestas y llevar a la bandeja, y en modo API SHALL contar solo las recomendaciones reales `proposed` y llevar a la Prioridad, sin número antes de que lleguen; la insignia numérica de la bandeja SHALL mostrarse solo con el fixture.
Evals: S018-C3, S020-C6

#### Scenario: Modo API
- WHEN el panel corre con `VITE_API_URL` y el API devuelve dos recomendaciones `proposed`, una `approved` y una `rejected`
- THEN el botón "Aprobar" muestra 2 y lleva a `#/prioridad` AND la bandeja no lleva número

#### Scenario: Fixture
- WHEN el panel corre sin `VITE_API_URL`
- THEN el contador cuenta las acciones propuestas como antes AND el botón lleva a `#/bandeja`

### Requirement: Lee el API con el token de la marca o, sin API, el fixture
Con `VITE_API_URL` y sin token de marca el panel SHALL mostrar el ingreso por email, con el código de la marca a un clic; con el token guardado en `sessionStorage` SHALL pedir los datos al API y, si el API responde 401, SHALL borrarlo y volver a la pantalla del código; ante una falla de red SHALL mostrar el estado de error con reintento; sin `VITE_API_URL` SHALL usar el `fixtureProvider`.
Evals: S010-C8, S011-C7

#### Scenario: Token rechazado
- WHEN el API responde 401 al token de la marca
- THEN se borra el token AND se ve la pantalla de acceso con "Ese código no funciona"

#### Scenario: Sin red
- WHEN el pedido al API falla por red
- THEN la pantalla muestra el error con "Reintentar"

#### Scenario: Sin token ni sesión
- WHEN el panel abre con `VITE_API_URL` y nada guardado
- THEN se ve "Mandame el enlace" AND "Entrar con el código"

### Requirement: Rotula "Ejemplo" lo que viene marcado como ejemplo
Las pantallas SHALL mostrar el rótulo "Ejemplo" solo sobre contenido marcado `source: "example"`; en modo API nada viene marcado y ninguna pantalla SHALL mostrarlo, y con una marca sin datos ninguna pantalla SHALL mostrar textos del contenido de ejemplo; el fixture SHALL no llevar el rótulo.
Evals: S010-C5, S020-C5, S021-C9

#### Scenario: Panel con datos del API
- WHEN se abren Prioridad, Informes, los módulos, Agentes y la Bandeja con datos del Worker
- THEN ninguna muestra "Ejemplo" AND los módulos y agentes sin implementación muestran "Próximamente" sin cifras

### Requirement: El bundle no lleva claves
El build de `web/`, con y sin `VITE_API_URL`, SHALL no contener `SUPABASE_SERVICE_KEY` ni valores con forma de clave aunque la variable esté en el entorno del build.
Evals: S010-C7

#### Scenario: Build con la clave en el entorno
- WHEN se construye `web/` con `SUPABASE_SERVICE_KEY` definida
- THEN ningún archivo de la salida contiene su nombre, su valor ni un patrón de clave

### Requirement: La Prioridad muestra las recomendaciones reales y decide con el API
En modo API la Prioridad SHALL mostrar como principal la primera recomendación `proposed` del orden del API, con su evidencia y su agente, y en la cola las demás con su agente y su estado; Aprobar y Rechazar SHALL llamar a `POST /api/recommendations/:id` y la pantalla SHALL mostrar el estado que devolvió el API; sin recomendaciones SHALL mostrar "Todavía no hay recomendaciones esta semana" sin contenido de ejemplo; con el fixture SHALL quedar como antes.
Evals: S020-C5

#### Scenario: Aprobar la principal
- WHEN se aprueba la recomendación principal
- THEN se hace un `POST` con su id y `{status: "approved"}` AND la cola la muestra "Aprobado" AND la siguiente propuesta pasa a principal

#### Scenario: Sin recomendaciones
- WHEN el API devuelve la lista vacía
- THEN se ve "Todavía no hay recomendaciones esta semana" AND no se ve "Hacer primero" ni el rótulo "Ejemplo"

### Requirement: Paid Growth y Store Conversion muestran los datos reales o su estado vacío
En modo API, Paid Growth SHALL mostrar los KPIs y las campañas en el orden del API con su marca (`sin-compras`, `retorno-bajo`), "—" sin costo por compra y "Sin dato" sin retorno medido; Store Conversion SHALL mostrar sus KPIs y, sin embudo, "Todavía no medimos visitas: falta conectar la analítica de la tienda"; un bloque vacío SHALL mostrar su estado vacío sin tarjetas de indicadores.
Evals: S021-C5, S021-C6

#### Scenario: Datos reales
- WHEN se abren los dos módulos con campañas y pedidos de la marca
- THEN no se ve "Ejemplo" AND las campañas salen de más a menos retorno con sus marcas AND se ve el texto del embudo sin medir

#### Scenario: Rango sin filas
- WHEN el período no tiene anuncios ni pedidos
- THEN se ven "Todavía no hay anuncios en este período" y "Todavía no hay pedidos en este período" AND ninguna tarjeta de indicador

### Requirement: En modo API la bandeja decide con el API
En modo API la bandeja SHALL mostrar las recomendaciones reales como acciones, Aprobar y Rechazar SHALL llamar a `POST /api/recommendations/:id`, el estado que devolvió el API SHALL reemplazar al cargado y no SHALL ofrecer "Deshacer"; sin recomendaciones SHALL mostrar "Todavía no hay recomendaciones esta semana".
Evals: S021-C10

#### Scenario: Aprobar desde la bandeja
- WHEN se aprueba una recomendación propuesta en la bandeja
- THEN se pide `approved` al API AND la bandeja la cuenta entre las decididas sin "Deshacer"
