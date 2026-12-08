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
