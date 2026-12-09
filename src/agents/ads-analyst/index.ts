import type { LlmClient } from "../../llm/client.ts";
import { wordCount } from "../../report/verify.ts";
import type { Evidence } from "./evidence.ts";
import { inventedNumbers } from "./evidence.ts";
import { analyze, type Analysis, type AnalyzeParams, type Finding, type RuleId } from "./rules.ts";
import { buildPrompt, MAX_BODY_WORDS, SYSTEM_PROMPT } from "./prompt.ts";
import { templateDraft, type Draft } from "./template.ts";

export { analyze, DEFAULT_THRESHOLDS } from "./rules.ts";
export type { AnalyzeParams, Finding, Thresholds } from "./rules.ts";

export const AGENT = "ads-analyst";
export const MAX_ATTEMPTS = 2;

/** Una recomendación propuesta. Nunca se ejecuta: la aprueba o rechaza una persona. */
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

export interface AdsAnalysis {
  recommendations: Recommendation[];
  source: "ia" | "plantilla" | "sin-hallazgos";
  attempts: number;
  problems: string[];
  analysis: Analysis;
}

/** Clave de idempotencia: (marca, regla, inicio de ventana, sujeto). La marca la pone el repositorio. */
export const recommendationId = (rule: RuleId, windowStart: string, subject: string) => `${rule}:${windowStart}:${subject}`;

export interface LlmDraft extends Draft {
  priority: number;
}

/** Lee y valida la respuesta de la IA. Devuelve los textos por índice de hallazgo, o los problemas. */
export function parseReply(reply: string, findings: Pick<Finding, "evidence">[]): { drafts: LlmDraft[] } | { problems: string[] } {
  const start = reply.indexOf("{");
  const end = reply.lastIndexOf("}");
  let data: unknown;
  try {
    data = JSON.parse(reply.slice(start, end + 1));
  } catch {
    return { problems: ["la respuesta no es JSON válido"] };
  }
  const list = (data as { recomendaciones?: unknown })?.recomendaciones;
  if (!Array.isArray(list)) return { problems: ['falta la lista "recomendaciones"'] };
  const problems: string[] = [];
  const drafts: (LlmDraft | undefined)[] = findings.map(() => undefined);
  for (const item of list as Record<string, unknown>[]) {
    const idx = typeof item?.id === "string" && /^r\d+$/.test(item.id) ? Number(item.id.slice(1)) - 1 : -1;
    if (idx < 0 || idx >= findings.length || drafts[idx]) {
      problems.push(`id desconocido o repetido: ${String(item?.id)}`);
      continue;
    }
    const title = typeof item.titulo === "string" ? item.titulo.trim() : "";
    const body = typeof item.cuerpo === "string" ? item.cuerpo.trim() : "";
    const priority = item.prioridad;
    if (!title || !body) problems.push(`${item.id}: falta título o cuerpo`);
    if (wordCount(body) > MAX_BODY_WORDS) problems.push(`${item.id}: el cuerpo tiene ${wordCount(body)} palabras; el máximo es ${MAX_BODY_WORDS}`);
    const invented = inventedNumbers(`${title}\n${body}`, findings[idx].evidence);
    if (invented.length > 0) problems.push(`${item.id}: números que no están en su evidencia: ${invented.join(", ")}`);
    drafts[idx] = { title, body, priority: Number(priority) };
  }
  drafts.forEach((d, i) => {
    if (!d) problems.push(`falta la recomendación r${i + 1}`);
  });
  const prios = drafts.map((d) => d?.priority).sort((a, b) => (a ?? 0) - (b ?? 0));
  if (!prios.every((p, i) => p === i + 1)) problems.push(`las prioridades tienen que ser 1 a ${findings.length}, cada una una vez`);
  return problems.length > 0 ? { problems } : { drafts: drafts as LlmDraft[] };
}

/**
 * Calcula los hallazgos por código y, si hay IA, le pide redactarlos y priorizarlos. Si el texto
 * usa un número que no está en la evidencia reintenta una vez con el motivo; si vuelve a fallar, o
 * no hay IA, usa la plantilla. Nunca escribe en Meta ni en ningún lado: solo devuelve propuestas.
 */
export async function analyzeAds(args: {
  adDays: unknown[];
  orders: unknown[];
  params: AnalyzeParams;
  llm?: LlmClient | null;
  now?: string;
}): Promise<AdsAnalysis> {
  const analysis = analyze(args.adDays, args.orders, args.params);
  const { findings, range } = analysis;
  const createdAt = args.now ?? new Date().toISOString();
  const build = (drafts: (Draft & { priority: number })[]): Recommendation[] =>
    findings
      .map((f, i) => ({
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
