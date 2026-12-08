-- 0001 · persistencia por marca. Lista para aplicar; la spec 005 no la aplica a ninguna base.
-- Una sola base: cada tabla lleva brand_id y RLS por el claim brand_id del JWT.
-- La sincronización escribe con la clave de servicio (que salta RLS); el panel lee con el JWT de la marca.

create table brands (
  brand_id uuid primary key,
  name text not null
);

create table orders (
  brand_id uuid not null references brands(brand_id),
  id text not null,
  created_at timestamptz not null,
  status text not null check (status in ('paid', 'pending', 'cancelled')),
  total numeric not null,
  currency text not null,
  primary key (brand_id, id)
);

create table ad_days (
  brand_id uuid not null references brands(brand_id),
  date date not null,
  campaign_id text not null,
  campaign_name text not null,
  spend numeric not null,
  purchases integer not null,
  currency text not null,
  primary key (brand_id, date, campaign_id)
);

create table alerts (
  brand_id uuid not null references brands(brand_id),
  id text not null,
  kind text not null,
  body text not null,
  created_at timestamptz not null,
  primary key (brand_id, id)
);

create table sync_runs (
  brand_id uuid not null references brands(brand_id),
  id text not null,
  started_at timestamptz not null,
  finished_at timestamptz not null,
  status text not null check (status in ('ok', 'error')),
  orders integer not null,
  ad_days integer not null,
  error text,
  primary key (brand_id, id)
);

create index orders_brand_created_idx on orders (brand_id, created_at);
create index ad_days_brand_date_idx on ad_days (brand_id, date);
create index alerts_brand_created_idx on alerts (brand_id, created_at);
create index sync_runs_brand_started_idx on sync_runs (brand_id, started_at);

alter table brands enable row level security;
alter table orders enable row level security;
alter table ad_days enable row level security;
alter table alerts enable row level security;
alter table sync_runs enable row level security;

create policy brands_by_brand on brands
  using (brand_id = (auth.jwt() ->> 'brand_id')::uuid)
  with check (brand_id = (auth.jwt() ->> 'brand_id')::uuid);
create policy orders_by_brand on orders
  using (brand_id = (auth.jwt() ->> 'brand_id')::uuid)
  with check (brand_id = (auth.jwt() ->> 'brand_id')::uuid);
create policy ad_days_by_brand on ad_days
  using (brand_id = (auth.jwt() ->> 'brand_id')::uuid)
  with check (brand_id = (auth.jwt() ->> 'brand_id')::uuid);
create policy alerts_by_brand on alerts
  using (brand_id = (auth.jwt() ->> 'brand_id')::uuid)
  with check (brand_id = (auth.jwt() ->> 'brand_id')::uuid);
create policy sync_runs_by_brand on sync_runs
  using (brand_id = (auth.jwt() ->> 'brand_id')::uuid)
  with check (brand_id = (auth.jwt() ->> 'brand_id')::uuid);
