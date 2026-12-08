// Contrato de datos del panel. Todo llega calculado: el front no calcula números.

export type Severity = "alta" | "media" | "baja";
export type AlertStatus = "activa" | "resuelta" | "ignorada";
export type KpiId = "sales" | "adSpend" | "efficiency" | "cpa";

export interface KpiCard {
  id: KpiId;
  label: string;
  /** Valor ya calculado: moneda para `currency`, múltiplo (3.4 = 3,4x) para `ratio`. */
  value: number;
  unit: "currency" | "ratio";
  currency: string;
  /** Variación contra el período anterior, en puntos porcentuales (12.4 = +12,4 %). */
  deltaPct: number;
  /** Qué dirección es buena: ventas suben, costo por compra baja. */
  goodWhen: "up" | "down";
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
  channel: "whatsapp" | "email";
  title: string;
  summary: string;
  alertId: string;
}

export interface DashboardData {
  brand: { id: string; name: string };
  range: { from: string; to: string };
  currency: string;
  kpis: KpiCard[];
  daily: DailyPoint[];
  alerts: AlertItem[];
  notices: NoticeItem[];
}

export interface DateRange {
  from: string;
  to: string;
}
