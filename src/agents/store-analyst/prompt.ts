import type { Finding, RuleId } from "./rules.ts";
import { formatValue, formatWindow, sourceName } from "./evidence.ts";

/** Qué detectó cada regla, en palabras. Es lo único de la regla que ve la IA: nunca su id. */
export const RULE_TEXT: Record<RuleId, string> = {
  "pending-rate": "Muchos pedidos de la ventana quedaron pendientes de pago: hay pagos que no se concretan.",
  "ticket-drop": "El ticket promedio de los pedidos cobrados cayó fuerte contra el período anterior.",
  "paid-orders-drop": "Los pedidos cobrados cayeron fuerte contra el período anterior.",
  "stale-pending-orders": "Hay pedidos pendientes de pago de hace varios días: conviene seguirlos uno por uno.",
};

// El límite lo aplica `parseReply`, compartido con el Analista de Ads.
export { MAX_BODY_WORDS } from "../ads-analyst/prompt.ts";
import { MAX_BODY_WORDS } from "../ads-analyst/prompt.ts";

export const SYSTEM_PROMPT = [
  "Sos el analista de la tienda online de una marca chica de e-commerce. Le escribís a la dueña recomendaciones concretas sobre su tienda.",
  "Voz: directa, en voseo, orientada a una acción por recomendación. Sin saludo ni relleno.",
  "Reglas de números:",
  "- Usá solo los números que aparecen en la evidencia de ESA recomendación, copiados exactamente como están escritos.",
  "- No calcules, no redondees, no conviertas ni inventes ningún número.",
  "Nunca propongas que vos vas a ejecutar algo: la persona decide y lo hace.",
  "Respondé solo con JSON, sin texto alrededor, con esta forma:",
  '{"recomendaciones":[{"id":"r1","titulo":"...","cuerpo":"...","prioridad":1}]}',
  `- Una entrada por hallazgo, con su mismo id. "titulo": una línea con la acción. "cuerpo": hasta ${MAX_BODY_WORDS} palabras, con la evidencia y por qué tiene esa prioridad.`,
  '- "prioridad": 1 es lo primero que tiene que hacer; usá cada número de 1 a la cantidad de hallazgos una sola vez.',
].join("\n");

/** El hallazgo como lo ve la IA: id local, qué pasó y la evidencia ya escrita. Sin datos crudos ni pedidos. */
export function promptFinding(f: Finding, i: number) {
  return {
    id: `r${i + 1}`,
    hallazgo: RULE_TEXT[f.rule],
    sobre: "toda la tienda",
    prioridadSugerida: i + 1,
    evidencia: f.evidence.map((e) => ({
      dato: e.label,
      valor: formatValue(e),
      fuente: sourceName(e.source),
      ventana: formatWindow(e.window),
    })),
  };
}

export function buildPrompt(findings: Finding[], feedback?: string[]): string {
  const parts = [
    "HALLAZGOS (calculados por código; su evidencia es la única fuente de números):",
    JSON.stringify(findings.map(promptFinding), null, 2),
    "",
    "Redactá una recomendación por hallazgo y ordenalas por prioridad.",
  ];
  if (feedback && feedback.length > 0) {
    parts.push("", "Tu versión anterior fue rechazada por esto; corregilo:", ...feedback.map((p) => `- ${p}`));
  }
  return parts.join("\n");
}
