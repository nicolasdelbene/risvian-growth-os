// Datos sintéticos de una marca inventada. No hay datos reales en este archivo.
import type { AlertItem, DailyPoint, DashboardData, NoticeItem } from "./contract.ts";

const FROM = "2026-11-09";
const DAYS = 30;

function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// Serie determinista (sin azar): dos ondas con período distinto sobre una tendencia suave.
function buildDaily(): DailyPoint[] {
  const out: DailyPoint[] = [];
  for (let i = 0; i < DAYS; i++) {
    const weekly = Math.sin((i / 7) * Math.PI * 2 - 0.9);
    const wobble = Math.sin(i * 1.7) * 0.12;
    const trend = 1 + i * 0.006;
    const sales = Math.round((248000 + weekly * 62000 + wobble * 90000) * trend);
    const spend = Math.round((71000 + Math.sin((i / 9) * Math.PI * 2) * 9000 + i * 350) / 100) * 100;
    out.push({ date: addDays(FROM, i), sales, spend });
  }
  return out;
}

const alerts: AlertItem[] = [
  {
    id: "al-104",
    campaign: "Remarketing carrito · verano",
    spend: 48200,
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
    title: "Remarketing carrito · verano gastó 48.200 sin ventas",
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

export const fixtureData: DashboardData = {
  brand: { id: "casa-norte", name: "Casa Norte" },
  range: { from: FROM, to: addDays(FROM, DAYS - 1) },
  currency: "ARS",
  kpis: [
    { id: "sales", label: "Ventas cobradas", value: 8142500, unit: "currency", currency: "ARS", deltaPct: 12.4, goodWhen: "up" },
    { id: "adSpend", label: "Gasto en anuncios", value: 2386000, unit: "currency", currency: "ARS", deltaPct: 4.1, goodWhen: "down" },
    { id: "efficiency", label: "Eficiencia de marketing", value: 3.41, unit: "ratio", currency: "ARS", deltaPct: 8, goodWhen: "up" },
    { id: "cpa", label: "Costo por compra", value: 6820, unit: "currency", currency: "ARS", deltaPct: -3.6, goodWhen: "down" },
  ],
  daily: buildDaily(),
  alerts,
  notices,
};
