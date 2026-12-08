# risvian-growth-os — Decisiones

> Append-only: acá no se corrige nada. Cuatro campos por decisión — el formato está en
> `CLAUDE.md`.
>
> Nace sin entradas.

## 2026-12-08 · [datos] Un pedido de Tiendanube es `paid` solo si `payment_status` es `paid` y no está cancelado

**Qué se decide**: `status: "cancelled"` o `payment_status: "voided"` da `cancelled`; `payment_status: "paid"` da `paid`; cualquier otro estado da `pending`.
**Por qué**: la spec exige que los estados no cobrados no cuenten como `paid` y no fija el mapeo; este es el más conservador, así las ventas nunca se inflan.
**La invalidaría**: que la API de Tiendanube cobre un pedido con un `payment_status` distinto de `paid`.

## 2026-12-08 · [envío] El store de enviados guarda el hash del texto, no el texto

**Qué se decide**: `fileStore` escribe en `data/sent.json` `{ "<día>": ["<sha256 del texto>"] }` y descarta los días anteriores.
**Por qué**: la spec exige idempotencia por texto y día sin fijar el formato; el hash evita guardar contenido de la marca en disco y el archivo no crece.
**La invalidaría**: necesitar auditar qué texto se envió cada día antes de que exista la base de datos.

## 2026-12-08 · [envío] La lógica de la corrida diaria vive en `src/delivery/daily.ts` y `scripts/run-daily.ts` solo la cablea

**Qué se decide**: `runDaily` recibe `fetch`, el cargador de datos, el store y el log por parámetro; el script le pasa los reales.
**Por qué**: el criterio "sin `--send` no llama a ningún canal" solo se puede probar sin red si la corrida es inyectable; el script no lo permite.
**La invalidaría**: que la corrida pase a un runtime que no sea un script de Node.

## 2026-12-08 · [meta] El `state` de OAuth es `<payload>.<HMAC-SHA256>` con marca, nonce y vencimiento de 10 minutos

**Qué se decide**: `signState` firma un payload JSON `{b, e, n}` en base64url con HMAC-SHA256; `verifyState` devuelve la marca o `null`, y `brand` debe cumplir `^[a-z0-9_-]{1,64}$`.
**Por qué**: la spec exige un `state` firmado y vencible sin fijar el formato; sin estado en servidor el Worker no necesita almacenamiento para validarlo y la marca viaja protegida.
**La invalidaría**: necesitar que el `state` sea de un solo uso (requeriría almacenamiento de nonces).

## 2026-12-08 · [meta] La renovación vuelve a llamar a `fb_exchange_token` con el token largo vigente

**Qué se decide**: `refreshIfDue` extiende con el mismo canje que usa el callback, sobre el token ya largo; si falla, marca `needsReconnect`.
**Por qué**: la spec exige renovar sin fijar el mecanismo y las fuentes de Meta no confirman que esto alargue un token ya largo (queda abierto en `docs/research/2026-12-08-meta-oauth.md`).
**La invalidaría**: una prueba real donde Meta devuelva el mismo vencimiento.
