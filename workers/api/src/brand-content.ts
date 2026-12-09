// Spec 021: en modo API no hay contenido de ejemplo presentado como de la marca. Bandeja, agentes e informes
// salen de la base (recomendaciones de la spec 020, informes de la spec 013); módulos y agentes sin
// implementación quedan como catálogo del producto ("Próximamente"), sin cifras, sin corridas ni textos de una
// marca inventada.
import type { RecommendationRecord, ReportRecord } from "../../../src/repo/repository.ts";
import { agents as catalogAgents, modules as catalogModules } from "../../../web/src/data/content.ts";
import type {
  ActionItem,
  ActionStatus,
  AgentId,
  AgentInfo,
  DateRange,
  Evidence,
  ModuleId,
  ModuleInfo,
  ReportItem,
} from "../../../web/src/data/contract.ts";
import { toUnit } from "../../../web/src/data/recommendations.ts";
import { currentRecommendations } from "./recommendations.ts";

/** Los agentes con implementación (spec 020) y el agente de la base que corresponde a cada uno. */
export const REAL_AGENTS: Readonly<Record<string, AgentId>> = { "ads-analyst": "analista-ads", "store-analyst": "analista-tienda" };
const REAL_AGENT_IDS = Object.values(REAL_AGENTS);
/** Los módulos con datos reales (spec 021). El resto del catálogo va como "Próximamente". */
export const REAL_MODULES: readonly ModuleId[] = ["paid-growth", "store-conversion"];
const MODULE_OF: Record<string, ModuleId> = { "ads-analyst": "paid-growth", "store-analyst": "store-conversion" };
/** Con qué datos trabaja cada agente real: lo que de verdad lee, no la descripción del catálogo. */
const REAL_SOURCES: Partial<Record<AgentId, AgentInfo["sources"]>> = {
  "analista-ads": [
    { source: "meta", detail: "Gasto y compras atribuidas por campaña, día por día" },
    { source: "tiendanube", detail: "Pedidos cobrados, como contexto" },
  ],
  "analista-tienda": [{ source: "tiendanube", detail: "Pedidos con su estado, fecha y total" }],
};
const STATUS: Record<RecommendationRecord["status"], ActionStatus> = { proposed: "propuesto", approved: "aprobado", rejected: "rechazado" };

const DAY_MS = 86_400_000;
const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
/** Hora de Argentina (UTC−3), `YYYY-MM-DDTHH:mm`. */
const argentina = (iso: string) => {
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? iso.slice(0, 16) : new Date(ms - 3 * 3_600_000).toISOString().slice(0, 16);
};

function evidenceOf(r: RecommendationRecord): Evidence[] {
  return r.evidence.map((e) => ({ label: e.label, value: e.value, source: e.source, window: { ...e.window }, ...toUnit(e.unit) }));
}

/** Módulos: catálogo del producto. Activos solo los que tienen datos reales; ningún rótulo de ejemplo. */
export function modulesFor(): ModuleInfo[] {
  return catalogModules.map((m) => ({ ...m, status: REAL_MODULES.includes(m.id) ? "activo" : "proximamente" }));
}

/** La bandeja: las recomendaciones vigentes (spec 020) como acciones, con su estado real. */
export function actionsFor(recs: RecommendationRecord[]): ActionItem[] {
  return currentRecommendations(recs)
    .filter((r) => r.agent in REAL_AGENTS)
    .map((r) => ({
      id: r.id,
      title: r.title,
      moduleId: MODULE_OF[r.agent],
      agentId: REAL_AGENTS[r.agent],
      status: STATUS[r.status],
      proposedAt: argentina(r.createdAt).slice(0, 10),
      effect: r.body,
      evidence: evidenceOf(r),
    }));
}

/**
 * Agentes: nombre y rol del catálogo. Los reales con su última corrida guardada (la `createdAt` más nueva de sus
 * recomendaciones), lo que hizo y lo que recomienda; sin recomendaciones guardadas, sin corrida. Los demás,
 * "Próximamente", sin corrida, sin "qué hizo" ni recomendaciones.
 */
export function agentsFor(recs: RecommendationRecord[]): AgentInfo[] {
  const current = currentRecommendations(recs);
  return catalogAgents.map((a): AgentInfo => {
    const base = { id: a.id, name: a.name, role: a.role };
    if (!REAL_AGENT_IDS.includes(a.id)) {
      const status = a.status === "despues-del-curso" ? "despues-del-curso" : "proximamente";
      return { ...base, status, did: [], sources: [], recommendations: [] };
    }
    const agentKey = Object.keys(REAL_AGENTS).find((k) => REAL_AGENTS[k] === a.id)!;
    const all = recs.filter((r) => r.agent === agentKey);
    const mine = current.filter((r) => r.agent === agentKey);
    const last = all.map((r) => r.createdAt).sort().at(-1);
    const did: string[] = [];
    if (mine.length > 0) {
      const w: DateRange = { from: mine[0].windowStart, to: mine[0].windowEnd };
      did.push(`Revisó del ${w.from} al ${w.to}.`);
      did.push(`Propuso ${mine.length} ${mine.length === 1 ? "recomendación" : "recomendaciones"}.`);
    }
    return {
      ...base,
      status: "activo",
      ...(last ? { lastRunAt: argentina(last) } : {}),
      did,
      sources: REAL_SOURCES[a.id] ?? [],
      recommendations: mine.map((r) => ({ id: r.id, title: r.title, detail: r.body, evidence: evidenceOf(r), actionId: r.id })),
    };
  });
}

/**
 * Informes: los semanales generados (spec 013), del más nuevo al más viejo. El titular es la primera línea
 * del texto guardado y el resto va como cuerpo; los puntos salen de los números que guardó el proceso
 * semanal. Las semanas `skipped` no tienen texto y no se muestran.
 */
export function reportsFor(records: ReportRecord[]): ReportItem[] {
  return records
    .filter((r) => r.status === "generated" && r.body)
    .sort((a, b) => b.weekStart.localeCompare(a.weekStart))
    .map((r): ReportItem => {
      const lines = (r.body ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
      const f = r.facts;
      const window: DateRange = f.range?.from && f.range?.to ? { ...f.range } : { from: r.weekStart, to: addDays(r.weekStart, 6) };
      const highlights: ReportItem["highlights"] = [
        { text: "Ventas cobradas de la semana.", evidence: { label: "Ventas cobradas", value: f.sales, unit: "currency", currency: f.currency, source: "tiendanube", window } },
        { text: "Gasto en anuncios de la semana.", evidence: { label: "Gasto en anuncios", value: f.spend, unit: "currency", currency: f.currency, source: "meta", window } },
      ];
      if (f.purchases > 0 || f.spend > 0) {
        highlights.push({ text: "Compras atribuidas a los anuncios.", evidence: { label: "Compras atribuidas", value: f.purchases, unit: "count", source: "meta", window } });
      }
      return {
        id: `informe-${r.weekStart}`,
        title: "Informe semanal",
        period: window,
        createdAt: argentina(r.createdAt),
        headline: lines[0] ?? "",
        ...(lines.length > 1 ? { body: lines.slice(1).join("\n") } : {}),
        highlights,
      };
    });
}
