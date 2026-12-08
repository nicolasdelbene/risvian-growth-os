import type { Finding } from "./rules.ts";
import { formatValue, formatWindow, type Evidence } from "./evidence.ts";

export interface Draft {
  title: string;
  body: string;
}

const pick = (f: Finding, prefix: string): Evidence | undefined => f.evidence.find((e) => e.label.startsWith(prefix));
const v = (e: Evidence | undefined) => (e ? formatValue(e) : "");
const plural = (e: Evidence | undefined, one: string, many: string) => `${v(e)} ${e?.value === 1 ? one : many}`;

/** El texto sin IA de cada hallazgo. Solo escribe valores de su propia evidencia. */
export function templateDraft(f: Finding): Draft {
  const win = formatWindow(f.evidence[0].window);
  const name = `«${f.subjectName}»`;
  const accountCpa = pick(f, "Costo por compra de la cuenta");
  switch (f.rule) {
    case "spend-without-purchases":
      return {
        title: `Pausá ${name} o cambiá su anuncio`,
        body: [
          `Del ${win} gastó ${v(pick(f, "Gasto de"))} y no trajo ninguna compra.`,
          accountCpa ? `En la cuenta, una compra cuesta ${v(accountCpa)}.` : "",
          "Va arriba en la lista porque es plata que hoy no vuelve.",
        ]
          .filter(Boolean)
          .join(" "),
      };
    case "cpa-above-account":
      return {
        title: `Revisá ${name}: cada compra le cuesta de más`,
        body: [
          `Del ${win}, cada compra de ${name} costó ${v(pick(f, "Costo por compra de «"))},`,
          `${v(pick(f, `Costo por compra de ${name} frente`))} el costo por compra de la cuenta (${v(accountCpa)}).`,
          `Gastó ${v(pick(f, "Gasto de"))} para ${plural(pick(f, "Compras de"), "compra", "compras")}.`,
          "Revisá público y anuncio, o pasá parte de su presupuesto a una campaña que venda más barato.",
        ].join(" "),
      };
    case "scale-best-cpa":
      return {
        title: `Probá más presupuesto en ${name}`,
        body: [
          `Del ${win}, ${name} consiguió compras a ${v(pick(f, "Costo por compra de «"))},`,
          `por debajo de los ${v(accountCpa)} de la cuenta, con solo el ${v(pick(f, "Participación"))} del gasto`,
          `(${v(pick(f, "Gasto de"))}, ${plural(pick(f, "Compras de"), "compra", "compras")}).`,
          "Subile el presupuesto de a poco y mirá si el costo por compra se sostiene.",
        ].join(" "),
      };
    case "purchases-drop": {
      const now = f.evidence.find((e) => e.label === "Compras atribuidas a anuncios");
      const prev = f.evidence.find((e) => e.label === "Compras atribuidas a anuncios, período anterior");
      const tnNow = f.evidence.find((e) => e.label === "Pedidos cobrados en la tienda");
      const tnPrev = f.evidence.find((e) => e.label === "Pedidos cobrados en la tienda, período anterior");
      return {
        title: "Cayeron las compras que traen los anuncios",
        body: [
          `Del ${win} los anuncios trajeron ${plural(now, "compra", "compras")};`,
          `del ${formatWindow(prev!.window)}, ${v(prev)} (${v(pick(f, "Variación"))}).`,
          tnNow && tnPrev ? `En la tienda: ${plural(tnNow, "pedido cobrado", "pedidos cobrados")}, contra ${v(tnPrev)} antes.` : "",
          "Mirá primero si cambió algo en la tienda, el stock o los anuncios activos.",
        ]
          .filter(Boolean)
          .join(" "),
      };
    }
  }
}
