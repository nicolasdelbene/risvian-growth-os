# Alert delivery

```mermaid
flowchart TD
  T[texto de la alerta] --> D{hay texto?}
  D -- no --> N[no se envia nada]
  D -- si --> S{ya enviado hoy?}
  S -- si --> N
  S -- no --> TG[telegramNotifier]
  TG -- falla --> EM[emailNotifier]
  TG -- ok --> ST[SentStore: marca enviado]
  EM -- ok --> ST
  EM -- falla --> ER[error, salida distinta de 0]
```

## Purpose
Entregar el texto de la alerta diaria por Telegram, con email como respaldo, sin reenviar el mismo texto el mismo día y sin exponer secretos.

## Requirements

### Requirement: Telegram envía el texto con el POST de sendMessage
`telegramNotifier` SHALL hacer un POST a `https://api.telegram.org/bot<token>/sendMessage` con `chat_id` y `text`, y SHALL lanzar error si la respuesta no es `ok`.
Evals: S002-C1, S002-C2

#### Scenario: Respuesta con ok falso
- WHEN el fetch responde `{ "ok": false }`
- THEN `send` lanza error

### Requirement: Email envía el texto por la API HTTP de Resend
`emailNotifier` SHALL hacer un POST a `https://api.resend.com/emails` con cabecera `Authorization`, `from`, `to`, `subject` y `text`, y SHALL lanzar error si la respuesta no es exitosa.
Evals: S002-C3

#### Scenario: Respuesta no exitosa
- WHEN el fetch responde con estado 403
- THEN `send` lanza error

### Requirement: El envío cae al respaldo y falla solo si fallan todos los canales
`deliver` SHALL enviar por el siguiente canal cuando el anterior falla, SHALL registrar qué canales fallaron en su resultado y SHALL lanzar error cuando fallan todos.
Evals: S002-C4

#### Scenario: Falla el principal
- WHEN Telegram falla y email responde
- THEN el aviso sale por email AND el resultado lista `telegram` como fallido

### Requirement: El mismo texto no se envía dos veces el mismo día
`deliver` SHALL omitir un texto ya enviado el mismo día y SHALL enviarlo de nuevo al día siguiente.
Evals: S002-C5

#### Scenario: Dos corridas el mismo día
- WHEN `deliver` recibe el mismo texto dos veces con la misma fecha
- THEN el canal recibe un solo envío

### Requirement: Sin hallazgos no se envía ni se escribe estado
`deliver` SHALL no enviar y SHALL no escribir en el store cuando el texto es `null`.
Evals: S002-C7

#### Scenario: Texto nulo
- WHEN `deliver` recibe `null`
- THEN ningún canal envía AND el store no recibe escrituras

### Requirement: Sin --send la corrida diaria no envía y enmascara el destino
`scripts/run-daily.ts` SHALL imprimir el texto y el destino enmascarado sin llamar a ningún canal cuando no recibe `--send`, y SHALL no imprimir tokens ni destinos completos.
Evals: S002-C6

#### Scenario: Corrida sin flag
- WHEN la corrida se ejecuta sin `--send` con Telegram y email configurados
- THEN el fetch de los canales no se llama AND la salida no contiene el token ni el destino completo

### Requirement: Los errores de los canales no filtran secretos
Los notifiers SHALL lanzar errores cuyo mensaje y traza no contienen el token, la clave ni el destino, aunque el error de red o la respuesta los contengan.
Evals: S002-C8

#### Scenario: Fallo de red con la URL en el error
- WHEN el fetch lanza un error que incluye el token
- THEN el error del notifier no contiene el token
