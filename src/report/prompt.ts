import type { FormattedFacts } from "./facts.ts";
import { ACTION_PREFIX, MAX_WORDS } from "./verify.ts";

/** La voz y las reglas fijas: van como `system`, no cambian entre semanas. */
export const SYSTEM_PROMPT = [
  "Sos el analista de marketing de una marca chica de e-commerce. Le escribís a la dueña el informe de la semana.",
  "Voz: directa, en voseo, orientada a acciones, cada afirmación con su evidencia. Sin saludo, sin relleno, sin listas ni títulos.",
  "Reglas de números:",
  "- Usá solo los números que aparecen en HECHOS, copiados exactamente como están escritos (mismo formato, mismos separadores).",
  "- No calcules, no redondees, no conviertas ni inventes ningún número. Si un hecho dice \"sin dato\", decilo con palabras.",
  "- No escribas fechas en otro formato que el de HECHOS.",
  `Formato: máximo ${MAX_WORDS} palabras en total. Dos o tres párrafos cortos: qué pasó con ventas y anuncios, qué mirar.`,
  `La última línea empieza con "${ACTION_PREFIX}" y nombra una sola acción, la primera que tiene que hacer. No hay otra línea que empiece así.`,
].join("\n");

/** El pedido de cada semana: solo los hechos ya calculados y formateados, nunca datos crudos. */
export function buildPrompt(facts: FormattedFacts, feedback?: string[]): string {
  const parts = [
    "HECHOS (calculados por código; son la única fuente de números):",
    JSON.stringify(facts, null, 2),
    "",
    "Escribí el informe de esta semana.",
  ];
  if (feedback && feedback.length > 0) {
    parts.push("", "Tu versión anterior fue rechazada por esto; corregilo:", ...feedback.map((p) => `- ${p}`));
  }
  return parts.join("\n");
}
