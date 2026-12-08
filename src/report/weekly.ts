import type { AdDay, Order } from "../types.ts";
import type { LlmClient } from "../llm/client.ts";
import { formatFacts, weeklyFacts, type DateRange, type WeeklyFacts } from "./facts.ts";
import { buildPrompt, SYSTEM_PROMPT } from "./prompt.ts";
import { verify } from "./verify.ts";
import { templateReport } from "./template.ts";

export const MAX_ATTEMPTS = 2;

export interface WeeklyReport {
  text: string;
  source: "ia" | "plantilla";
  attempts: number;
  problems: string[];
  facts: WeeklyFacts;
}

/**
 * Calcula los hechos, pide el texto a la IA y lo verifica. Si falla la verificación reintenta una vez
 * con el motivo; si vuelve a fallar (o la IA no responde) devuelve el informe de plantilla.
 */
export async function weeklyReport(args: {
  orders: Order[];
  adDays: AdDay[];
  range: DateRange;
  llm: LlmClient;
}): Promise<WeeklyReport> {
  const facts = weeklyFacts(args.orders, args.adDays, args.range);
  const formatted = formatFacts(facts);
  const problems: string[] = [];
  let feedback: string[] | undefined;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    let text: string;
    try {
      text = (await args.llm.complete(buildPrompt(formatted, feedback), { system: SYSTEM_PROMPT })).trim();
    } catch (e) {
      problems.push(`intento ${attempt}: ${(e as Error).message}`);
      continue;
    }
    const v = verify(text, formatted);
    if (v.ok) return { text, source: "ia", attempts: attempt, problems, facts };
    problems.push(...v.problems.map((p) => `intento ${attempt}: ${p}`));
    feedback = v.problems;
  }
  return { text: templateReport(facts), source: "plantilla", attempts: MAX_ATTEMPTS, problems, facts };
}
