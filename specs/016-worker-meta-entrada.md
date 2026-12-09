---
spec: 016
type: feature
status: aprobada
agent: complete-spec
depends_on: 007, 012, 015
---

# 016 · Punto de entrada del Worker de Meta y token persistente

## Objetivo

Que `workers/meta` se pueda desplegar y funcione de punta a punta: sirve `/oauth/meta/start` y `/oauth/meta/callback`, guarda el token de larga duración cifrado en la base (no en memoria) y el cron renueva los que vencen. Hoy el módulo no tiene `export default`, así que `wrangler deploy` no sirve nada.

## Reglas

- `export default { fetch, scheduled }` en `workers/meta/src/index.ts`, sin dependencias nuevas. `fetch`, reloj y almacenamiento se inyectan; los tests no usan red.
- El `TokenStore` pasa a guardar en `brand_credentials` (tabla de la migración 0002; `source = 'meta'`) con el cifrado común `src/crypto/credentials.ts` (formato punteado ya soportado). Mismo formato que lee el proceso diario: el token guardado por el botón lo puede leer `workers/daily` sin cambios.
- La renovación del cron (`refreshIfDue`) marca `status = 'needs_reconnect'` en `brand_credentials` ante falla, y `ok` al renovar.
- Variables: no se renombran las ya definidas en `workers/meta/wrangler.toml`; sumar solo lo necesario (`SUPABASE_URL`, `SUPABASE_SERVICE_KEY`). Sin secretos en el repo.
- Ningún secreto, token, código ni `state` válido aparece en respuestas, logs ni errores.
- Repo público: valores sintéticos.

## Alcance

- `workers/meta/src/index.ts` (router y `scheduled`), `src/store-supabase.ts` (PostgREST con `fetch` inyectado, sin librería), pruebas nuevas en archivos propios (no cambiar los conteos exactos de los chequeos existentes).
- `workers/meta/wrangler.toml`: rutas y cron coherentes con `docs/deploy.md`; actualizar el manual `docs/deploy.md` y `docs/deploy-checklist.md` en lo que cambie (`/health` incluido).
- Se agrega `GET /health` sin datos sensibles.

Fuera de alcance: desplegar, revisión de la app de Meta, varias cuentas publicitarias por marca.

## Criterios de aceptación

Cada uno tiene su chequeo en `evals/run.sh`.

1. Los tests nuevos de `workers/meta/` pasan y los existentes siguen pasando sin tocarlos.
2. `export default` expone `fetch` y `scheduled`; `GET /health` responde 200 sin datos sensibles; una ruta desconocida, 404.
3. `/oauth/meta/start` → callback válido (fetch fake) guarda una fila en `brand_credentials` cifrada: el valor guardado no contiene el token en claro y `workers/daily` lo descifra con la misma clave (test cruzado).
4. Callback con `state` inválido: 400 sin llamar a Meta ni a la base.
5. `scheduled` renueva los tokens que vencen en menos de 10 días y marca `needs_reconnect` ante falla (spy sobre las peticiones).
6. Los errores de la base y de Meta no filtran claves ni tokens (los valores de prueba no aparecen en respuestas ni logs).
7. `wrangler.toml` sigue sin secretos y el manual de despliegue menciona los secretos nuevos (chequeo del tipo de S012-C5).

## Capability changes

Modifica `meta-connection` (formato exacto de `capabilities/README.md`).

## Cierre

`status: implementada`, spec en `specs/done/`, `ARCHITECTURE.md` actualizado, decisiones en `decisions.md`, trailer `Listo-para-merge: si`.
