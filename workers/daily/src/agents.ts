// Paso de agentes del proceso diario (spec 020): Analista de Ads y Analista de tienda sobre lo ya guardado.
// Solo proponen: guardan recomendaciones `proposed` con `saveRecommendations` (idempotente). Nada sale a Meta
// ni a Tiendanube. Cada agente va aislado: si uno falla, el otro y el resto de la corrida siguen.
import type { Repository } from "../../../src/repo/repository.ts";
import type { LlmClient } from "../../../src/llm/client.ts";
import { analyzeAds } from "../../../src/agents/ads-analyst/index.ts";
import { analyzeStore } from "../../../src/agents/store-analyst/index.ts";

/** Días de la ventana: los últimos 30 completos, hasta el día anterior a la corrida (UTC). */
export const AGENT_WINDOW_DAYS = 30;

export type AgentKey = "ads" | "store";
/** Cuántas recomendaciones se guardaron, `omitido` sin datos frescos de su fuente, o `error`. */
export type AgentOutcome = number | "omitido" | "error";

export interface Analysts {
  ads: typeof analyzeAds;
  store: typeof analyzeStore;
}

export const DEFAULT_ANALYSTS: Analysts = { ads: analyzeAds, store: analyzeStore };

const shift = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** `today` es el día UTC de la corrida; la ventana termina el día anterior. */
export function agentWindow(today: string): { from: string; to: string } {
  return { from: shift(today, -AGENT_WINDOW_DAYS), to: shift(today, -1) };
}

export interface AgentStepArgs {
  brandId: string;
  repo: Repository;
  today: string;
  nowIso: string;
  /** Qué agentes tienen datos frescos hoy: sin lectura nueva de su fuente no corren. */
  run: Record<AgentKey, boolean>;
  llm?: LlmClient | null;
  analysts?: Analysts;
}

export async function runAgents(a: AgentStepArgs): Promise<{ outcomes: Record<AgentKey, AgentOutcome>; problems: string[] }> {
  const analysts = a.analysts ?? DEFAULT_ANALYSTS;
  const range = agentWindow(a.today);
  const outcomes: Record<AgentKey, AgentOutcome> = { ads: "omitido", store: "omitido" };
  const problems: string[] = [];
  if (!a.run.ads && !a.run.store) return { outcomes, problems };
  const orders = await a.repo.listOrders(a.brandId);

  if (a.run.ads) {
    try {
      const adDays = await a.repo.listAdDays(a.brandId);
      const out = await analysts.ads({ adDays, orders, params: { range }, llm: a.llm ?? null, now: a.nowIso });
      await a.repo.saveRecommendations(a.brandId, out.recommendations);
      outcomes.ads = out.recommendations.length;
    } catch (e) {
      outcomes.ads = "error";
      problems.push(`analista de ads: ${(e as Error).message}`);
    }
  }
  if (a.run.store) {
    try {
      const out = await analysts.store({ orders, params: { range }, llm: a.llm ?? null, now: a.nowIso });
      await a.repo.saveRecommendations(a.brandId, out.recommendations);
      outcomes.store = out.recommendations.length;
    } catch (e) {
      outcomes.store = "error";
      problems.push(`analista de tienda: ${(e as Error).message}`);
    }
  }
  return { outcomes, problems };
}
