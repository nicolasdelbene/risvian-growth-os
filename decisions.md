# risvian-growth-os — Decisiones

> Append-only: acá no se corrige nada. Cuatro campos por decisión — el formato está en
> `CLAUDE.md`.
>
> Nace sin entradas.

## 2026-12-08 · [datos] Un pedido de Tiendanube es `paid` solo si `payment_status` es `paid` y no está cancelado

**Qué se decide**: `status: "cancelled"` o `payment_status: "voided"` da `cancelled`; `payment_status: "paid"` da `paid`; cualquier otro estado da `pending`.
**Por qué**: la spec exige que los estados no cobrados no cuenten como `paid` y no fija el mapeo; este es el más conservador, así las ventas nunca se inflan.
**La invalidaría**: que la API de Tiendanube cobre un pedido con un `payment_status` distinto de `paid`.

## 2026-12-08 · [seguridad] La firma de los webhooks de Tiendanube se trata como HMAC-SHA256 hexadecimal sobre el cuerpo crudo

**Qué se decide**: `verifyHmac` compara el header `x-linkedstore-hmac-sha256` como digest hexadecimal de 64 caracteres y rechaza cualquier otro formato.
**Por qué**: la documentación pública declara algoritmo, header y cuerpo crudo, pero no la codificación; el ejemplo en PHP produce hexadecimal. Queda anotado como abierto en `docs/research/2026-12-08-tiendanube-webhooks-y-firma.md`.
**La invalidaría**: que un webhook real de Tiendanube llegue con la firma en base64 u otra codificación.
