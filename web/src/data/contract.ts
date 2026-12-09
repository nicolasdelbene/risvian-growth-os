// Contrato de datos del panel. Todo llega calculado: el front no calcula números.

export type Severity = "alta" | "media" | "baja";
export type AlertStatus = "activa" | "resuelta" | "ignorada";
export type KpiId =
  | "sales"
  | "adSpend"
  | "efficiency"
  | "cpa"
  | "conversion"
  | "avgTicket"
  | "visits"
  | "orders"
  | "purchases"
  | "purchaseValue"
  | "pendingRate";

/** Cómo se muestra un número: el front solo lo formatea según esto. */
export type Unit = "currency" | "ratio" | "percent" | "count" | "days";

export interface KpiCard {
  id: KpiId;
  label: string;
  /** Valor ya calculado: moneda para `currency`, múltiplo (3.4 = 3,4x) para `ratio`, 2.1 = 2,1 % para `percent`. `null` si el divisor es cero. */
  value: number | null;
  unit: "currency" | "ratio" | "percent" | "count";
  currency: string;
  /** Variación contra el período anterior, en puntos porcentuales (12.4 = +12,4 %). `null` si no hay con qué comparar. */
  deltaPct: number | null;
  /** Qué dirección es buena: ventas suben, costo por compra baja. */
  goodWhen: "up" | "down";
  /** Tendencia del período, un valor por día, ya calculada. Opcional. */
  spark?: number[];
}

export interface DailyPoint {
  /** ISO `YYYY-MM-DD`. */
  date: string;
  sales: number;
  spend: number;
}

export interface AlertItem {
  id: string;
  campaign: string;
  spend: number;
  currency: string;
  /** Días seguidos gastando sin compras. */
  days: number;
  severity: Severity;
  /** ISO `YYYY-MM-DD` en que se detectó. */
  date: string;
  status: AlertStatus;
  /** Acción sugerida, en voseo. */
  action: string;
}

export interface NoticeItem {
  id: string;
  /** ISO con hora, `YYYY-MM-DDTHH:mm`. */
  sentAt: string;
  /** Ausente cuando la base no registra por qué canal salió. */
  channel?: "whatsapp" | "email" | "telegram";
  title: string;
  summary: string;
  alertId: string;
}

export interface DateRange {
  from: string;
  to: string;
}

// ---------- spec 010: datos reales y contenido de ejemplo ----------

/** Marca de lo que todavía no sale de datos reales: el panel lo rotula "Ejemplo". Lo real no la lleva. */
export type ExampleSource = "example";

// ---------- spec 008: módulos, agentes, bandeja ----------

export type PeriodId = "semana" | "mes" | "elegido";

export type ModuleId =
  | "social-growth"
  | "paid-growth"
  | "store-conversion"
  | "seo-discovery"
  | "customer-lifecycle"
  | "merchandising"
  | "retention"
  | "profit-intelligence";

export type ModuleStatus = "activo" | "proximamente";

export interface ModuleInfo {
  source?: ExampleSource;
  id: ModuleId;
  name: string;
  status: ModuleStatus;
  /** Una oración: de qué se ocupa el módulo. */
  summary: string;
  /** Qué va a hacer (módulos próximos) o qué hace (activos). */
  willDo: string[];
  /** Qué datos necesita para funcionar. */
  needs: string[];
  agentIds: AgentId[];
}

export type DataSource = "tiendanube" | "meta";

/** Un dato que respalda una afirmación: qué se midió, cuánto dio, de dónde y en qué ventana. */
export interface Evidence {
  label: string;
  value: number;
  unit: Unit;
  currency?: string;
  source: DataSource;
  window: DateRange;
}

export type AgentId =
  | "orquestador"
  | "analista-ads"
  | "analista-tienda"
  | "estratega"
  | "investigador"
  | "evaluador"
  | "creativo";

/** `proximamente`: sin implementación todavía (spec 020; solo lo manda el API). */
export type AgentStatus = "activo" | "proximamente" | "despues-del-curso";

