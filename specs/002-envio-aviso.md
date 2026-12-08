---
spec: 002
type: feature
status: aprobada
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

El agente escribe la sección en el formato exacto de `capabilities/README.md`: agrega la capacidad `alert-delivery` con requisitos, escenarios, `Evals:` y diagrama.

## Cierre

`status: implementada`, spec movida a `specs/done/`, `ARCHITECTURE.md` actualizado, trailer `Listo-para-merge: si`. La prueba real (con un bot de Telegram creado por la persona) no es un eval.
