# Meta OAuth: diálogo, canje y extensión del token

Fecha: 2026-12-08. Consultado en la documentación pública de Meta; no se llamó a la API.

## Fuentes

- Diálogo y canje de código: https://developers.facebook.com/docs/facebook-login/guides/advanced/manual-flow
- Token de larga duración: https://developers.facebook.com/docs/facebook-login/guides/access-tokens/get-long-lived

## Lo que dicen las fuentes

Versión de Graph API de los ejemplos: `v27.0`.

| Paso | Método y URL | Parámetros |
|---|---|---|
| Diálogo | `GET https://www.facebook.com/v27.0/dialog/oauth` | `client_id`, `redirect_uri` (registrada en el panel de la app), `state` (devuelto sin cambios), `scope` (opcional, lista separada por comas o espacios) |
| Código a token corto | `GET https://graph.facebook.com/v27.0/oauth/access_token` | `client_id`, `redirect_uri` (igual a la del diálogo), `client_secret`, `code`; solo desde el servidor |
| Token corto a larga duración | `GET https://graph.facebook.com/{version}/oauth/access_token` | `grant_type=fb_exchange_token`, `client_id`, `client_secret`, `fb_exchange_token` |

- Respuesta de ambos canjes: `access_token`, `token_type` (`bearer`), `expires_in` (segundos).
- Un token de larga duración dura unos 60 días.
- "You can not use an expired token to request a long-lived token": un token vencido obliga a repetir el login.

## Cómo lo usa el código

- `workers/meta/src/meta-api.ts` fija `GRAPH_VERSION = "v27.0"` y arma las dos URLs.
- El permiso pedido es `ads_read`.

## Abierto

- Abierto: las fuentes no dicen que `fb_exchange_token` aplicado a un token que ya es de larga duración devuelva uno nuevo con vencimiento extendido. `refreshIfDue` asume que sí (lo exige la spec 007). Si Meta devuelve el mismo vencimiento, la renovación no alarga nada y la marca `needs_reconnect` llega cuando el token venza. Cierra: la persona, con una prueba real en una cuenta de desarrollo.
- Abierto: la fuente del diálogo no lista los códigos de error del `redirect_uri` ni el parámetro `error` de la vuelta; el callback trata cualquier `error` como 400.
- Abierto: App Review para `ads_read` fuera de la cuenta propia (fuera de alcance de la spec 007).
