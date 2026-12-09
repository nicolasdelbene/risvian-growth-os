import type { Finding } from "./rules.ts";
import { formatValue, formatWindow, type Evidence } from "./evidence.ts";

export interface Draft {
  title: string;
  body: string;
}

const get = (f: Finding, label: string): Evidence | undefined => f.evidence.find((e) => e.label === label);
const v = (e: Evidence | undefined) => (e ? formatValue(e) : "");
const plural = (e: Evidence | undefined, one: string, many: string) => `${v(e)} ${e?.value === 1 ? one : many}`;

/** El texto sin IA de cada hallazgo. Solo escribe valores de su propia evidencia. */
export function templateDraft(f: Finding): Draft {
  const win = formatWindow(f.evidence[0].window);
  switch (f.rule) {
    case "paid-orders-drop": {
      const prev = get(f, "Pedidos cobrados, período anterior");
      return {
        title: "Cayeron los pedidos cobrados de la tienda",
        body: [
          `Del ${win} se cobraron ${plural(get(f, "Pedidos cobrados"), "pedido", "pedidos")};`,
          `del ${formatWindow(prev!.window)}, ${v(prev)} (${v(get(f, "Variación de pedidos cobrados"))}).`,
          `Las ventas cobradas pasaron de ${v(get(f, "Ventas cobradas, período anterior"))} a ${v(get(f, "Ventas cobradas"))}.`,
          "Revisá primero que el checkout y los medios de pago funcionen, y si cambió el stock o los precios.",
        ].join(" "),
      };
    }
    case "pending-rate":
      return {
        title: "Revisá los medios de pago: muchos pedidos no se cobran",
        body: [
          `Del ${win}, ${plural(get(f, "Pedidos pendientes de pago"), "pedido quedó", "pedidos quedaron")} pendientes de pago`,
          `sobre ${plural(get(f, "Pedidos totales"), "pedido", "pedidos")} (${v(get(f, "Pedidos pendientes sobre el total"))}),`,
          `por ${v(get(f, "Monto de los pedidos pendientes"))}.`,
          "Probá una compra de punta a punta con cada medio de pago y mirá cuál se traba.",
        ].join(" "),
      };
    case "stale-pending-orders":
      return {
        title: "Seguí los pedidos pendientes de pago",
        body: [
          `Hay ${plural(get(f, "Pedidos pendientes para seguir"), "pedido pendiente", "pedidos pendientes")} de hace varios días,`,
          `por ${v(get(f, "Monto de los pedidos pendientes para seguir"))}; el más viejo tiene ${plural(get(f, "Antigüedad del pedido pendiente más viejo"), "día", "días")}.`,
          "Escribile a cada comprador desde el pedido en Tiendanube para ayudarlo a terminar el pago.",
        ].join(" "),
      };
    case "ticket-drop": {
      const prev = get(f, "Ticket promedio de pedidos cobrados, período anterior");
      return {
        title: "Bajó el ticket promedio de la tienda",
        body: [
          `Del ${win} el ticket promedio de los pedidos cobrados fue ${v(get(f, "Ticket promedio de pedidos cobrados"))};`,
          `del ${formatWindow(prev!.window)}, ${v(prev)} (${v(get(f, "Variación del ticket promedio"))}).`,
          `Se cobraron ${plural(get(f, "Pedidos cobrados"), "pedido", "pedidos")}, contra ${v(get(f, "Pedidos cobrados, período anterior"))} antes.`,
          "Mirá si se venden más productos baratos o menos unidades por pedido, y probá un combo o un envío gratis desde un monto.",
        ].join(" "),
      };
    }
  }
}
