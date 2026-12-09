# Daily run

```mermaid
flowchart TD
  EV[evento programado] --> PJ{pickJob: event.cron}
  PJ -- semanal --> WK[runWeeklyForAllBrands, capacidad weekly-report]
  PJ -- otro --> NADA[log, no corre nada]
  PJ -- diario --> LB[marcas activas]
  LB --> CRED{credenciales completas y descifradas?}
  CRED -- no --> ERR[sync_runs error, sigue la próxima marca]
  CRED -- si --> SY[syncBrand: Tiendanube y Meta]
  SY --> AU{401 o 403?}
  AU -- si --> NR[credencial needs_reconnect]
  NR --> RC[aviso de reconexion, una vez por dia]
  RC --> MT
  AU -- no --> MT{Meta leido hoy?}
  MT -- no --> FIN[sin deteccion]
  MT -- si --> DT[detect sobre dias completos]
  DT --> TX{hay alerta?}
  TX -- no --> FIN
  TX -- si --> SV[alerts: una fila por dia]
  SV --> DL[deliver con sent_alerts]
  DL --> AG[agentes: ventana de 30 dias hasta ayer]
  FIN --> AG
  AG --> ADS{Meta leido hoy?}
  ADS -- si --> AA[Analista de Ads, aislado]
  AG --> STO{Tiendanube leido hoy?}
  STO -- si --> SA[Analista de tienda, aislado]
  AA --> NRP[sin las decididas en los ultimos 14 dias]
  SA --> NRP
  NRP --> REC[saveRecommendations: proposed, idempotente]
```

## Purpose
Correr cada día, para cada marca activa, la sincronización, la detección de gasto sin compras y el aviso, con cada marca aislada, sin reenviar en el mismo día y sin exponer secretos.

## Requirements

### Requirement: Las credenciales se guardan cifradas con AES-GCM
`encryptCredential` SHALL devolver un valor que no contiene el secreto en claro, `decryptCredential` SHALL recuperar el original con la misma clave y SHALL lanzar error con otra clave.
Evals: S009-C1, S009-C2

#### Scenario: Otra clave
- WHEN se descifra con una clave distinta a la del cifrado
- THEN `decryptCredential` lanza error AND el mensaje no contiene el secreto

### Requirement: Una marca que falla no frena a las demás
`runAllBrands` SHALL correr cada marca activa por separado, SHALL dejar `ok` en `sync_runs` a las que leen bien y `error` a la que falla, sea por un conector o por credenciales faltantes.
Evals: S009-C3

#### Scenario: Tres marcas, una con Meta caído
- WHEN Meta responde 500 para una de tres marcas
- THEN las otras dos quedan `ok` con sus filas guardadas AND la fallida queda `error` en `sync_runs`

### Requirement: La alerta se guarda y se envía una sola vez por día
`runAllBrands` SHALL guardar la alerta detectada en `alerts` con una fila por marca, tipo y día, y SHALL enviarla una vez por día según `sent_alerts`; al día siguiente con el mismo texto SHALL enviarla de nuevo.
Evals: S009-C4

#### Scenario: Dos corridas el mismo día
- WHEN el proceso corre dos veces el mismo día con la misma alerta
- THEN el canal recibe un solo envío AND no cambian las filas de `alerts`, `orders`, `ad_days` ni `sent_alerts`

#### Scenario: Día siguiente
- WHEN el proceso corre al día siguiente con la misma alerta
- THEN el aviso se envía otra vez

### Requirement: Sin alertas no se envía nada
`runAllBrands` SHALL no llamar a ningún canal ni escribir en `alerts` ni en `sent_alerts` cuando la detección no encuentra nada.
Evals: S009-C5

#### Scenario: Campañas con compras
- WHEN todas las campañas tienen compras
- THEN ningún canal recibe envíos

### Requirement: Una credencial rechazada pide reconexión una vez por día
`runAllBrands` SHALL marcar `needs_reconnect` la credencial cuya fuente responde 401 o 403, SHALL enviar un único aviso de reconexión por marca y día, y SHALL volver la credencial a `ok` cuando la fuente vuelve a leer bien.
Evals: S009-C6

#### Scenario: Meta responde 401
- WHEN Meta responde 401 en dos corridas del mismo día
- THEN la credencial de Meta queda `needs_reconnect` AND se envía un solo aviso de reconexión

