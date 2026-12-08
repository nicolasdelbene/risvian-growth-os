---
spec: 015
type: feature
status: implementada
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

Ninguna. Ningún requisito de `data-core`, `daily-run`, `tiendanube-connection` ni `meta-connection` cambia de texto: el cifrado sigue siendo AES-GCM con el mismo formato guardado, y la clasificación del 190 y el rango de fechas no están enunciados en ningún requisito vigente. Sin bloques que aplicar.

## Cierre

`status: implementada`, spec en `specs/done/`, `ARCHITECTURE.md` actualizado, decisiones en `decisions.md`, trailer `Listo-para-merge: si`. Redesplegar los Workers lo hace la persona.

## Evidencia

Corrida de `evals/run.sh` en la rama: `81 pasan · 0 fallan` (antes de la spec: `75 pasan · 0 fallan`; los 75 chequeos previos siguen pasando sin tocarlos).

| Criterio | Chequeo | Resultado |
|---|---|---|
| 1 | `S015-C1`: tests de `src/` y `workers/` | PASS, 99 tests, 0 fallan |
| 2 | `S015-C2`: `src/connectors/http.test.ts` test `C2` (400 con 190 y subcódigos 458, 460, 463, 467 y ninguno: rechazada; 400 con 100, 400 sin cuerpo y 500 con 190: no) | PASS |
| 3 | `S015-C3`: `src/crypto/credentials.test.ts` test `C3` (3 fixtures generados con el código anterior de daily, tiendanube y meta) | PASS |
| 4 | `S015-C4`: búsqueda de `AES-GCM` y `subtle.encrypt/decrypt` fuera de `src/crypto/` en `src`, `workers`, `scripts`, `web` | PASS, sin coincidencias |
| 5 | `S015-C5`: `src/connectors/tiendanube.test.ts` test `C5` (fetch fake con `created_at_max=2026-01-03T23:59:59`; el pedido del 3 de enero a las 23:30 entra) | PASS |
| 6 | `S015-C6`: sin patrón `EAA...` ni valores de `.env` en los archivos versionados | PASS |

## Notas de implementación

- La spec nombra `isAuthRejected`; en el código ya se llamaba `isAuthError` y la usa `workers/daily/src/run.ts`. Se conservó el nombre y se exportó `isAuthRejected` como alias.
- El formato `<iv>.<cifrado>` de Meta se conserva: `encryptCredential(plain, key, "dotted")`. El descifrado detecta el formato por el punto.
- Abiertos (en `docs/research/2026-12-08-meta-error-190.md`): el estado HTTP con que Meta devuelve el 190 no está confirmado en la documentación; la zona horaria con que Tiendanube interpreta `T23:59:59` no está verificada.
- Los Workers desplegados no se tocaron; redesplegar lo hace la persona.
