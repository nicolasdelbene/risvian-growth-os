-- Spec 013 · informe semanal programado. Requiere 0001 (brands). No aplicada a ninguna base: la aplica la persona.
-- Un informe por marca y semana: la clave (brand_id, week_start) es la idempotencia del proceso semanal.
-- week_start: lunes de la semana informada (lunes a domingo, UTC).
-- status: 'generated' (hay texto) o 'skipped' (semana sin ventas ni gasto: sin texto ni envío).
-- facts: los números de weeklyFacts tal como los calculó el código, sin formato.
-- sent_at: null hasta que un canal acepta el envío.

create table reports (
  brand_id uuid not null references brands(brand_id),
  week_start date not null,
  status text not null check (status in ('generated', 'skipped')),
  body text,
  source text check (source in ('ai', 'template')),
  facts jsonb not null,
  created_at timestamptz not null,
  sent_at timestamptz,
  primary key (brand_id, week_start),
  check ((status = 'generated' and body is not null and source is not null)
      or (status = 'skipped' and body is null and source is null and sent_at is null))
);

alter table reports enable row level security;

create policy reports_by_brand on reports
  using (brand_id = (auth.jwt() ->> 'brand_id')::uuid)
  with check (brand_id = (auth.jwt() ->> 'brand_id')::uuid);
