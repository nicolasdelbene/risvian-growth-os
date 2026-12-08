-- 0003 · acceso de cada marca al API del panel (spec 010). Lista para aplicar; la aplica una persona.
-- Se guarda solo el hash SHA-256 del token (64 caracteres hexadecimales), nunca el token en claro.
-- RLS habilitado y sin ninguna política: el rol de la marca no la lee; solo la clave de servicio del Worker.

create table brand_access (
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  brand_id uuid not null references brands(brand_id),
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);

create index brand_access_brand_idx on brand_access (brand_id);

alter table brand_access enable row level security;
