import type { LlmClient } from "../../llm/client.ts";
import { parseReply } from "../ads-analyst/index.ts";
import type { Evidence } from "./evidence.ts";
import { analyze, type Analysis, type AnalyzeParams, type RuleId } from "./rules.ts";
import { buildPrompt, SYSTEM_PROMPT } from "./prompt.ts";
import { templateDraft, type Draft } from "./template.ts";

export { analyze, DEFAULT_THRESHOLDS, validOrder } from "./rules.ts";
export type { AnalyzeParams, Finding, FollowUp, Thresholds } from "./rules.ts";

export const AGENT = "store-analyst";
export const MAX_ATTEMPTS = 2;

/** Una recomendación propuesta. Nunca se ejecuta: la aprueba o rechaza una persona. Mismo contrato que el Analista de Ads. */
export interface Recommendation {
  id: string;
  agent: typeof AGENT;
  rule: RuleId;
  subject: string;
  title: string;
  body: string;
  priority: number;
  status: "proposed";
  evidence: Evidence[];
  windowStart: string;
  windowEnd: string;
  createdAt: string;
}

export interface StoreAnalysis {
  recommendations: Recommendation[];
  source: "ia" | "plantilla" | "sin-hallazgos";
  attempts: number;
  problems: string[];
  analysis: Analysis;
}

/** Clave de idempotencia: (marca, regla, inicio de ventana, sujeto). La marca la pone el repositorio. */
export const recommendationId = (rule: RuleId, windowStart: string, subject: string) => `${rule}:${windowStart}:${subject}`;

/**
 * Calcula los hallazgos de la tienda por código y, si hay IA, le pide redactarlos y priorizarlos. Si el
 * texto usa un número que no está en la evidencia reintenta una vez con el motivo; si vuelve a fallar,
 * o no hay IA, usa la plantilla. Nunca escribe en Tiendanube ni en ningún lado: solo devuelve propuestas.
 * La lista de pedidos a seguir queda en `analysis.findings[].followUp`, nunca en el prompt.
 */
export async function analyzeStore(args: {
  orders: unknown[];
  params: AnalyzeParams;
  llm?: LlmClient | null;
  now?: string;
}): Promise<StoreAnalysis> {
  const analysis = analyze(args.orders, args.params);
  const { findings, range } = analysis;
  const createdAt = args.now ?? new Date().toISOString();
  const build = (drafts: (Draft & { priority: number })[]): Recommendation[] =>
    findings
      .map((f, i): Recommendation => ({
        id: recommendationId(f.rule, range.from, f.subject),
        agent: AGENT,
        rule: f.rule,
        subject: f.subject,
        title: drafts[i].title,
        body: drafts[i].body,
        priority: drafts[i].priority,
        status: "proposed" as const,
        evidence: f.evidence,
        windowStart: range.from,
        windowEnd: range.to,
        createdAt,
      }))
      .sort((a, b) => a.priority - b.priority);

  if (findings.length === 0) return { recommendations: [], source: "sin-hallazgos", attempts: 0, problems: [], analysis };
  const template = () => build(findings.map((f, i) => ({ ...templateDraft(f), priority: i + 1 })));
  if (!args.llm) return { recommendations: template(), source: "plantilla", attempts: 0, problems: ["sin IA configurada"], analysis };

  const problems: string[] = [];
  let feedback: string[] | undefined;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    let reply: string;
    try {
      reply = await args.llm.complete(buildPrompt(findings, feedback), { system: SYSTEM_PROMPT });
    } catch (e) {
      problems.push(`intento ${attempt}: ${(e as Error).message}`);
      continue;
    }
    const r = parseReply(reply, findings);
    if ("drafts" in r) return { recommendations: build(r.drafts), source: "ia", attempts: attempt, problems, analysis };
    problems.push(...r.problems.map((p) => `intento ${attempt}: ${p}`));
    feedback = r.problems;
  }
  return { recommendations: template(), source: "plantilla", attempts: MAX_ATTEMPTS, problems, analysis };
}
