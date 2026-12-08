-- 0002 · credenciales cifradas por marca y avisos enviados. Lista para aplicar; la spec 009 no la aplica.
-- El proceso diario lee y escribe con la clave de servicio (que salta RLS).
-- brand_credentials no tiene política: el rol de la marca no la lee ni la escribe; solo la clave de servicio.

alter table brands add column active boolean not null default false;
-- Forma: {"telegram": {"chatId": "..."}, "email": {"to": "..."}}. Cada canal es opcional; Telegram va primero.
alter table brands add column notify jsonb not null default '{}'::jsonb;

create table brand_credentials (
  brand_id uuid not null references brands(brand_id),
  source text not null check (source in ('tiendanube', 'meta')),
  ciphertext text not null,
  store_or_account_id text not null,
  status text not null default 'ok' check (status in ('ok', 'needs_reconnect')),
  updated_at timestamptz not null default now(),
  primary key (brand_id, source)
);

create table sent_alerts (
  brand_id uuid not null references brands(brand_id),
  day date not null,
  hash text not null,
  primary key (brand_id, day, hash)
);

alter table brand_credentials enable row level security;
alter table sent_alerts enable row level security;

create policy sent_alerts_by_brand on sent_alerts
  using (brand_id = (auth.jwt() ->> 'brand_id')::uuid)
  with check (brand_id = (auth.jwt() ->> 'brand_id')::uuid);
