// Spec 020: recomendaciones reales de los agentes, tal como las sirve `GET /api/recommendations`, y su forma
// en el panel. Solo traduce y formatea: el orden y lo vigente los decide el API; el panel no calcula números.
import type { ActionStatus, AgentId, DataSource, DateRange, Evidence, Unit } from "./contract.ts";

export type RecStatus = "proposed" | "approved" | "rejected";
export type RecDecision = "approved" | "rejected";

/** Una recomendación como la guarda la base (`recommendations`) y la devuelve el API. */
export interface ApiRecommendation {
  id: string;
  agent: string;
  rule: string;
  subject: string;
  title: string;
  body: string;
  priority: number;
  status: RecStatus;
  evidence: { label: string; value: number; unit: string; source: DataSource; window: DateRange }[];
  windowStart: string;
  windowEnd: string;
  createdAt: string;
}

/** De dónde salen y adónde van las decisiones. En el navegador, el API (`apiProvider.ts`). */
export interface RecommendationsSource {
  list(): Promise<ApiRecommendation[]>;
  decide(id: string, status: RecDecision): Promise<ApiRecommendation>;
}

/** La recomendación en el vocabulario del panel. */
export interface AgentRec {
  id: string;
  agentId: AgentId;
  title: string;
  body: string;
  status: ActionStatus;
  evidence: Evidence[];
  window: DateRange;
}

const AGENT_IDS: Record<string, AgentId> = { "ads-analyst": "analista-ads", "store-analyst": "analista-tienda" };
const AGENT_NAMES: Partial<Record<AgentId, string>> = { "analista-ads": "Analista de Ads", "analista-tienda": "Analista de tienda" };
const STATUS: Record<RecStatus, ActionStatus> = { proposed: "propuesto", approved: "aprobado", rejected: "rechazado" };

export const EMPTY_TITLE = "Todavía no hay recomendaciones esta semana";
export const EMPTY_TEXT =
  "Los agentes revisan tus datos todos los días a las 8 (hora de Argentina). Cuando encuentren algo para hacer, lo vas a ver acá con el dato que lo respalda.";
export const ALL_DECIDED_TITLE = "No queda nada por revisar";
export const DECIDE_ERROR = "No pudimos guardar tu decisión. Probá de nuevo.";

export const agentLabel = (id: AgentId) => AGENT_NAMES[id] ?? id;

/** La unidad del agente (`ARS`, `%`, `x`, `compras`, `pedidos`, `días`) en la del panel. */
export function toUnit(unit: string): { unit: Unit; currency?: string } {
  if (unit === "%") return { unit: "percent" };
  if (unit === "x") return { unit: "ratio" };
  if (unit === "días") return { unit: "days" };
  if (/^[A-Z]{3}$/.test(unit)) return { unit: "currency", currency: unit };
  return { unit: "count" };
}

export function toAgentRec(r: ApiRecommendation): AgentRec {
  return {
    id: r.id,
    agentId: AGENT_IDS[r.agent] ?? "orquestador",
    title: r.title,
    body: r.body,
    status: STATUS[r.status],
    evidence: r.evidence.map((e) => ({ label: e.label, value: e.value, source: e.source, window: { ...e.window }, ...toUnit(e.unit) })),
    window: { from: r.windowStart, to: r.windowEnd },
  };
}

/** La principal: la primera propuesta en el orden del API (prioridad, agente, id). Sin propuestas, ninguna. */
export function mainRecommendation(recs: AgentRec[]): AgentRec | null {
  return recs.find((r) => r.status === "propuesto") ?? null;
}

/** Reemplaza en la lista la recomendación que devolvió el API, sin cambiar el orden. */
export function replaceRecommendation(recs: ApiRecommendation[], updated: ApiRecommendation): ApiRecommendation[] {
  return recs.map((r) => (r.id === updated.id ? updated : r));
}
