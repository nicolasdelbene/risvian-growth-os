import type { AdDay, Order } from "../types.ts";
import type { WeeklyFacts } from "../report/facts.ts";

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

/**
 * Informe semanal de una marca. Clave natural: (brand, weekStart). `weekStart` es el lunes `YYYY-MM-DD` (UTC).
 * `skipped`: semana sin ventas ni gasto, sin texto ni envío. `facts` son los números calculados por código.
 */
export interface ReportRecord {
  weekStart: string;
  status: "generated" | "skipped";
  body: string | null;
  source: "ai" | "template" | null;
  facts: WeeklyFacts;
  createdAt: string;
  sentAt: string | null;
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
  /** Upsert por (brand, weekStart): guardar dos veces la misma semana deja una fila. */
  saveReport(brandId: string, report: ReportRecord): Promise<void>;
  listReports(brandId: string): Promise<ReportRecord[]>;
}
