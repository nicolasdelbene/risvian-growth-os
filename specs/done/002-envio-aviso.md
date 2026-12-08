---
spec: 002
type: feature
status: implementada
agent: complete-spec
depends_on: 001
---

# 002 · Envío del aviso diario

## Objetivo

El aviso diario de la spec 001 llega a una persona por Telegram, con email como respaldo. Sin base de datos ni IA. Se puede probar sin credenciales y sin red.

## Reglas

- Un solo contrato `Notifier`; Telegram y email lo implementan. Elegir canal es configuración, no código.
- `fetch` se inyecta: los tests usan un fake y no hacen red.
- Por defecto no envía: sin `--send` el script imprime el texto y el destino enmascarado. Enviar exige el flag explícito.
- Ningún token ni destino completo aparece en salida, logs ni errores.
- Si el canal principal falla y hay respaldo configurado, envía por el respaldo y deja constancia en la salida. Si fallan todos, sale con código distinto de 0.
- Sin hallazgos no se envía nada.
- Idempotencia del día: el mismo texto no se envía dos veces el mismo día. El estado vive en un archivo local `data/sent.json` (git-ignorado), con una interfaz `SentStore` que luego se reemplaza por la base de datos.
- El repo es público: tests y fixtures sintéticos.

## Alcance

- `src/delivery/notifier.ts`: `interface Notifier { name: string; send(text: string): Promise<void> }` y `deliver(text, notifiers, store, {today})` que aplica reintento por respaldo e idempotencia.
- `src/delivery/telegram.ts`: `telegramNotifier({token, chatId, fetch})`, POST a `https://api.telegram.org/bot<token>/sendMessage`; lanza error si la respuesta no es `ok`.
- `src/delivery/email.ts`: `emailNotifier({apiKey, from, to, fetch})` sobre la API HTTP de Resend (`https://api.resend.com/emails`).
- `src/delivery/store.ts`: `SentStore` y `fileStore(path)`.
- `scripts/run-daily.ts`: agrega `--send`; lee `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_TO`; arma la lista de canales con los que estén completos, Telegram primero.
- `.env.example`: agrega esas variables vacías.

Fuera de alcance: crear el bot, recibir mensajes, resumen semanal, varias marcas, base de datos.

## Criterios de aceptación

Cada uno tiene su chequeo en `evals/run.sh`.

1. Los tests de `src/delivery/` pasan con `node --experimental-strip-types --test`.
2. `telegramNotifier` hace el POST correcto (URL, `chat_id`, `text`) contra un fetch fake y lanza error ante `ok: false`.
3. `emailNotifier` hace el POST correcto (cabecera `Authorization`, `from`, `to`, `subject`, `text`) contra un fetch fake y lanza error ante respuesta no exitosa.
4. `deliver` usa el respaldo cuando el principal falla, y lanza error cuando fallan todos.
5. `deliver` no reenvía el mismo texto el mismo día y sí lo envía al día siguiente.
6. Sin `--send`, `run-daily.ts` no llama a ningún canal y la salida no contiene token ni destino completo.
7. Con texto `null` (sin alertas), `deliver` no envía y no escribe en el store.
8. Ningún token de ejemplo de los tests aparece en la salida de errores de los notifiers.
9. `data/` sigue en `.gitignore` y `.env.example` lista las 5 variables nuevas.

## Capability changes

### alert-delivery · ADDED
Purpose: Entregar el texto de la alerta diaria por Telegram, con email como respaldo, sin reenviar el mismo texto el mismo día y sin exponer secretos.

#### Requirement: Telegram envía el texto con el POST de sendMessage
`telegramNotifier` SHALL hacer un POST a `https://api.telegram.org/bot<token>/sendMessage` con `chat_id` y `text`, y SHALL lanzar error si la respuesta no es `ok`.
Evals: S002-C1, S002-C2

