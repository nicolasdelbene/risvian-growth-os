# Tiendanube connection

```mermaid
flowchart TD
  A[callback con code] --> B[intercambio del code por token]
  B --> C[encrypt AES-GCM]
  C --> D[TokenStore]
  W[webhook firmado] --> V{verifyHmac}
  V -- invalida --> R401[401]
  V -- store-redact --> E[borra token del TokenStore]
  V -- customers --> R200[200 sin datos personales]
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
`handleCallback` SHALL intercambiar el código por el token, guardarlo cifrado y responder 200 con una página en español.
Evals: S004-C4

#### Scenario: Código válido
- WHEN llega `GET /oauth/tiendanube/callback?code=abc` y el intercambio responde un token
- THEN responde 200 AND el valor guardado no contiene el token en claro

### Requirement: El callback rechaza lo inválido sin filtrar detalle
`handleCallback` SHALL responder 400 sin `code` y 502 si el intercambio falla, sin incluir el detalle del error.
Evals: S004-C5

#### Scenario: Falla del intercambio
- WHEN el intercambio lanza un error con texto interno
- THEN responde 502 AND el cuerpo no contiene ese texto

### Requirement: store-redact borra el token solo con firma válida
`POST /webhooks/tiendanube/store-redact` SHALL borrar el token de la tienda con firma válida y SHALL responder 401 sin tocar el almacenamiento con firma inválida.
Evals: S004-C6

#### Scenario: Firma inválida
- WHEN llega `store-redact` con firma inválida
- THEN responde 401 AND el token sigue guardado

### Requirement: Los webhooks de clientes solo confirman recepción
`customers-redact` y `customers-data-request` SHALL responder 200 sin datos personales con firma válida y 401 con firma inválida.
Evals: S004-C7

#### Scenario: Firma válida
- WHEN llega `customers-data-request` con firma válida
- THEN responde 200 AND el cuerpo no contiene datos del cliente

### Requirement: Ningún secreto sale en respuestas ni errores
Las respuestas y los errores SHALL no contener el token, el secreto de la app ni la clave de cifrado.
Evals: S004-C8

#### Scenario: Falla con valores sensibles en el error
- WHEN el intercambio falla con un error que menciona el token y el secreto
- THEN ninguna respuesta contiene esos valores
