import type { FormattedFacts, WeeklyFacts } from "./facts.ts";
import { formatFacts, formatPct } from "./facts.ts";
import { ACTION_PREFIX } from "./verify.ts";

function salesLine(f: WeeklyFacts, x: FormattedFacts): string {
  const base = `Ventas cobradas: ${x.ventasCobradas} en ${x.pedidosCobrados} ${f.paidOrders === 1 ? "pedido" : "pedidos"}`;
  if (f.salesChangePct === null) return `${base}; la semana anterior no hubo ventas para comparar.`;
  if (f.salesChangePct === 0) return `${base}, igual que la semana anterior.`;
  const dir = f.salesChangePct > 0 ? "más" : "menos";
  const pct = formatPct(Math.abs(f.salesChangePct)).replace("+", "");
  return `${base}, ${pct} ${dir} que la semana anterior (${x.ventasCobradasSemanaPrevia}).`;
}

function adsLine(f: WeeklyFacts, x: FormattedFacts): string {
  if (f.spend === 0) return "Anuncios: esta semana no hubo gasto en anuncios.";
  const eff = f.efficiency === null ? "" : ` Cada peso en anuncios volvió ${x.eficiencia} en ventas.`;
  if (f.purchases === 0) return `Anuncios: gastaste ${x.gastoAnuncios} y no trajeron ninguna compra.${eff}`;
  const compras = f.purchases === 1 ? "compra" : "compras";
  return `Anuncios: gastaste ${x.gastoAnuncios} y trajeron ${x.comprasAtribuidas} ${compras}.${eff} Costo por compra: ${x.costoPorCompra}.`;
}

function campaignsLine(x: FormattedFacts): string | null {
  const parts: string[] = [];
  if (x.mejorCampana) parts.push(`La que mejor rindió: «${x.mejorCampana.nombre}», ${x.mejorCampana.costoPorCompra} por compra.`);
  if (x.peorCampana) {
    const p = x.peorCampana;
    parts.push(
      p.compras === "0"
        ? `La que peor rindió: «${p.nombre}», gastó ${p.gasto} sin compras.`
        : `La que peor rindió: «${p.nombre}», ${p.costoPorCompra} por compra.`,
    );
  }
  return parts.length > 0 ? parts.join(" ") : null;
}

/** Una sola acción, la primera regla que aplica. */
export function priorityAction(f: WeeklyFacts): string {
  const best = f.bestCampaign?.name;
  const worst = f.worstCampaign;
  if (f.strongDrop) return "revisá hoy la tienda, los medios de pago y el stock: las ventas cayeron fuerte.";
  if (f.spend === 0) return "decidí si esta semana volvés a pautar; sin anuncios, las ventas dependen solo del tráfico propio.";
  if (worst && worst.purchases === 0) return `pausá «${worst.name}»: gasta sin traer compras.`;
  if (worst && best) return `pasá presupuesto de «${worst.name}» a «${best}».`;
  if (f.purchases === 0) return "cambiá el anuncio o el público: hubo gasto y ninguna compra.";
  if (best) return `sostené «${best}» y no cambies nada esta semana.`;
  return "sostené la pauta como está y volvé a mirar la semana que viene.";
}

/** El informe sin IA: mismo formato, mismos números, siempre válido. */
export function templateReport(f: WeeklyFacts): string {
  const x = formatFacts(f);
  const lines = [
    `Semana del ${x.semana}.`,
    salesLine(f, x),
    adsLine(f, x),
    campaignsLine(x),
    `${ACTION_PREFIX} ${priorityAction(f)}`,
  ];
  return lines.filter((l): l is string => l !== null).join("\n");
}
