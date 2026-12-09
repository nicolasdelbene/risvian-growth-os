// Spec 020: las recomendaciones de los agentes que ve el panel. Solo lectura y cambio de estado: aprobar
// o rechazar nunca ejecuta nada en Meta ni en Tiendanube.
import type { RecommendationRecord } from "../../../src/repo/repository.ts";

export type RecStatus = RecommendationRecord["status"];
export const STATUSES: readonly RecStatus[] = ["proposed", "approved", "rejected"];
export const DECISIONS = ["approved", "rejected"] as const;
export type Decision = (typeof DECISIONS)[number];

/** Orden fijo entre agentes para desempatar la misma prioridad: primero la plata de Ads. Ver `decisions.md`. */
export const AGENT_ORDER = ["ads-analyst", "store-analyst"];

const agentRank = (a: string) => {
  const i = AGENT_ORDER.indexOf(a);
  return i < 0 ? AGENT_ORDER.length : i;
};

/** Orden del panel: prioridad del agente, luego el agente, luego el id. La primera `proposed` es la principal. */
export function sortRecommendations(xs: RecommendationRecord[]): RecommendationRecord[] {
  return [...xs].sort((a, b) => a.priority - b.priority || agentRank(a.agent) - agentRank(b.agent) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/**
 * Lo vigente: de cada agente, solo las de su ventana más reciente (la última corrida diaria). Las de
 * ventanas anteriores quedan en la base como historia y no se muestran.
 */
export function currentRecommendations(all: RecommendationRecord[], status?: RecStatus): RecommendationRecord[] {
  const latest = new Map<string, string>();
  for (const r of all) if ((latest.get(r.agent) ?? "") < r.windowStart) latest.set(r.agent, r.windowStart);
  return sortRecommendations(all.filter((r) => r.windowStart === latest.get(r.agent) && (!status || r.status === status)));
}

/** El id de la URL: `regla:AAAA-MM-DD:sujeto`, sin nada que no sea texto simple. */
export function parseRecommendationId(segment: string): string | null {
  let id: string;
  try {
    id = decodeURIComponent(segment);
  } catch {
    return null;
  }
  return id.length > 0 && id.length <= 200 && /^[\w.:\-]+$/.test(id) ? id : null;
}

export const isStatus = (s: string): s is RecStatus => (STATUSES as readonly string[]).includes(s);
export const isDecision = (s: unknown): s is Decision => typeof s === "string" && (DECISIONS as readonly string[]).includes(s);
