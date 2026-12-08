import type { AdDay, Order } from "../types.ts";

export interface AlertRecord {
  id: string;
  kind: string;
  body: string;
  createdAt: string;
}

export interface SyncRun {
  id: string;
  startedAt: string;
  finishedAt: string;
  status: "ok" | "error";
  orders: number;
  adDays: number;
  error?: string;
}

// Todo método lleva brandId: no existe lectura ni escritura sin marca.
export interface Repository {
  upsertOrders(brandId: string, orders: Order[]): Promise<void>;
  upsertAdDays(brandId: string, adDays: AdDay[]): Promise<void>;
  saveAlerts(brandId: string, alerts: AlertRecord[]): Promise<void>;
  listOrders(brandId: string): Promise<Order[]>;
  listAdDays(brandId: string): Promise<AdDay[]>;
  listAlerts(brandId: string): Promise<AlertRecord[]>;
  recordSync(brandId: string, run: SyncRun): Promise<void>;
  listSyncRuns(brandId: string): Promise<SyncRun[]>;
}
