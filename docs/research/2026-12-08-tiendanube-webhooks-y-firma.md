# Tiendanube: webhooks de privacidad, firma e intercambio del código

Fecha: 2026-12-08. Fuentes públicas:

- https://tiendanube.github.io/api-documentation/resources/webhook
- https://tiendanube.github.io/api-documentation/authentication

## Webhooks de privacidad (obligatorios)

| Webhook | Campos del cuerpo |
|---|---|
| `store/redact` (tras la desinstalación) | `store_id` |
| `customers/redact` | `store_id`, `customer` (`id`, `email`, `phone`, `identification`), `orders_to_redact` (ids) |
| `customers/data_request` | `store_id`, `customer` (`id`, `email`, `phone`, `identification`), `orders_requested`, `checkouts_requested`, `drafts_orders_requested`, `data_request.id` |

## Firma

- Header: `x-linkedstore-hmac-sha256`.
- HMAC-SHA256 del cuerpo crudo de la request, con el secreto de la app como clave.
- Codificación del digest: la página no la declara; el ejemplo en PHP usa `hash_hmac('sha256', ...)`, cuya salida es hexadecimal en minúsculas. El código la trata como hexadecimal y compara en tiempo constante (`crypto.subtle.verify`).

## Respuesta esperada

- Cualquier 2XX dentro de 3 segundos confirma la recepción. Otra respuesta o ausencia de respuesta dispara reintentos (hasta 16 en 48 horas).
- La página no fija códigos específicos para los webhooks de privacidad.

## Intercambio del código

- `POST https://www.tiendanube.com/apps/authorize/token`, cuerpo JSON: `client_id`, `client_secret`, `grant_type: "authorization_code"`, `code` (vence a los 5 minutos).
- Respuesta: `access_token`, `user_id` (id de la tienda), `scope`, `token_type: "bearer"`.

## Abiertos

- Codificación exacta del digest (hexadecimal supuesto): la confirma la persona con un webhook real al registrar las URLs en el portal.
- No se verificó que el portal de partners envíe un `store_id` numérico o texto; el código lo normaliza con `String()`.
- Nombre de las rutas en el portal: las URLs finales las registra la persona; las rutas del Worker son las de la spec.
