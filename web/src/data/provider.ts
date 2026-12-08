import type { DashboardData, DateRange } from "./contract.ts";
import { fixtureData } from "./fixture.ts";

export interface DataProvider {
  load(brandId: string, range: DateRange): Promise<DashboardData>;
}

/** Proveedor de hoy: devuelve el fixture sintético. Luego se reemplaza por la API. */
export const fixtureProvider: DataProvider = {
  async load() {
    await new Promise((resolve) => setTimeout(resolve, 450));
    return fixtureData;
  },
};
