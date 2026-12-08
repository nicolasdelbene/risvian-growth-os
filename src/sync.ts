import type { AdDay, Order } from "./types.ts";
import type { Repository } from "./repo/repository.ts";

export interface Brand {
  brandId: string;
  tiendanube: { storeId: string; token: string };
  meta: { accountId: string; token: string };
}

export interface SyncDeps {
  repo: Repository;
  fetchOrders: (a: { storeId: string; token: string; from: string; to: string }) => Promise<Order[]>;
  fetchAdDays: (a: { accountId: string; token: string; from: string; to: string }) => Promise<AdDay[]>;
  now?: () => Date;
  days?: number;
}

// Cada conector falla por separado: lo que sí llegó se guarda y la corrida queda en `error`.
// El mensaje guardado nombra la fuente y nunca el error original, que podría arrastrar credenciales.
export async function syncBrand(brand: Brand, deps: SyncDeps) {
  const now = deps.now ?? (() => new Date());
  const startedAt = now();
  const to = startedAt.toISOString().slice(0, 10);
  const from = new Date(startedAt.getTime() - (deps.days ?? 30) * 86_400_000).toISOString().slice(0, 10);
  const failed: string[] = [];
  let orders = 0;
  let adDays = 0;

  try {
    const rows = await deps.fetchOrders({ ...brand.tiendanube, from, to });
    await deps.repo.upsertOrders(brand.brandId, rows);
    orders = rows.length;
  } catch {
    failed.push("Tiendanube");
  }
  try {
    const rows = await deps.fetchAdDays({ ...brand.meta, from, to });
    await deps.repo.upsertAdDays(brand.brandId, rows);
    adDays = rows.length;
  } catch {
    failed.push("Meta");
  }

  const run = {
    id: startedAt.toISOString(),
    startedAt: startedAt.toISOString(),
    finishedAt: now().toISOString(),
    status: failed.length ? ("error" as const) : ("ok" as const),
    orders,
    adDays,
    ...(failed.length ? { error: `falló la lectura de ${failed.join(" y ")}` } : {}),
  };
  await deps.repo.recordSync(brand.brandId, run);
  return run;
}