##### Scenario: Respuesta con ok falso
- WHEN el fetch responde `{ "ok": false }`
- THEN `send` lanza error

#### Requirement: Email envía el texto por la API HTTP de Resend
`emailNotifier` SHALL hacer un POST a `https://api.resend.com/emails` con cabecera `Authorization`, `from`, `to`, `subject` y `text`, y SHALL lanzar error si la respuesta no es exitosa.
Evals: S002-C3

##### Scenario: Respuesta no exitosa
- WHEN el fetch responde con estado 403
- THEN `send` lanza error

#### Requirement: El envío cae al respaldo y falla solo si fallan todos los canales
`deliver` SHALL enviar por el siguiente canal cuando el anterior falla, SHALL registrar qué canales fallaron en su resultado y SHALL lanzar error cuando fallan todos.
Evals: S002-C4

##### Scenario: Falla el principal
- WHEN Telegram falla y email responde
- THEN el aviso sale por email AND el resultado lista `telegram` como fallido

#### Requirement: El mismo texto no se envía dos veces el mismo día
`deliver` SHALL omitir un texto ya enviado el mismo día y SHALL enviarlo de nuevo al día siguiente.
Evals: S002-C5

##### Scenario: Dos corridas el mismo día
- WHEN `deliver` recibe el mismo texto dos veces con la misma fecha
- THEN el canal recibe un solo envío

#### Requirement: Sin hallazgos no se envía ni se escribe estado
`deliver` SHALL no enviar y SHALL no escribir en el store cuando el texto es `null`.
Evals: S002-C7

##### Scenario: Texto nulo
- WHEN `deliver` recibe `null`
- THEN ningún canal envía AND el store no recibe escrituras

#### Requirement: Sin --send la corrida diaria no envía y enmascara el destino
`scripts/run-daily.ts` SHALL imprimir el texto y el destino enmascarado sin llamar a ningún canal cuando no recibe `--send`, y SHALL no imprimir tokens ni destinos completos.
Evals: S002-C6

##### Scenario: Corrida sin flag
- WHEN la corrida se ejecuta sin `--send` con Telegram y email configurados
- THEN el fetch de los canales no se llama AND la salida no contiene el token ni el destino completo

#### Requirement: Los errores de los canales no filtran secretos
Los notifiers SHALL lanzar errores cuyo mensaje y traza no contienen el token, la clave ni el destino, aunque el error de red o la respuesta los contengan.
Evals: S002-C8

##### Scenario: Fallo de red con la URL en el error
- WHEN el fetch lanza un error que incluye el token
- THEN el error del notifier no contiene el token

### alert-delivery · DIAGRAM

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

## Cierre

`status: implementada`, spec movida a `specs/done/`, `ARCHITECTURE.md` actualizado, trailer `Listo-para-merge: si`. La prueba real (con un bot de Telegram creado por la persona) no es un eval.

## Evidencia

Salida de `evals/run.sh` (2026-12-08), resumida a una línea por chequeo:

```
PASS S001-C1..C9   (sin regresión; C1 ahora corre 29 tests)
PASS S002-C1  tests 16, pass 16, fail 0 (src/delivery/*.test.ts)
PASS S002-C2  telegram.test.ts: pass 2
PASS S002-C3  email.test.ts: pass 2
PASS S002-C4  notifier.test.ts [respaldo|fallan todos]: pass 2
PASS S002-C5  notifier.test.ts [no reenvía]: pass 1
PASS S002-C6  daily.test.ts [sin --send]: pass 1
PASS S002-C7  notifier.test.ts [texto null]: pass 1
PASS S002-C8  secrets.test.ts: pass 3
PASS S002-C9  data/ ignorado y 5 variables en .env.example
18 pasan · 0 fallan
```

También verde, sobre una copia del repo: `scripts/apply-capability-changes.sh` (idempotente) y `scripts/check-capability-diagrams.sh`. La prueba real con un bot de Telegram no es un eval y queda pendiente de la persona.
