-- 0004 · personas de cada marca e invitaciones (spec 011). Lista para aplicar; la aplica una persona.
-- El Worker lee y escribe las dos tablas con la clave de servicio (que salta RLS). Con la sesión de
-- Supabase Auth, cada persona lee solo sus filas: una política de lectura por tabla, ninguna de escritura.
-- El alta es solo por invitación: `scripts/invite-user.ts` escribe en `invites`; el primer ingreso la
-- pasa a `brand_members` y le pone `used_at`.

create table brand_members (
  user_id uuid not null references auth.users(id) on delete cascade,
  brand_id uuid not null references brands(brand_id) on delete cascade,
  role text not null default 'member' check (role in ('admin', 'member')),
  created_at timestamptz not null default now(),
  primary key (user_id, brand_id)
);

create table invites (
  email text not null check (email = lower(email) and email like '%_@_%'),
  brand_id uuid not null references brands(brand_id) on delete cascade,
  role text not null default 'member' check (role in ('admin', 'member')),
  created_at timestamptz not null default now(),
  used_at timestamptz,
  primary key (email, brand_id)
);

create index brand_members_brand_idx on brand_members (brand_id);
create index invites_open_idx on invites (email) where used_at is null;

alter table brand_members enable row level security;
alter table invites enable row level security;

create policy brand_members_own_rows on brand_members
  for select to authenticated
  using (user_id = (select auth.uid()));
create policy invites_own_rows on invites
  for select to authenticated
  using (email = lower((select auth.jwt()) ->> 'email'));
