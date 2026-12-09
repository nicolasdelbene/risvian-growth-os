---
spec: 011
type: feature
status: implementada
agent: ambiguous-spec
depends_on: 010
---

# 011 · Login por enlace al email (Supabase Auth)

## Objetivo

Que cada persona de una marca entre al panel con su email, sin contraseña, y vea solo los datos de su marca. Reemplaza el token de acceso por marca de la spec 010 como forma principal de entrar.

## Reglas

- Supabase Auth con enlace mágico por email (OTP). Sin contraseñas, sin proveedores externos en esta spec.
- Una persona pertenece a una o más marcas por la tabla `brand_members (user_id, brand_id, role)`. Alta de usuarios solo por invitación hecha por una persona de Risvian (no hay registro libre): `shouldCreateUser` queda en falso salvo para emails ya invitados.
- El API verifica el JWT de Supabase (firma con la clave JWKS del proyecto, `aud`, `exp`) y resuelve la marca activa desde `brand_members`. Una persona nunca recibe datos de una marca donde no es miembro. El token por marca de la spec 010 sigue funcionando como acceso de respaldo y queda marcado como obsoleto en `decisions.md`.
- La clave de servicio y el secreto JWT nunca llegan al navegador; el front usa solo la clave publicable.
- Sesión: expira en 7 días de inactividad; cerrar sesión la invalida en el navegador.
- Repo público: datos sintéticos; `fetch` y reloj inyectados, tests sin red.

## Alcance

- `db/migrations/0004_brand_members.sql`: `brand_members` con RLS (cada persona lee solo sus filas) e `invites (email, brand_id, role, created_at, used_at)`.
- `workers/api/src/auth.ts`: `verifyJwt(token, jwks, now)` y `resolveBrand(userId, requestedBrand)`; el router acepta JWT o token por marca.
- `web/src/auth/`: cliente mínimo de Supabase Auth por `fetch` (sin librería): pedir enlace, intercambiar el código de la vuelta por sesión, guardar sesión, cerrar sesión; pantalla de ingreso (email → "revisá tu correo"), selector de marca si hay más de una.
- `scripts/invite-user.ts`: alta de invitación (email, marca, rol) con la clave de servicio; no imprime claves.
- Estados: enlace vencido, email no invitado (mensaje neutro que no revela si el email existe), sin conexión.

Fuera de alcance: contraseñas, Google/Apple, roles finos, facturación, panel de administración de usuarios.

## Criterios de aceptación

Cada uno tiene su chequeo en `evals/run.sh`.

1. Los tests nuevos de `workers/api/` y `web/` pasan; `npm run build` y `typecheck` de `web/` terminan con código 0.
2. `verifyJwt` acepta un JWT válido y rechaza uno vencido, con `aud` incorrecto, con firma alterada y sin firma (`alg: none`).
3. Con dos marcas y dos usuarios, cada usuario solo obtiene datos de su marca; pedir otra marca da 403 y no consulta datos de ella (spy).
4. Un email no invitado recibe la misma respuesta que uno invitado (no se revela existencia) y no crea usuario.
5. `0004_brand_members.sql` define las tablas con RLS habilitado y una política por tabla.
6. El bundle de `web/dist` no contiene la clave de servicio ni el secreto JWT (eval sobre el bundle y sobre `.env` si existe).
7. La pantalla de ingreso renderiza sus estados (inicial, enviado, error, enlace vencido) y la sesión expirada devuelve al ingreso (test de render).
8. El token por marca de la spec 010 sigue autenticando (no hay regresión).

## Capability changes

Agrega `brand-login`, modifica `brand-api` y, además, dos requisitos de `brand-dashboard` que dejaban de ser ciertos (decisión en `decisions.md`).

### brand-login · DIAGRAM

