import type { AdDay, Order } from "../types.ts";
import type { WeeklyFacts } from "../report/facts.ts";

/** Un dato de evidencia tal como se guarda en `recommendations.evidence`. */
export interface EvidenceRecord {
  label: string;
  value: number;
  unit: string;
  source: "meta" | "tiendanube";
  window: { from: string; to: string };
}

/** Una recomendación de un agente. `subject` es el id de campaña o `account`. */
export interface RecommendationRecord {
  id: string;
  agent: string;
  rule: string;
  subject: string;
  title: string;
  body: string;
  priority: number;
  status: "proposed" | "approved" | "rejected";
  evidence: EvidenceRecord[];
  windowStart: string;
  windowEnd: string;
  createdAt: string;
  /** Cuándo una persona la aprobó o rechazó (spec 021). Ausente si sigue `proposed` o se decidió antes de 0007. */
  decidedAt?: string;
}

export type DecideResult =
  | { result: "ok"; record: RecommendationRecord }
  | { result: "conflict"; record: RecommendationRecord }
  | { result: "not-found" };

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
  /** Idempotente por (brand_id, rule, window_start, subject): la primera escritura gana y conserva su estado. */
  saveRecommendations(brandId: string, recs: RecommendationRecord[]): Promise<void>;
  listRecommendations(brandId: string): Promise<RecommendationRecord[]>;
  /**
   * Decisión de una persona: pasa la recomendación `id` de la marca de `proposed` a `approved` o `rejected`.
   * `not-found` si no es de esa marca; `conflict` si ya no está `proposed` (no la toca). No ejecuta nada afuera.
   * Guarda `at` (por defecto, ahora) como `decidedAt`: la ventana de no repetir de la spec 021 cuenta desde ahí.
   */
  decideRecommendation(brandId: string, id: string, status: "approved" | "rejected", at?: string): Promise<DecideResult>;
  /** Upsert por (brand, weekStart): guardar dos veces la misma semana deja una fila. */
  saveReport(brandId: string, report: ReportRecord): Promise<void>;
  listReports(brandId: string): Promise<ReportRecord[]>;
}
