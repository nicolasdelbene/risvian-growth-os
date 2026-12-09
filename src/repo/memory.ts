import type { AdDay, Order } from "../types.ts";
import type { AlertRecord, RecommendationRecord, ReportRecord, Repository, SyncRun } from "./repository.ts";

// Claves naturales iguales a las de la migración: (brand, id), (brand, fecha, campaña).
export function memoryRepository(): Repository {
  const orders = new Map<string, Order>();
  const adDays = new Map<string, AdDay>();
  const alerts = new Map<string, AlertRecord>();
  const runs = new Map<string, SyncRun>();
  const recs = new Map<string, RecommendationRecord>();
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
    // Misma clave única que la migración 0006; la fila existente no se pisa (conserva su estado).
    async saveRecommendations(brandId, rows) {
      for (const r of rows) {
        const key = `${brandId}\u0000${r.rule}\u0000${r.windowStart}\u0000${r.subject}`;
        if (!recs.has(key)) recs.set(key, structuredClone(r));
      }
    },
    async listRecommendations(brandId) {
      return of(recs, brandId);
    },
    async decideRecommendation(brandId, id, status, at = new Date().toISOString()) {
      const entry = [...recs.entries()].find(([k, r]) => k.startsWith(`${brandId}\u0000`) && r.id === id);
      if (!entry) return { result: "not-found" };
      const [key, rec] = entry;
      if (rec.status !== "proposed") return { result: "conflict", record: structuredClone(rec) };
      const next = { ...rec, status, decidedAt: at };
      recs.set(key, next);
      return { result: "ok", record: structuredClone(next) };
    },
    async saveReport(brandId, report) {
      reports.set(`${brandId}\u0000${report.weekStart}`, structuredClone(report));
    },
    async listReports(brandId) {
      return of(reports, brandId).sort((a, b) => a.weekStart.localeCompare(b.weekStart));
    },
  };
}