```mermaid
flowchart TD
  E[pantalla de ingreso: email] --> L[POST /auth/link con el SHA-256 del verificador]
  L --> I{email en invites?}
  I -- no --> N[sin pedido a Supabase]
  I -- sí --> O[Supabase Auth /otp con create_user true]
  N --> R[200 con el mismo cuerpo]
  O --> R
  R --> S[Revisá tu correo]
  O --> M[email con el enlace]
  M --> C[vuelta al panel con code]
  C --> X[POST /auth/session: canje PKCE]
  X -- vencido --> V[ingreso: el enlace venció]
  X --> G[sesión en localStorage]
  G --> ME[GET /api/me: invitaciones a brand_members]
  ME --> B{cuántas marcas?}
  B -- ninguna --> SM[ingreso: sin marca asignada]
  B -- una --> P[panel de esa marca]
  B -- varias --> SEL[selector de marca]
  SEL --> P
  G -- 7 días sin uso --> SV[ingreso: tu sesión venció]
  P -- cerrar sesión --> E
```

### brand-login · ADDED
Purpose: Que cada persona invitada entre al panel con un enlace a su email, sin contraseña, sin revelar si un email tiene acceso y sin que el navegador reciba claves de Supabase.

#### Requirement: Los tests del ingreso pasan
`workers/api/` SHALL pasar sus tests con `node --experimental-strip-types --test`, incluido `workers/api/src/login.test.ts`, y `web/` SHALL terminar build, typecheck y test con código 0, incluido `web/src/auth/ingreso.test.tsx`.
Evals: S011-C1

##### Scenario: Suite del ingreso
- WHEN se corren los tests de `workers/api/` y build, typecheck y test de `web/`
- THEN todos terminan con código 0

#### Requirement: Pedir el enlace no revela si el email existe ni crea usuarios no invitados
`POST /auth/link` SHALL responder 200 con el mismo cuerpo para un email invitado y uno que no lo está, aunque Supabase falle, y SHALL llamar a Supabase Auth solo para emails con invitación, con `create_user: true`.
Evals: S011-C4

##### Scenario: Email no invitado
- WHEN se pide un enlace para un email sin invitación
- THEN la respuesta es idéntica a la de un invitado AND no hay ningún pedido a Supabase Auth

##### Scenario: Supabase falla para un invitado
- WHEN el envío del enlace a un email invitado falla
- THEN la respuesta sigue siendo la misma

#### Requirement: Personas e invitaciones con RLS y una política por tabla
`db/migrations/0004_brand_members.sql` SHALL crear `brand_members (user_id, brand_id, role)` e `invites (email, brand_id, role, created_at, used_at)` con RLS habilitado y exactamente una política cada una, la de `brand_members` limitada a `auth.uid()`.
Evals: S011-C5

##### Scenario: Lectura de una persona
- WHEN una persona con sesión lee `brand_members`
- THEN solo ve sus filas

#### Requirement: El bundle no lleva la clave de servicio ni el secreto JWT
El build de `web/` SHALL no contener `SUPABASE_SERVICE_KEY`, `SUPABASE_JWT_SECRET`, `SUPABASE_SECRET_KEY`, sus valores ni patrones de clave, aunque estén en el entorno del build o en `.env`.
Evals: S011-C6

##### Scenario: Build con secretos en el entorno
- WHEN se construye `web/` con canarios en las tres variables
- THEN ningún archivo de la salida contiene sus nombres, sus valores ni un patrón de clave

#### Requirement: La pantalla de ingreso resuelve sus estados y la sesión vencida vuelve a ella
La pantalla de ingreso SHALL renderizar los estados inicial, enviado ("Revisá tu correo"), error (sin conexión, falla del servidor) y enlace vencido, y una sesión con más de 7 días sin uso SHALL borrarse y mostrar el ingreso con "Tu sesión venció".
Evals: S011-C7

##### Scenario: Enlace vencido
- WHEN el panel abre con `error_code=otp_expired` en la URL
- THEN se ve "El enlace venció" con el formulario para pedir otro

##### Scenario: Sesión inactiva
- WHEN la sesión guardada tiene su último uso hace más de 7 días
- THEN se ve "Tu sesión venció" AND la sesión ya no está guardada

### brand-api · DIAGRAM

