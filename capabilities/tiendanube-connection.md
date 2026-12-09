# Tiendanube connection

```mermaid
flowchart TD
  S[GET start con brand] --> SS[state firmado con el secreto de la app, vence en 10 minutos]
  SS --> DLG[dialogo de autorizacion de Tiendanube]
  A[callback con code y state] --> VS{verifyState}
  VS -- invalido o vencido --> R400[400 sin llamar a Tiendanube ni a la base]
  VS -- valido --> B[intercambio del code por token]
  B --> C[encrypt AES-GCM]
  C --> D[TokenStore en brand_credentials]
  W[webhook firmado] --> V{verifyHmac}
  V -- invalida --> R401[401]
  V -- store-redact --> E[borra la fila de la tienda]
  V -- customers --> R200[200 sin datos personales]
  H[GET health] --> R200H[200 ok]
```

## Purpose
Conectar una tienda de Tiendanube con un botón (guardando su token cifrado) y atender los webhooks de privacidad que exige la plataforma.

## Requirements

### Requirement: Cifra y descifra con AES-GCM
`encrypt` y `decrypt` SHALL hacer ida y vuelta con la misma clave y `decrypt` SHALL fallar con otra clave.
Evals: S004-C2

#### Scenario: Otra clave
- WHEN se descifra un dato con una clave distinta de la usada para cifrar
- THEN `decrypt` rechaza

### Requirement: Verifica la firma HMAC-SHA256
`verifyHmac` SHALL aceptar la firma correcta del cuerpo y SHALL rechazar una firma alterada, vacía o de otro cuerpo.
Evals: S004-C3

#### Scenario: Firma alterada
- WHEN se cambia un carácter de la firma
- THEN `verifyHmac` devuelve `false`

### Requirement: El callback guarda el token cifrado
`handleCallback` SHALL validar el `state`, intercambiar el código por el token, guardarlo cifrado en `brand_credentials` para la marca del `state` (`source = 'tiendanube'`, `store_or_account_id` = id de la tienda) y responder 200 con una página en español.
Evals: S004-C4, S017-C3

#### Scenario: Código válido
- WHEN llega `GET /oauth/tiendanube/callback?code=abc&state=<válido>` y el intercambio responde un token
- THEN responde 200 AND la fila guardada no contiene el token en claro AND `workers/daily` la descifra

### Requirement: El callback rechaza lo inválido sin filtrar detalle
`handleCallback` SHALL responder 400 sin `code` o con `state` ausente, alterado, vencido o de otra firma, sin llamar a Tiendanube ni a la base, y 502 si el intercambio falla, sin incluir el detalle del error.
Evals: S004-C5, S017-C4

#### Scenario: Falla del intercambio
- WHEN el intercambio lanza un error con texto interno
- THEN responde 502 AND el cuerpo no contiene ese texto

#### Scenario: State vencido
- WHEN llega el callback con un `state` de hace 11 minutos
- THEN responde 400 AND no hubo llamadas a Tiendanube ni a la base

### Requirement: store-redact borra el token solo con firma válida
`POST /webhooks/tiendanube/store-redact` SHALL borrar de `brand_credentials` la fila cuya `store_or_account_id` coincide con la tienda, sea cual sea el orden de llegada respecto de otros eventos, y SHALL responder 401 sin tocar la base con firma inválida.
Evals: S004-C6, S017-C5

#### Scenario: Firma inválida
- WHEN llega `store-redact` con firma inválida
- THEN responde 401 AND la fila sigue guardada

#### Scenario: Evento desordenado
- WHEN llega un `store-redact` de una tienda que no está guardada y después el de una que sí
- THEN el primero responde 200 sin borrar nada AND el segundo borra solo la fila de esa tienda

### Requirement: Los webhooks de clientes solo confirman recepción
`customers-redact` y `customers-data-request` SHALL responder 200 sin datos personales con firma válida y 401 con firma inválida, sin guardar datos personales.
Evals: S004-C7, S017-C6

#### Scenario: Firma válida
- WHEN llega `customers-data-request` con firma válida
- THEN responde 200 AND el cuerpo no contiene datos del cliente

### Requirement: Ningún secreto sale en respuestas ni errores
Las respuestas, los logs y los errores SHALL no contener el token, el secreto de la app, la clave de cifrado, la clave de servicio ni un `state` válido; el `state` solo viaja en el `location` de `start`.
Evals: S004-C8, S017-C7

#### Scenario: Falla con valores sensibles en el error
- WHEN el intercambio o la base fallan con un error que menciona el token y los secretos
- THEN ninguna respuesta ni log contiene esos valores

### Requirement: El Worker expone fetch y un health sin datos sensibles
El `export default` SHALL exponer `fetch`; `GET /health` SHALL responder 200 `{"ok":true}` sin datos sensibles y una ruta desconocida SHALL responder 404.
Evals: S017-C2

#### Scenario: Health y ruta desconocida
- WHEN llega `GET /health` y después `GET /otra`
- THEN el primero responde 200 con `{"ok":true}` AND el segundo responde 404

### Requirement: start redirige con un state firmado que lleva la marca
`GET /oauth/tiendanube/start?brand=<uuid>` SHALL redirigir (302) al diálogo de autorización de Tiendanube con un `state` firmado con el secreto de la app que vence a los 10 minutos y lleva la marca, y SHALL responder 400 si `brand` falta o no es un uuid.
Evals: S017-C3

#### Scenario: Marca válida
- WHEN llega `GET /oauth/tiendanube/start?brand=<uuid>`
- THEN responde 302 a `www.tiendanube.com/apps/<id de la app>/authorize` con un `state` que `verifyState` acepta
