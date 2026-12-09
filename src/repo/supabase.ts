import type { AdDay, Order } from "../types.ts";
import type { AlertRecord, RecommendationRecord, ReportRecord, Repository, SyncRun } from "./repository.ts";
import type { WeeklyFacts } from "../report/facts.ts";

const PAGE = 1000;
const CHUNK = 500;

type Row = Record<string, unknown>;

const toRecommendation = (r: Row): RecommendationRecord => ({
  id: String(r.id),
  agent: String(r.agent),
  rule: String(r.rule),
  subject: String(r.subject),
  title: String(r.title),
  body: String(r.body),
  priority: Number(r.priority),
  status: r.status as RecommendationRecord["status"],
  evidence: r.evidence as RecommendationRecord["evidence"],
  windowStart: String(r.window_start),
  windowEnd: String(r.window_end),
  createdAt: String(r.created_at),
  ...(r.decided_at === null || r.decided_at === undefined ? {} : { decidedAt: String(r.decided_at) }),
});

// PostgREST directo, sin librería. Los errores son genéricos: nunca llevan la clave ni la respuesta.
export function supabaseRepository(opts: { url: string; key: string; fetch: typeof fetch }): Repository {
  const base = `${opts.url.replace(/\/+$/, "")}/rest/v1`;
  const headers = (extra: Record<string, string> = {}) => ({
    apikey: opts.key,
    Authorization: `Bearer ${opts.key}`,
    ...extra,
  });

  async function call(table: string, url: string, init: RequestInit): Promise<Response> {
    let res: Response;
    try {
      res = await opts.fetch(url, init);
    } catch {
      throw new Error(`Supabase no respondió (${table})`);
    }
    if (!res.ok) throw new Error(`Supabase respondió ${res.status} (${table})`);
    return res;
  }

  async function upsert(table: string, conflict: string, rows: Row[], resolution = "merge-duplicates"): Promise<void> {
    for (let i = 0; i < rows.length; i += CHUNK) {
      await call(table, `${base}/${table}?on_conflict=${conflict}`, {
        method: "POST",
        headers: headers({
          "Content-Type": "application/json",
          Prefer: `resolution=${resolution},return=minimal`,
        }),
        body: JSON.stringify(rows.slice(i, i + CHUNK)),
      });
    }
  }

  async function list(table: string, brandId: string, orderBy: string): Promise<Row[]> {
    const out: Row[] = [];
    for (let offset = 0; ; offset += PAGE) {
      const url =
        `${base}/${table}?brand_id=eq.${encodeURIComponent(brandId)}&select=*` +
        `&order=${orderBy}&limit=${PAGE}&offset=${offset}`;
      const res = await call(table, url, { method: "GET", headers: headers() });
      const page = (await res.json()) as Row[];
      out.push(...page);
      if (page.length < PAGE) break;
    }
    return out;
  }

  return {
    upsertOrders: (brandId, rows) =>
      upsert(
        "orders",
        "brand_id,id",
        rows.map((o) => ({
          brand_id: brandId,
          id: o.id,
          created_at: o.createdAt,
          status: o.status,
          total: o.total,
          currency: o.currency,
        })),
      ),
    upsertAdDays: (brandId, rows) =>
      upsert(
        "ad_days",
        "brand_id,date,campaign_id",
        rows.map((d) => ({
          brand_id: brandId,
          date: d.date,
          campaign_id: d.campaignId,
          campaign_name: d.campaignName,
          spend: d.spend,
          purchases: d.purchases,
          purchase_value: d.purchaseValue ?? null,
          currency: d.currency,
        })),
      ),
    saveAlerts: (brandId, rows) =>
      upsert(
        "alerts",
        "brand_id,id",
        rows.map((a) => ({ brand_id: brandId, id: a.id, kind: a.kind, body: a.body, created_at: a.createdAt })),
      ),
    recordSync: (brandId, r) =>
      upsert("sync_runs", "brand_id,id", [
        {
          brand_id: brandId,
          id: r.id,
          started_at: r.startedAt,
          finished_at: r.finishedAt,
          status: r.status,
          orders: r.orders,
          ad_days: r.adDays,
          error: r.error ?? null,
        },
      ]),
    // La primera escritura gana: una recomendación ya guardada conserva su estado y su texto.
    saveRecommendations: (brandId, rows) =>
      upsert(
        "recommendations",
        "brand_id,rule,window_start,subject",
        rows.map((r) => ({
          brand_id: brandId,
          id: r.id,
          agent: r.agent,
          rule: r.rule,
          subject: r.subject,
          title: r.title,
          body: r.body,
          priority: r.priority,
          status: r.status,
          evidence: r.evidence,
          window_start: r.windowStart,
          window_end: r.windowEnd,
          created_at: r.createdAt,
        })),
        "ignore-duplicates",
      ),
    async listRecommendations(brandId) {
      return (await list("recommendations", brandId, "window_start.desc,priority,id")).map(toRecommendation);
    },
    // Solo pasa de `proposed`: el filtro `status=eq.proposed` hace la transición atómica en la base.
    async decideRecommendation(brandId, id, status, at = new Date().toISOString()) {
      const where = `brand_id=eq.${encodeURIComponent(brandId)}&id=eq.${encodeURIComponent(id)}`;
      const res = await call("recommendations", `${base}/recommendations?${where}&status=eq.proposed&select=*`, {
        method: "PATCH",
        headers: headers({ "Content-Type": "application/json", Prefer: "return=representation" }),
        body: JSON.stringify({ status, decided_at: at }),
      });
      const changed = (await res.json()) as Row[];
      if (changed.length > 0) return { result: "ok", record: toRecommendation(changed[0]) };
      const found = await call("recommendations", `${base}/recommendations?${where}&select=*&limit=1`, { method: "GET", headers: headers() });
      const rows = (await found.json()) as Row[];
      return rows.length > 0 ? { result: "conflict", record: toRecommendation(rows[0]) } : { result: "not-found" };
    },
    saveReport: (brandId, r) =>
      upsert("reports", "brand_id,week_start", [
        {
          brand_id: brandId,
          week_start: r.weekStart,
          status: r.status,
          body: r.body,
          source: r.source,
          facts: r.facts,
          created_at: r.createdAt,
          sent_at: r.sentAt,
        },
      ]),
    async listReports(brandId) {
      return (await list("reports", brandId, "week_start")).map(
        (r): ReportRecord => ({
          weekStart: String(r.week_start),
          status: r.status as ReportRecord["status"],
          body: r.body === null || r.body === undefined ? null : String(r.body),
          source: (r.source ?? null) as ReportRecord["source"],
          facts: r.facts as WeeklyFacts,
          createdAt: String(r.created_at),
          sentAt: r.sent_at === null || r.sent_at === undefined ? null : String(r.sent_at),
        }),
      );
    },
    async listOrders(brandId) {
      return (await list("orders", brandId, "created_at,id")).map(
        (r): Order => ({
          id: String(r.id),
          createdAt: String(r.created_at),
          status: r.status as Order["status"],
          total: Number(r.total),
          currency: String(r.currency),
        }),
      );
    },
    async listAdDays(brandId) {
      return (await list("ad_days", brandId, "date,campaign_id")).map(
        (r): AdDay => ({
          date: String(r.date),
          campaignId: String(r.campaign_id),
          campaignName: String(r.campaign_name),
          spend: Number(r.spend),
          purchases: Number(r.purchases),
          ...(r.purchase_value === null || r.purchase_value === undefined ? {} : { purchaseValue: Number(r.purchase_value) }),
          currency: String(r.currency),
        }),
      );
    },
    async listAlerts(brandId) {
      return (await list("alerts", brandId, "created_at,id")).map(
        (r): AlertRecord => ({
          id: String(r.id),
          kind: String(r.kind),
          body: String(r.body),
          createdAt: String(r.created_at),
        }),
      );
    },
    async listSyncRuns(brandId) {
      return (await list("sync_runs", brandId, "started_at,id")).map(
        (r): SyncRun => ({
          id: String(r.id),
          startedAt: String(r.started_at),
          finishedAt: String(r.finished_at),
          status: r.status as SyncRun["status"],
          orders: Number(r.orders),
          adDays: Number(r.ad_days),
          ...(r.error ? { error: String(r.error) } : {}),
        }),
      );
    },
  };
}
