import type { AlertItem, AlertStatus, DashboardData } from "../data/contract.ts";

export type AlertFilter = AlertStatus | "todas";

export function filterAlerts(alerts: AlertItem[], filter: AlertFilter): AlertItem[] {
  return filter === "todas" ? alerts : alerts.filter((a) => a.status === filter);
}

export function countByStatus(alerts: AlertItem[]): Record<AlertFilter, number> {
  return {
    todas: alerts.length,
    activa: alerts.filter((a) => a.status === "activa").length,
    resuelta: alerts.filter((a) => a.status === "resuelta").length,
    ignorada: alerts.filter((a) => a.status === "ignorada").length,
  };
}

export type EmptyKind = "alerts" | "notices";

/** Una pantalla está vacía cuando no tiene nada que mostrar de lo suyo. */
export function isEmpty(data: DashboardData, kind: EmptyKind): boolean {
  return kind === "alerts"
    ? data.alerts.filter((a) => a.status === "activa").length === 0
    : data.notices.length === 0;
}

export function activeAlerts(data: DashboardData): AlertItem[] {
  return data.alerts.filter((a) => a.status === "activa");
}