export interface Recommendation {
  id: string;
  title: string;
  detail: string;
  /** Nunca vacía: toda recomendación lleva su dato. */
  evidence: Evidence[];
  /** Acción de la bandeja que nace de esta recomendación, si la hay. */
  actionId?: string;
}

export interface AgentInfo {
  source?: ExampleSource;
  id: AgentId;
  name: string;
  role: string;
  status: AgentStatus;
  /** ISO con hora de la última corrida; ausente si todavía no corre. */
  lastRunAt?: string;
  /** Qué hizo en la última corrida. */
  did: string[];
  /** Con qué datos trabajó. */
  sources: { source: DataSource; detail: string }[];
  recommendations: Recommendation[];
}

export type ActionStatus = "propuesto" | "aprobado" | "rechazado" | "midiendo";

export interface ActionItem {
  source?: ExampleSource;
  id: string;
  title: string;
  moduleId: ModuleId;
  agentId: AgentId;
  status: ActionStatus;
  /** ISO `YYYY-MM-DD`. */
  proposedAt: string;
  /** Qué pasaría afuera si se ejecutara. En esta versión nunca se ejecuta. */
  effect: string;
  evidence: Evidence[];
}

export interface WeeklyPriority {
  source?: ExampleSource;
  /** `Semana 49`. */
  weekLabel: string;
  actionId: string;
  headline: string;
  why: string;
  evidence: Evidence[];
}

export interface ReportItem {
  source?: ExampleSource;
  id: string;
  title: string;
  period: DateRange;
  /** ISO con hora. */
  createdAt: string;
  /** Ausente en el informe semanal real (spec 013): lo arma el proceso semanal, no un agente. */
  agentId?: AgentId;
  headline: string;
  /** Spec 021: el texto del informe real después del titular, tal como se guardó. */
  body?: string;
  highlights: { text: string; evidence: Evidence }[];
}

/**
 * Spec 021: una campaña con retorno menor a este múltiplo devuelve menos de lo que gasta y se marca
 * `retorno-bajo`. Sin compras se marca `sin-compras`. Lo usan el API y el fixture; ver `decisions.md`.
 */
export const LOW_RETURN_THRESHOLD = 1;

export type CampaignFlag = "sin-compras" | "retorno-bajo";

export interface CampaignRow {
  id: string;
  name: string;
  spend: number;
  purchases: number;
  /** Valor de las compras atribuidas; `null` si Meta no lo informó (no medido). */
  purchaseValue?: number | null;
  /** Retorno: valor atribuido / gasto, ya calculado. 0 sin compras; `null` si el valor no está medido. */
  efficiency: number | null;
  /** Costo por compra; `null` si no hubo compras. */
  cpa: number | null;
  /** Marca del diseño, calculada por quien manda los datos. Ausente: sin marca. */
  flag?: CampaignFlag;
}

export interface FunnelStep {
  label: string;
  count: number;
  /** Porcentaje que pasa desde el paso anterior; `null` en el primero. */
  rateFromPrev: number | null;
}

export interface DashboardData {
  brand: { id: string; name: string };
  range: { from: string; to: string };
  currency: string;
  kpis: KpiCard[];
  daily: DailyPoint[];
  alerts: AlertItem[];
  notices: NoticeItem[];
  modules: ModuleInfo[];
  agents: AgentInfo[];
  actions: ActionItem[];
  /** `null` en modo API (spec 021): la prioridad real sale de las recomendaciones (spec 020). */
  priority: WeeklyPriority | null;
  reports: ReportItem[];
  /** `empty`: el rango no tiene filas de anuncios; `kpis` y `campaigns` vienen vacíos, nunca en cero. */
  paidGrowth: { kpis: KpiCard[]; campaigns: CampaignRow[]; source?: ExampleSource; empty?: "sin-anuncios" };
  /**
   * `empty`: el rango no tiene pedidos; `kpis` vacío. `funnel` vacío: todavía no se miden visitas (spec 021).
   */
  storeConversion: { kpis: KpiCard[]; funnel: FunnelStep[]; source?: ExampleSource; empty?: "sin-pedidos" };
}
