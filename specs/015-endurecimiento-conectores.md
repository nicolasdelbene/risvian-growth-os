---
spec: 015
type: feature
status: aprobada
agent: complete-spec
depends_on: 004, 007, 009
---

# 015 · Endurecimiento de conectores

## Objetivo

Cerrar tres abiertos de las specs 004, 007 y 009 sin cambiar nada de lo desplegado: clasificar bien el token vencido de Meta, unificar el cifrado de credenciales en un solo módulo y corregir el rango de fechas de los pedidos.

## Reglas

- No se renombran variables de entorno ni secretos ya cargados en Cloudflare (`CRED_ENC_KEY`, `TOKEN_ENC_KEY`, `TOKEN_KEY`): el módulo común las recibe por parámetro. No se cambia el formato del cifrado guardado: el descifrado de lo que ya está en la base sigue funcionando (test con un valor cifrado por la versión anterior).
- Cero cambios de comportamiento visible salvo los tres puntos del alcance. Los evals existentes pasan sin modificar.
- Repo público: valores sintéticos.

## Alcance

1. Meta devuelve 400 con `error.code = 190` (y subcódigos de token vencido o revocado) cuando el token venció: `HttpError` lo expone y `isAuthRejected` lo clasifica como credencial rechazada, igual que 401/403. Se documenta la fuente en `docs/research/`; lo que no se pueda confirmar queda declarado abierto.
2. Un módulo `src/crypto/credentials.ts` único (AES-GCM, Web Crypto) usado por `workers/daily`, `workers/tiendanube` y `workers/meta`; se eliminan las copias, con sus tests migrados.
3. `fetchOrders` pasa `created_at_max` con la hora final del día (`T23:59:59`) para no perder pedidos del último día; test con un fetch fake que verifica los parámetros y con un pedido en el último día.

Fuera de alcance: rotación de claves, cambio de algoritmo, nuevas variables.

## Criterios de aceptación

Cada uno tiene su chequeo en `evals/run.sh`.

1. Los tests existentes y los nuevos pasan sin tocar los chequeos previos.
2. Una respuesta 400 con código 190 se clasifica como credencial rechazada; un 400 sin ese código, no.
3. Un valor cifrado por la versión anterior de cada Worker se descifra con el módulo común (3 fixtures sintéticos).
4. No quedan implementaciones duplicadas de cifrado AES-GCM fuera de `src/crypto/` (eval de búsqueda).
5. `fetchOrders` incluye en el rango un pedido del último día (caso sintético) y arma `created_at_max` con hora final.
6. Ningún archivo versionado contiene valores de `.env`.

## Capability changes

Modifica `data-core`, `daily-run`, `tiendanube-connection` y `meta-connection` solo si cambia un requisito; si no, sin cambios de capacidades.

## Cierre

`status: implementada`, spec en `specs/done/`, `ARCHITECTURE.md` actualizado, decisiones en `decisions.md`, trailer `Listo-para-merge: si`. Redesplegar los Workers lo hace la persona.
