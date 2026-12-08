---
spec: 011
type: feature
status: aprobada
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

Agrega `brand-login` y modifica `brand-api` (formato exacto de `capabilities/README.md`).

## Cierre

`status: implementada`, spec en `specs/done/`, `ARCHITECTURE.md` actualizado, decisiones en `decisions.md`, trailer `Listo-para-merge: si`. Activar Auth en Supabase, cargar las direcciones de redirección y la primera invitación las hace la persona.
