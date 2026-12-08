---
spec: 013
type: feature
status: aprobada
agent: ambiguous-spec
depends_on: 006, 009
---

# 013 · Informe semanal programado

## Objetivo

Cada semana, para cada marca activa, el Worker diario genera el informe de la spec 006, lo guarda en la base y lo envía por los canales de la marca. El texto queda disponible para el panel (pantalla Informes).

## Reglas

- Se programa en `workers/daily` con un segundo cron semanal (lunes 11:00 UTC) y el mismo manejo de fallas por marca que el proceso diario: una marca que falla no frena a las demás.
- Usa `weeklyReport` (spec 006) tal cual: los números salen de `weeklyFacts`, la IA solo redacta, el chequeo rechaza números inventados. Sin credenciales del modelo (`ANTHROPIC_API_KEY`, `LLM_MODEL`) usa el informe de plantilla y lo deja registrado en `reports.source = 'template'`.
- Idempotencia: un informe por marca y semana (clave `brand_id + week_start`); correr dos veces la misma semana no duplica ni reenvía.
- La semana es lunes a domingo anterior completos, en UTC.
- Sin ventas ni gasto en la semana: no se genera ni envía informe; queda registro `skipped`.
- Ningún secreto ni dato sin calcular por código llega al modelo. Repo público: datos sintéticos, cliente de IA fake en los tests.

## Alcance

- `db/migrations/0005_reports.sql`: `reports (brand_id, week_start, body, source ('ai'|'template'), facts jsonb, created_at, sent_at)` con RLS por `brand_id` como el resto.
- `workers/daily/src/weekly.ts`: `runWeeklyForAllBrands(deps)`.
- `workers/daily/src/index.ts`: despacha por `event.cron` al diario o al semanal; `wrangler.toml` agrega el cron semanal.
- Ampliar `Repository` con `saveReport`/`listReports` (siempre con `brandId`), implementaciones en memoria y Supabase.
- `ARCHITECTURE.md` y capacidad `weekly-report` actualizados.

Fuera de alcance: edición del informe, informes mensuales, el panel que los muestra (spec 010 en adelante).

## Criterios de aceptación

Cada uno tiene su chequeo en `evals/run.sh`.

1. Los tests nuevos de `workers/daily/` y `src/repo/` pasan.
2. Con 3 marcas sintéticas, una con falla, las otras 2 generan, guardan y envían su informe; la fallida queda registrada sin frenar al resto.
3. Segunda corrida de la misma semana: no duplica filas ni reenvía; la semana siguiente sí genera otro.
4. Sin credenciales del modelo, el informe es de plantilla y `source = 'template'`.
5. Con IA fake que inventa un número, el guardado es la plantilla; con IA correcta, `source = 'ai'`.
6. Semana sin ventas ni gasto: no se envía y queda `skipped`.
7. El despacho por `event.cron` elige correctamente diario o semanal (test).
8. `0005_reports.sql` define la tabla con `brand_id`, RLS habilitado y una política.
9. Ningún valor de prueba (claves, tokens) aparece en logs ni errores.

## Capability changes

Modifica `weekly-report` y `daily-run` (formato exacto de `capabilities/README.md`).

## Cierre

`status: implementada`, spec en `specs/done/`, `ARCHITECTURE.md` actualizado, decisiones en `decisions.md`, trailer `Listo-para-merge: si`. Aplicar la migración, cargar `ANTHROPIC_API_KEY` y `LLM_MODEL` y redesplegar lo hace la persona.
