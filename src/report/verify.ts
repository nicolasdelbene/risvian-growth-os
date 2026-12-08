import type { FormattedFacts } from "./facts.ts";

/** Un número tal como aparece escrito: dígitos con `.` o `,` entre dígitos. El signo y `$`/`%` no cuentan. */
const NUMBER = /\d+(?:[.,]\d+)*/g;

export const MAX_WORDS = 180;
export const ACTION_PREFIX = "Acción prioritaria:";

export function numbersIn(text: string): string[] {
  return text.match(NUMBER) ?? [];
}

/** Todos los números que el texto puede usar: los de los hechos formateados, incluidos fechas y nombres de campañas. */
export function allowedNumbers(facts: FormattedFacts): Set<string> {
  const out = new Set<string>();
  const walk = (v: unknown) => {
    if (typeof v === "string") for (const n of numbersIn(v)) out.add(n);
    else if (v && typeof v === "object") for (const x of Object.values(v)) walk(x);
  };
  walk(facts);
  return out;
}

export const wordCount = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;

/** La última línea no vacía es la acción prioritaria y es la única. */
export function endsWithOneAction(text: string): boolean {
  const lines = text.trim().split("\n").map((l) => l.trim()).filter(Boolean);
  const last = lines.at(-1) ?? "";
  const count = lines.filter((l) => l.startsWith(ACTION_PREFIX)).length;
  return last.startsWith(ACTION_PREFIX) && last.length > ACTION_PREFIX.length + 1 && count === 1;
}

export interface Verdict {
  ok: boolean;
  invented: string[];
  problems: string[];
}

/** Rechaza el texto si usa un número que no está en los hechos, se pasa de palabras o no cierra con una acción. */
export function verify(text: string, facts: FormattedFacts): Verdict {
  const allowed = allowedNumbers(facts);
  const invented = [...new Set(numbersIn(text).filter((n) => !allowed.has(n)))];
  const problems: string[] = [];
  if (invented.length > 0) problems.push(`números que no están en los hechos: ${invented.join(", ")}`);
  if (wordCount(text) > MAX_WORDS) problems.push(`tiene ${wordCount(text)} palabras; el máximo es ${MAX_WORDS}`);
  if (!endsWithOneAction(text)) problems.push(`no termina con una sola línea "${ACTION_PREFIX} ..."`);
  return { ok: problems.length === 0, invented, problems };
}
