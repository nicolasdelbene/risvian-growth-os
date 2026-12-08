import type { DashboardData, DateRange } from "./contract.ts";
import { buildDashboard } from "./fixture.ts";

export interface DataProvider {
  load(brandId: string, range: DateRange): Promise<DashboardData>;
}

/** Proveedor de hoy: arma el fixture sintético del rango pedido. Luego se reemplaza por la API. */
export const fixtureProvider: DataProvider = {
  async load(_brandId, range) {
    await new Promise((resolve) => setTimeout(resolve, 450));
    return buildDashboard(range);
  },
};
