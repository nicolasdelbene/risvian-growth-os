import type { AdDay, Order } from "../types.ts";
import type { AlertRecord, ReportRecord, Repository, SyncRun } from "./repository.ts";

// Claves naturales iguales a las de la migración: (brand, id), (brand, fecha, campaña).
export function memoryRepository(): Repository {
  const orders = new Map<string, Order>();
  const adDays = new Map<string, AdDay>();
  const alerts = new Map<string, AlertRecord>();
  const runs = new Map<string, SyncRun>();
  const reports = new Map<string, ReportRecord>();
  const of = <T>(m: Map<string, T>, brandId: string): T[] =>
    [...m.entries()].filter(([k]) => k.startsWith(`${brandId}\u0000`)).map(([, v]) => structuredClone(v));

  return {
    async upsertOrders(brandId, rows) {
      for (const o of rows) orders.set(`${brandId}\u0000${o.id}`, structuredClone(o));
    },
    async upsertAdDays(brandId, rows) {
      for (const d of rows) adDays.set(`${brandId}\u0000${d.date}\u0000${d.campaignId}`, structuredClone(d));
    },
    async saveAlerts(brandId, rows) {
      for (const a of rows) alerts.set(`${brandId}\u0000${a.id}`, structuredClone(a));
    },
    async listOrders(brandId) {
      return of(orders, brandId);
    },
    async listAdDays(brandId) {
      return of(adDays, brandId);
    },
    async listAlerts(brandId) {
      return of(alerts, brandId);
    },
    async recordSync(brandId, run) {
      runs.set(`${brandId}\u0000${run.id}`, structuredClone(run));
    },
    async listSyncRuns(brandId) {
      return of(runs, brandId);
    },
    async saveReport(brandId, report) {
      reports.set(`${brandId}\u0000${report.weekStart}`, structuredClone(report));
    },
    async listReports(brandId) {
      return of(reports, brandId).sort((a, b) => a.weekStart.localeCompare(b.weekStart));
    },
  };
}
