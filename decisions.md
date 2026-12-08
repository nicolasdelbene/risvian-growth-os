# risvian-growth-os — Decisiones

> Append-only: acá no se corrige nada. Cuatro campos por decisión — el formato está en
> `CLAUDE.md`.
>
> Nace sin entradas.

## 2026-12-08 · [datos] Un pedido de Tiendanube es `paid` solo si `payment_status` es `paid` y no está cancelado

**Qué se decide**: `status: "cancelled"` o `payment_status: "voided"` da `cancelled`; `payment_status: "paid"` da `paid`; cualquier otro estado da `pending`.
**Por qué**: la spec exige que los estados no cobrados no cuenten como `paid` y no fija el mapeo; este es el más conservador, así las ventas nunca se inflan.
**La invalidaría**: que la API de Tiendanube cobre un pedido con un `payment_status` distinto de `paid`.

## 2026-12-08 · [panel] Los estados de alerta y severidad se distinguen por forma y contraste, no por color nuevo

**Qué se decide**: severidad alta = chip tinta con texto papel; media = chip señal con texto tinta; baja = chip con borde. Variación a favor = señal; en contra = borde tinta con flecha. No se agrega ningún color fuera de `docs/design-system.md`.
**Por qué**: el design system declara abierto el color de estados (éxito, alerta, error) y la spec prohíbe hexadecimales fuera de los tokens; la señal como fondo con texto tinta y el contraste tinta/papel alcanzan, y cada estado además lleva texto o flecha, nunca solo color.
**La invalidaría**: que el design system defina colores de estado.

## 2026-12-08 · [evals] `S001-C1` corre solo los tests de `src/`

**Qué se decide**: `evals/run.sh` invoca `node --test 'src/**/*.test.ts'` en vez de `node --test` a secas.
**Por qué**: `node --test` sin argumentos recorre todo el árbol, incluidos los tests de `web/` (vitest) y su `node_modules`, y los da por fallidos; los tests de `web/` corren en `S003-C3`.
**La invalidaría**: que los tests del núcleo salgan de `src/`.
