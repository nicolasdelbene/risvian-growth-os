---
date: 2026-12-08
spec: 011
---

# Supabase Auth: enlace al email (OTP), PKCE, JWKS y alta de usuarios

Consultado el 2026-12-08, solo documentación pública y el código abierto de la librería oficial. Ningún pedido a un proyecto real.

## Fuentes

| # | Fuente |
|---|---|
| F1 | https://supabase.com/docs/guides/auth/signing-keys |
| F2 | https://supabase.com/docs/guides/auth/sessions/pkce-flow |
| F3 | https://supabase.com/docs/guides/auth/auth-email-passwordless |
| F4 | https://supabase.com/docs/guides/auth/debugging/error-codes |
| F5 | https://github.com/supabase/auth-js — `src/GoTrueClient.ts` (rama master) |
| F6 | https://github.com/supabase/auth-js — `src/lib/fetch.ts` |
| F7 | https://github.com/supabase/auth-js — `src/lib/helpers.ts` |
| F8 | https://github.com/supabase/auth-js — `src/GoTrueAdminApi.ts` |
| F9 | https://github.com/supabase/auth — `README.md` |

## Lo confirmado y dónde se usa

| Hecho | Fuente | Dónde |
|---|---|---|
| Pedir enlace: `POST {url}/auth/v1/otp`, cuerpo `email`, `data`, `create_user`, `code_challenge`, `code_challenge_method` | F5 | `workers/api/src/gotrue.ts` `sendLink` |
| `shouldCreateUser` viaja como `create_user` y por defecto es `true` | F5, F3 | `/auth/link` manda `true` solo a invitados |
| El destino de la vuelta va en la query `redirect_to` | F6 | `sendLink` |
| Método PKCE `s256`: SHA-256 del verificador en base64url sin relleno | F7 | `web/src/auth/pkce.ts` |
| La vuelta trae `?code=`; el código vale 5 minutos, se canjea una vez y en el mismo navegador | F2 | `web/src/auth/callback.ts`, verificador en `localStorage` |
| Canje: `POST /auth/v1/token?grant_type=pkce`, cuerpo `auth_code`, `code_verifier` | F5 | `exchange` |
| Renovación: `POST /auth/v1/token?grant_type=refresh_token`, cuerpo `refresh_token` | F5, F9 | `refresh` |
| Salida: `POST /auth/v1/logout?scope=<scope>` con el access token como Bearer | F8 | `logout` con `scope=local` |
| Los errores de la vuelta llegan como `error`, `error_code`, `error_description`; la librería lee query y fragmento, y la query manda | F5, F7 | `parseCallback` |
| Códigos `otp_expired`, `flow_state_expired`, `flow_state_not_found`, `bad_code_verifier`, `refresh_token_not_found`, `refresh_token_already_used`, `session_expired`, `email_exists`, `signup_disabled` | F4 | `EXPIRED` en `gotrue.ts`; 422 en `invite.ts` |
| JWKS en `/auth/v1/.well-known/jwks.json` | F1 | `depsFromEnv` |
| Algoritmos: ES256 (recomendado), RS256; HS256 "no recomendado para producción"; EdDSA "próximamente" | F1 | `verifyJwt` acepta ES256 y RS256 |
| El JWKS queda en caché del borde 10 minutos | F1 | `cachedJwks` con 10 minutos |
| Claves `sb_publishable_...` y `sb_secret_...` | F1 | `SUPABASE_PUBLISHABLE_KEY` en el Worker |
| El enlace vence en 1 hora por defecto y sirve una vez; un pedido cada 60 segundos por usuario | F3 | texto de "Revisá tu correo" |
| Solo las URL de la lista de redirecciones del proyecto son destinos válidos | F3 | `AUTH_REDIRECT_URL`, lo carga la persona |
| Alta por administración: `POST /auth/v1/admin/users` con `email` y `email_confirm: true` | F8, F9 | `workers/api/src/invite.ts` |
| `DISABLE_SIGNUP`: "la única forma de crear usuarios es por invitación" | F9 | decisión de la forma de invitar |

## Abierto

- ❓ La documentación no dice si el JWKS publica las claves HS256 (🔍 F1 lo sugiere: "sin contraparte pública"). Si el proyecto firma con el secreto compartido heredado, `verifyJwt` rechaza todos los JWT. Cierra la persona al activar Auth: confirmar que la clave de firma vigente es ES256 o RS256 (Panel → Settings → JWT Keys).
- ❓ No está documentado qué devuelve `/otp` con `create_user: true` para un email ya existente cuando el registro está deshabilitado. 🔍 La librería no distingue esos casos. Se verifica con la primera invitación real. Cierra la persona.
- ❓ El nombre del encabezado de versión (`X-Supabase-Api-Version`, valor `2024-01-01`) no se ve en el código leído y no se manda. Si Supabase lo exige, el síntoma es un 4xx en `/otp`. Cierra la primera prueba real.
- ❓ El formato del cuerpo de error del canje (si el código viene en `error_code` o en `code`) no está en F4; `gotrue.ts` lee los dos. Cierra la primera prueba real.
- ❓ Si el 403 de un canje vencido pasa a 400 o 422, el Worker igual lo trata como "rechazado" o "vencido" según `error_code`: el front muestra el mismo estado de enlace vencido para los dos.
