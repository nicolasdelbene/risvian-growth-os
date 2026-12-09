# Brand login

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

## Purpose
Que cada persona invitada entre al panel con un enlace a su email, sin contraseña, sin revelar si un email tiene acceso y sin que el navegador reciba claves de Supabase.

## Requirements

### Requirement: Los tests del ingreso pasan
`workers/api/` SHALL pasar sus tests con `node --experimental-strip-types --test`, incluido `workers/api/src/login.test.ts`, y `web/` SHALL terminar build, typecheck y test con código 0, incluido `web/src/auth/ingreso.test.tsx`.
Evals: S011-C1

#### Scenario: Suite del ingreso
- WHEN se corren los tests de `workers/api/` y build, typecheck y test de `web/`
- THEN todos terminan con código 0

### Requirement: Pedir el enlace no revela si el email existe ni crea usuarios no invitados
`POST /auth/link` SHALL responder 200 con el mismo cuerpo para un email invitado y uno que no lo está, aunque Supabase falle, y SHALL llamar a Supabase Auth solo para emails con invitación, con `create_user: true`.
Evals: S011-C4

#### Scenario: Email no invitado
- WHEN se pide un enlace para un email sin invitación
- THEN la respuesta es idéntica a la de un invitado AND no hay ningún pedido a Supabase Auth

#### Scenario: Supabase falla para un invitado
- WHEN el envío del enlace a un email invitado falla
- THEN la respuesta sigue siendo la misma

### Requirement: Personas e invitaciones con RLS y una política por tabla
`db/migrations/0004_brand_members.sql` SHALL crear `brand_members (user_id, brand_id, role)` e `invites (email, brand_id, role, created_at, used_at)` con RLS habilitado y exactamente una política cada una, la de `brand_members` limitada a `auth.uid()`.
Evals: S011-C5

#### Scenario: Lectura de una persona
- WHEN una persona con sesión lee `brand_members`
- THEN solo ve sus filas

### Requirement: El bundle no lleva la clave de servicio ni el secreto JWT
El build de `web/` SHALL no contener `SUPABASE_SERVICE_KEY`, `SUPABASE_JWT_SECRET`, `SUPABASE_SECRET_KEY`, sus valores ni patrones de clave, aunque estén en el entorno del build o en `.env`.
Evals: S011-C6

#### Scenario: Build con secretos en el entorno
- WHEN se construye `web/` con canarios en las tres variables
- THEN ningún archivo de la salida contiene sus nombres, sus valores ni un patrón de clave

### Requirement: La pantalla de ingreso resuelve sus estados y la sesión vencida vuelve a ella
La pantalla de ingreso SHALL renderizar los estados inicial, enviado ("Revisá tu correo"), error (sin conexión, falla del servidor) y enlace vencido, y una sesión con más de 7 días sin uso SHALL borrarse y mostrar el ingreso con "Tu sesión venció".
Evals: S011-C7

#### Scenario: Enlace vencido
- WHEN el panel abre con `error_code=otp_expired` en la URL
- THEN se ve "El enlace venció" con el formulario para pedir otro

#### Scenario: Sesión inactiva
- WHEN la sesión guardada tiene su último uso hace más de 7 días
- THEN se ve "Tu sesión venció" AND la sesión ya no está guardada
