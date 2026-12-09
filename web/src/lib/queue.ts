// Decisiones de la bandeja. Solo cambian un estado en memoria: nada sale del panel.
import type { ActionItem, ActionStatus } from "../data/contract.ts";

export type Decision = "aprobado" | "rechazado";
export type Decisions = Record<string, Decision>;

/** Registra la decisión sobre una acción propuesta. Las que no están propuestas no cambian. */
export function decide(decisions: Decisions, actions: ActionItem[], id: string, decision: Decision): Decisions {
  const a = actions.find((x) => x.id === id);
  if (!a || a.status !== "propuesto") return decisions;
  return { ...decisions, [id]: decision };
}

/** Deshace una decisión tomada en esta sesión: la acción vuelve a "propuesto". */
export function undo(decisions: Decisions, id: string): Decisions {
  const next = { ...decisions };
  delete next[id];
  return next;
}

export function applyDecisions(actions: ActionItem[], decisions: Decisions): ActionItem[] {
  return actions.map((a) => (decisions[a.id] ? { ...a, status: decisions[a.id] as ActionStatus } : a));
}

export function pending(actions: ActionItem[]): ActionItem[] {
  return actions.filter((a) => a.status === "propuesto");
}

export const STATUS_LABEL: Record<ActionStatus, string> = {
  propuesto: "Propuesto",
  aprobado: "Aprobado",
  rechazado: "Rechazado",
  midiendo: "Midiendo",
};

/**
 * Contador "Aprobar N": solo con pendientes reales. En el fixture, las acciones propuestas; en modo API las
 * acciones son de ejemplo y no se cuentan: cuenta las recomendaciones reales `proposed` (spec 020), o nada
 * mientras no llegaron.
 */
export function pendingBadge(demo: boolean, actions: ActionItem[], real: { status: string }[] | null = null): number | null {
  if (demo) return pending(actions).length;
  return real ? real.filter((r) => r.status === "proposed" || r.status === "propuesto").length : null;
}

const REC_STATUS: Record<string, ActionStatus> = { proposed: "propuesto", approved: "aprobado", rejected: "rechazado" };

/**
 * Spec 021, modo API: la bandeja son las recomendaciones reales. Después de decidir, el estado que devolvió
 * el API (`real`) reemplaza al que trajo el panel; sin esa lista, las acciones quedan como llegaron.
 */
export function applyRecStatuses(actions: ActionItem[], real: { id: string; status: string }[] | null): ActionItem[] {
  if (!real) return actions;
  const by = new Map(real.map((r) => [r.id, REC_STATUS[r.status]]));
  return actions.map((a) => (by.get(a.id) ? { ...a, status: by.get(a.id)! } : a));
}
