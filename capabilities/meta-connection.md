# Meta connection

```mermaid
flowchart TD
  U[botón conectar] --> S[start]
  S --> D[diálogo OAuth de Meta]
  D --> C[callback]
  C --> V{state válido?}
  V -- no --> E400[400]
  V -- si --> X[canje y extensión del token]
  X -- falla --> E502[502]
  X -- ok --> ST[token cifrado en TokenStore]
  R[refreshIfDue] --> ST
  R -- falla --> NR[needs_reconnect]
```

## Purpose
Conectar la cuenta publicitaria de Meta de una marca con un botón y mantener vigente su token de larga duración.

## Requirements

### Requirement: Start redirige al diálogo de Meta con ads_read y un state firmado
`GET /oauth/meta/start` SHALL redirigir al diálogo OAuth de Meta con el permiso `ads_read`, el `redirect_uri` configurado y un `state` firmado con HMAC que vence a los 10 minutos.
Evals: S007-C2

#### Scenario: Marca válida
- WHEN se pide `/oauth/meta/start?brand=nikita`
- THEN la respuesta es 302 AND el `Location` lleva `scope=ads_read`, el `redirect_uri` esperado y un `state` que el callback acepta

### Requirement: El callback rechaza un state alterado o vencido sin llamar a Meta
`GET /oauth/meta/callback` SHALL responder 400 y SHALL NOT llamar a Meta cuando el `state` está alterado, vencido o ausente.
Evals: S007-C3

#### Scenario: State alterado
- WHEN el callback recibe un `state` con la firma modificada
- THEN responde 400 AND no se hizo ninguna llamada a Meta

### Requirement: El callback válido guarda el token cifrado
`GET /oauth/meta/callback` SHALL canjear el código por un token corto, extenderlo a larga duración, guardarlo cifrado con AES-GCM y responder 200 con una página HTML en español.
Evals: S007-C4

#### Scenario: Conexión exitosa
- WHEN el callback recibe un código y un `state` válidos
- THEN responde 200 AND el valor guardado no contiene el token en claro AND descifrado da el token de larga duración

### Requirement: Una falla del canje responde 502 sin detalle
El callback SHALL responder 502 con un mensaje genérico cuando falla el canje o la extensión, y SHALL NOT guardar nada.
Evals: S007-C5

#### Scenario: Meta rechaza el código
- WHEN Meta responde con error al canje
- THEN responde 502 AND el cuerpo no contiene el secreto de la app ni el código

### Requirement: refreshIfDue renueva solo los tokens por vencer y marca los que fallan
`refreshIfDue` SHALL extender solo los tokens que vencen en menos de 10 días y SHALL marcar `needsReconnect` los que fallan.
Evals: S007-C6

#### Scenario: Un token por vencer y uno lejano
- WHEN `refreshIfDue` corre con un token que vence en 9 días y otro en 11
- THEN solo el primero se renueva

#### Scenario: Falla la extensión
- WHEN Meta rechaza la extensión
- THEN el registro queda con `needsReconnect` verdadero

### Requirement: Ningún secreto ni token aparece en respuestas, logs ni errores
Las respuestas, los errores y los logs SHALL NOT contener el secreto de la app, el secreto del `state`, la clave de cifrado, el código ni los tokens.
Evals: S007-C7

#### Scenario: Camino exitoso y caminos de error
- WHEN se recorren el callback exitoso, el 502, el 400 y un almacenamiento que falla
- THEN ninguna respuesta ni log contiene un valor sensible
