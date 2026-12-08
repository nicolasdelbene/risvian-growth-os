-- Borrador del esquema. No se aplica a ninguna base en la spec 001.
create table brands (
  brand_id uuid primary key,
  name text not null
);

create table orders (
  id text not null,
  brand_id uuid not null references brands(brand_id),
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
  id uuid primary key,
  brand_id uuid not null references brands(brand_id),
  kind text not null,
  body text not null,
  created_at timestamptz not null default now()
);

alter table brands enable row level security;
alter table orders enable row level security;
alter table ad_days enable row level security;
alter table alerts enable row level security;

create policy brands_by_brand on brands using (brand_id = (auth.jwt() ->> 'brand_id')::uuid);
create policy orders_by_brand on orders using (brand_id = (auth.jwt() ->> 'brand_id')::uuid);
create policy ad_days_by_brand on ad_days using (brand_id = (auth.jwt() ->> 'brand_id')::uuid);
create policy alerts_by_brand on alerts using (brand_id = (auth.jwt() ->> 'brand_id')::uuid);
