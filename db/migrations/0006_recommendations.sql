-- 0006 · recomendaciones de los agentes (spec 014). Lista para aplicar; la spec no la aplica a ninguna base.
-- Un agente solo propone: status nace 'proposed'; aprobar o rechazar lo hace una persona desde el panel.
-- Idempotencia: una fila por (brand_id, rule, window_start, subject); guardar de nuevo no la pisa.
-- subject es el id de la campaña o 'account' para un hallazgo de toda la cuenta.

create table recommendations (
  brand_id uuid not null references brands(brand_id),
  id text not null,
  agent text not null,
  rule text not null,
  subject text not null,
  title text not null,
  body text not null,
  priority integer not null check (priority >= 1),
  status text not null default 'proposed' check (status in ('proposed', 'approved', 'rejected')),
  evidence jsonb not null check (jsonb_typeof(evidence) = 'array' and jsonb_array_length(evidence) > 0),
  window_start date not null,
  window_end date not null,
  created_at timestamptz not null,
  primary key (brand_id, id),
  unique (brand_id, rule, window_start, subject)
);

create index recommendations_brand_window_idx on recommendations (brand_id, window_start);

alter table recommendations enable row level security;

create policy recommendations_by_brand on recommendations
  using (brand_id = (auth.jwt() ->> 'brand_id')::uuid)
  with check (brand_id = (auth.jwt() ->> 'brand_id')::uuid);
