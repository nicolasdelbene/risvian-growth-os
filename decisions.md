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

## 2026-12-08 · [persistencia] Las claves naturales de las tablas son (brand_id, id) y (brand_id, date, campaign_id); las alertas y corridas traen su id

**Qué se decide**: `orders`, `alerts` y `sync_runs` usan `(brand_id, id)` con `id` text; `ad_days` usa `(brand_id, date, campaign_id)`. El `upsert` de PostgREST usa esas columnas en `on_conflict`.
**Por qué**: la spec exige upsert por clave natural sin fijarla; el id de Tiendanube es único solo dentro de una tienda, así que `brand_id` va en la clave. Alertas y corridas reciben el id de quien las crea (la corrida usa su hora de inicio), así reintentar no duplica.
**La invalidaría**: que dos marcas compartan una misma tienda de Tiendanube o que haya que guardar varias alertas del mismo tipo el mismo instante.

## 2026-12-08 · [persistencia] `syncBrand` tolera cada conector por separado y guarda solo el nombre de la fuente que falló

**Qué se decide**: si falla un conector, el otro igual se guarda, la corrida queda `error` con `falló la lectura de <fuente>` y `syncBrand` no lanza. `Repository` suma `listSyncRuns` a los siete métodos de la spec.
**Por qué**: el criterio pide registrar la corrida también ante falla; el mensaje original de un fetch puede arrastrar URLs o tokens, y `listSyncRuns` es lo único que permite probar la corrida sin tocar la base.
**La invalidaría**: necesitar el detalle técnico del fallo en la base, lo que exigiría un campo aparte con sanitizado.

## 2026-12-08 · [persistencia] `db/schema.sql` se elimina y S001-C9 pasa a leer la migración

**Qué se decide**: el chequeo S001-C9 apunta a `db/migrations/0001_init.sql`; sigue exigiendo las cuatro tablas originales con `brand_id` y RLS.
**Por qué**: la spec 005 manda reemplazar y eliminar `db/schema.sql`; sin cambiar la ruta, el eval existente fallaría por un archivo que ya no debe existir.
**La invalidaría**: volver a tener un borrador de esquema fuera de las migraciones.
