---
spec: 007
type: feature
status: aprobada
agent: complete-spec
depends_on: 001
---

# 007 · Conexión de Meta por botón y renovación del token

## Objetivo

Que una marca conecte su cuenta publicitaria de Meta con un botón, y que el token de larga duración se renueve solo. Funciones puras sobre `Request`/`Response` para un Cloudflare Worker, con `fetch` y almacenamiento inyectados.

## Reglas

- Mismo patrón que `workers/tiendanube/` de la spec 004 si existe en tu árbol; si no, implementá `crypto` y `TokenStore` propios en `workers/meta/src/` con la misma interfaz (AES-GCM, `memoryStore`) para que luego se unifiquen.
- Flujo: `GET /oauth/meta/start?brand=…` redirige al diálogo de Meta con `state` firmado (HMAC) y permiso `ads_read`; `GET /oauth/meta/callback?code=…&state=…` valida `state`, canjea el código por token corto y lo extiende a larga duración, guarda cifrado y responde una página HTML breve en español.
- Renovación: `refreshIfDue(store, now, deps)` extiende los tokens que vencen en menos de 10 días y marca `needs_reconnect` si falla.
- Ningún secreto, token, código ni `state` válido aparece en respuestas, logs ni errores.
- Repo público: valores sintéticos.

## Alcance

`workers/meta/`: `src/oauth.ts`, `src/state.ts`, `src/refresh.ts`, `src/index.ts`, `src/crypto.ts`/`src/store.ts` si hace falta, `wrangler.toml` de ejemplo sin valores, y una nota en `docs/research/` con las URLs y la documentación fuente de Meta (diálogo OAuth, canje y extensión del token).

Fuera de alcance: despliegue, App Review de Meta, selección de varias cuentas publicitarias, base real.

## Criterios de aceptación

Cada uno tiene su chequeo en `evals/run.sh`.

1. Los tests de `workers/meta/` pasan con `node --experimental-strip-types --test`.
2. `/oauth/meta/start` redirige con `ads_read`, el `redirect_uri` esperado y un `state` verificable.
3. El callback con `state` alterado o vencido responde 400 y no llama a Meta.
4. El callback válido (fetch fake) guarda el token cifrado (el valor guardado no contiene el token en claro) y responde 200.
5. Falla del canje responde 502 sin filtrar detalle.
6. `refreshIfDue` renueva solo los que vencen en menos de 10 días y marca `needs_reconnect` ante falla.
7. Los valores de prueba no aparecen en ninguna respuesta ni error.
8. `wrangler.toml` existe y no contiene secretos.

## Capability changes

El agente escribe la sección en el formato exacto de `capabilities/README.md`: agrega la capacidad `meta-connection`.

## Cierre

`status: implementada`, spec en `specs/done/`, `ARCHITECTURE.md` actualizado, trailer `Listo-para-merge: si`. Desplegar y pasar la revisión de Meta lo hace la persona.