```mermaid
flowchart TD
  P[panel] --> W[Worker GET /api/dashboard y /api/me]
  W --> C{origen permitido?}
  C -- no --> NC[sin Access-Control-Allow-Origin]
  W --> F{forma de JWT?}
  F -- sí --> J[verifyJwt: firma JWKS ES256 o RS256, aud, exp]
  J -- inválido --> E401[401 sin leer datos]
  J -- válido --> RB[resolveBrand en brand_members]
  RB -- marca ajena --> E403[403 sin leer datos]
  RB --> D[buildDashboard de esa marca]
  F -- no --> A{token de marca válido?}
  A -- no --> E401
  A -- sí --> H[hash SHA-256 en brand_access]
  H --> D
  D --> M[métricas y regla de alertas del núcleo]
  D --> X[contenido de ejemplo marcado source example]
  D --> R[DashboardData]
```

### brand-api · ADDED

#### Requirement: Verifica el JWT de Supabase con el JWKS del proyecto
`verifyJwt` SHALL aceptar un JWT firmado con ES256 o RS256 por una clave del JWKS, con `aud` `authenticated` y `exp` futuro, y SHALL rechazar uno vencido, con `aud` incorrecto, con la firma alterada, sin firma con `alg: none` y con HS256.
Evals: S011-C2

##### Scenario: Firma alterada
- WHEN se cambia el contenido de un JWT válido sin volver a firmarlo
- THEN `verifyJwt` lo rechaza por firma

##### Scenario: alg none
- WHEN llega un JWT con `alg: none` y sin firma
- THEN `verifyJwt` lo rechaza

#### Requirement: Cada persona solo obtiene datos de sus marcas
Con un JWT válido, `GET /api/dashboard` SHALL resolver la marca con `brand_members` y SHALL responder 403 sin llamar al repositorio de datos cuando la marca pedida en `brand` no es de la persona.
Evals: S011-C3

##### Scenario: Dos marcas y dos usuarios
- WHEN el usuario de la marca A pide `?brand=<B>`
- THEN la respuesta es 403 AND el repositorio no recibió ninguna llamada

#### Requirement: El token por marca sigue autenticando como respaldo
Con el ingreso por email configurado, `GET /api/dashboard` y `GET /api/me` SHALL seguir aceptando el token por marca de la spec 010 y devolviendo solo su marca.
Evals: S011-C8

##### Scenario: Token de la marca A con login configurado
- WHEN llega el token de la marca A con `?brand=<B>`
- THEN la respuesta es 200 con la marca A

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

#### Requirement: Lee el API con el token de la marca o, sin API, el fixture
Con `VITE_API_URL` y sin token de marca el panel SHALL mostrar el ingreso por email, con el código de la marca a un clic; con el token guardado en `sessionStorage` SHALL pedir los datos al API y, si el API responde 401, SHALL borrarlo y volver a la pantalla del código; ante una falla de red SHALL mostrar el estado de error con reintento; sin `VITE_API_URL` SHALL usar el `fixtureProvider`.
Evals: S010-C8, S011-C7

##### Scenario: Token rechazado
- WHEN el API responde 401 al token de la marca
- THEN se borra el token AND se ve la pantalla de acceso con "Ese código no funciona"

##### Scenario: Sin red
- WHEN el pedido al API falla por red
- THEN la pantalla muestra el error con "Reintentar"

##### Scenario: Sin token ni sesión
- WHEN el panel abre con `VITE_API_URL` y nada guardado
- THEN se ve "Mandame el enlace" AND "Entrar con el código"

#### Requirement: La bandeja solo cambia estados locales y se refleja en la Prioridad
Aprobar o rechazar una acción propuesta SHALL cambiar su estado solo en memoria, SHALL verse en la cola de la Prioridad de la semana, y ningún archivo de `web/src` salvo `web/src/data/apiProvider.ts` y `web/src/auth/client.ts` SHALL hacer llamadas de red.
Evals: S008-C5

##### Scenario: Aprobar una propuesta
- WHEN se aprueba "Mover presupuesto de las campañas que no venden a las que sí"
- THEN la cola de la Prioridad la muestra "Aprobado" AND no hubo ninguna llamada de red

##### Scenario: Acción que ya se está midiendo
- WHEN se intenta rechazar una acción en estado "midiendo"
- THEN su estado no cambia

## Cierre

`status: implementada`, spec en `specs/done/`, `ARCHITECTURE.md` actualizado, decisiones en `decisions.md`, trailer `Listo-para-merge: si`. Activar Auth en Supabase, cargar las direcciones de redirección y la primera invitación las hace la persona.
