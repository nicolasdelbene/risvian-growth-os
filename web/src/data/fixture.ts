// Datos sintéticos de una marca inventada. No hay datos reales en este archivo.
// El fixture hace de API: arma un DashboardData ya calculado para cualquier rango.
import type { AlertItem, DashboardData, DateRange, NoticeItem, WeeklyPriority } from "./contract.ts";
import { actions, agents, modules, priority, reports } from "./content.ts";
import { PERIODS } from "./periods.ts";
import { campaignsFor, dailyFor, funnelFor, mainKpis, paidKpis, storeKpis } from "./series.ts";

const alerts: AlertItem[] = [
  {
    id: "al-104",
    campaign: "Remarketing carrito · verano",
    spend: 48100,
    currency: "ARS",
    days: 4,
    severity: "alta",
    date: "2026-12-08",
    status: "activa",
    action: "Pausala hoy o cambiá el anuncio: 4 días sin una sola compra.",
  },
  {
    id: "al-103",
    campaign: "Catálogo · remeras básicas",
    spend: 31400,
    currency: "ARS",
    days: 3,
    severity: "media",
    date: "2026-12-07",
    status: "activa",
    action: "Revisá el público: el anuncio llega pero nadie compra.",
  },
  {
    id: "al-102",
    campaign: "Lanzamiento · colección lino",
    spend: 12900,
    currency: "ARS",
    days: 2,
    severity: "baja",
    date: "2026-12-06",
    status: "activa",
    action: "Dale un día más y mirá si entra alguna compra.",
  },
  {
    id: "al-099",
    campaign: "Tráfico frío · Instagram",
    spend: 55800,
    currency: "ARS",
    days: 5,
    severity: "alta",
    date: "2026-12-02",
    status: "resuelta",
    action: "Pausada el 3/12. Ahorro estimado: 11.160 por día.",
  },
  {
    id: "al-096",
    campaign: "Descuento fin de mes",
    spend: 22600,
    currency: "ARS",
    days: 3,
    severity: "media",
    date: "2026-11-28",
    status: "resuelta",
    action: "Cambiaste la oferta y volvieron las compras.",
  },
  {
    id: "al-091",
    campaign: "Seguidores · reels",
    spend: 9800,
    currency: "ARS",
    days: 2,
    severity: "baja",
    date: "2026-11-21",
    status: "ignorada",
    action: "Campaña de alcance: no se espera compra directa.",
  },
];

const notices: NoticeItem[] = [
  {
    id: "nt-31",
    sentAt: "2026-12-08T08:05",
    channel: "whatsapp",
    title: "Remarketing carrito · verano gastó 48.100 sin ventas",
    summary: "4 días seguidos sin compras. Te sugerimos pausarla hoy.",
    alertId: "al-104",
  },
  {
    id: "nt-30",
    sentAt: "2026-12-07T08:04",
    channel: "whatsapp",
    title: "Catálogo · remeras básicas gastó 31.400 sin ventas",
    summary: "3 días sin compras. Revisá el público antes de seguir invirtiendo.",
    alertId: "al-103",
  },
  {
    id: "nt-29",
    sentAt: "2026-12-06T08:06",
    channel: "email",
    title: "Lanzamiento · colección lino: 2 días sin compras",
    summary: "Gasto bajo todavía (12.900). Seguila de cerca un día más.",
    alertId: "al-102",
  },
  {
    id: "nt-24",
    sentAt: "2026-12-03T08:03",
    channel: "whatsapp",
    title: "Pausaste Tráfico frío · Instagram",
    summary: "Confirmado: la campaña dejó de gastar. Ahorro estimado de 11.160 por día.",
    alertId: "al-099",
  },
  {
    id: "nt-21",
    sentAt: "2026-12-02T08:05",
    channel: "whatsapp",
    title: "Tráfico frío · Instagram gastó 55.800 sin ventas",
    summary: "5 días sin compras. Es la campaña que más plata perdió este mes.",
    alertId: "al-099",
  },
  {
    id: "nt-14",
    sentAt: "2026-11-28T08:07",
    channel: "email",
    title: "Descuento fin de mes gastó 22.600 sin ventas",
    summary: "3 días sin compras. Probá otra oferta o cambiá la imagen.",
    alertId: "al-096",
  },
];

/** El fixture siempre trae su prioridad de ejemplo; solo el API manda `null` (spec 021). */
export type FixtureData = DashboardData & { priority: WeeklyPriority };

export function buildDashboard(range: DateRange): FixtureData {
  const currency = "ARS";
  return {
    brand: { id: "casa-norte", name: "Casa Norte" },
    range: { ...range },
    currency,
    kpis: mainKpis(range, currency),
    daily: dailyFor(range),
    alerts,
    notices,
    modules,
    agents,
    actions,
    priority,
    reports,
    paidGrowth: { kpis: paidKpis(range, currency), campaigns: campaignsFor(range) },
    storeConversion: { kpis: storeKpis(range, currency), funnel: funnelFor(range) },
  };
}

/** El período por defecto (Este mes): 30 días hasta hoy. */
export const fixtureData: DashboardData & { priority: WeeklyPriority } = buildDashboard(PERIODS.mes.range);