### Requirement: Ningún secreto aparece en la salida
`runAllBrands` SHALL producir logs, resultados, errores y filas de `sync_runs` y `alerts` sin tokens, claves ni destinos, aunque los errores de red o las respuestas los contengan.
Evals: S009-C7

#### Scenario: Fallas que arrastran el token
- WHEN un conector falla con el token en el mensaje y los canales fallan con la clave en el mensaje
- THEN ni los logs ni los resultados contienen esos valores

### Requirement: La migración separa credenciales del rol de marca
`db/migrations/0002_credentials_and_sent.sql` SHALL crear `brand_credentials` y `sent_alerts` con `brand_id` y RLS habilitado, SHALL dar a `sent_alerts` una política por marca y SHALL dejar `brand_credentials` sin política.
Evals: S009-C8

#### Scenario: Lectura con el rol de marca
- WHEN el rol de una marca consulta `brand_credentials`
- THEN RLS sin política no devuelve filas

### Requirement: El Worker declara el cron sin secretos
`workers/daily/wrangler.toml` SHALL declarar `crons = ["0 11 * * *", "0 11 * * MON"]` y SHALL nombrar los secretos solo en comentarios, sin valores.
Evals: S009-C9, S013-C7

#### Scenario: Lectura del archivo
- WHEN se revisa `wrangler.toml`
- THEN el cron diario y el semanal están declarados AND ninguna variable trae valor

### Requirement: El evento programado elige la corrida por su cron
`pickJob` SHALL devolver `daily` para `0 11 * * *`, `weekly` para `0 11 * * MON` y nada para cualquier otra expresión, y `runScheduled` SHALL correr solo la corrida elegida.
Evals: S013-C7

#### Scenario: Lunes a las 11:00 UTC
- WHEN llegan los dos eventos del lunes, uno con cada cron
- THEN el diario corre `runAllBrands` AND el semanal corre `runWeeklyForAllBrands` AND un cron desconocido solo deja una línea en el log

### Requirement: Los dos agentes proponen después del aviso y uno que falla no frena al otro
Para cada marca activa, después del aviso, el proceso diario SHALL correr el Analista de Ads (si Meta se leyó en la corrida) y el Analista de tienda (si Tiendanube se leyó) sobre los 30 días completos hasta el día anterior, y SHALL guardar sus recomendaciones `proposed` con `saveRecommendations`; si un agente falla, SHALL guardar las del otro, SHALL enviar el aviso igual y SHALL registrar el error sin datos sensibles.
Evals: S020-C1

#### Scenario: Las dos fuentes leídas
- WHEN corre el proceso diario de una marca con una campaña que gasta sin comprar y pedidos pendientes viejos
- THEN hay recomendaciones `proposed` de `ads-analyst` y de `store-analyst` con la ventana de 30 días hasta ayer AND el aviso se envió

#### Scenario: El Analista de Ads falla
- WHEN el Analista de Ads lanza un error que menciona el token de Meta
- THEN se guardan las del Analista de tienda AND el aviso se envía AND el resultado dice `error` para Ads AND ni el resultado ni el log contienen el token

### Requirement: Correr dos veces el mismo día no duplica recomendaciones
Una segunda corrida del mismo día SHALL no agregar recomendaciones ni cambiar el estado de las ya guardadas.
Evals: S020-C2

#### Scenario: Segunda corrida con una aprobada
- WHEN se aprueba una recomendación y el proceso diario vuelve a correr el mismo día
- THEN la cantidad y los ids de las recomendaciones son los mismos AND la aprobada sigue `approved`

### Requirement: No vuelve a proponer lo que una persona decidió en los últimos 14 días
El paso de agentes SHALL no guardar una recomendación cuya (regla, sujeto) fue aprobada o rechazada en los últimos `RECENT_DECISION_DAYS = 14` días contados desde `decidedAt` (o `createdAt` si falta), y SHALL volver a proponerla desde el día 14 después de la decisión.
Evals: S021-C11

#### Scenario: Decidida ayer
- WHEN se aprueba una recomendación y el paso corre al día siguiente con la ventana corrida
- THEN no hay una fila nueva `proposed` para esa (regla, sujeto) AND las no decididas se proponen igual

#### Scenario: Pasados 14 días
- WHEN el paso corre 14 días después de la decisión
- THEN se guarda una fila nueva `proposed` para esa (regla, sujeto) AND la decidida conserva su estado
