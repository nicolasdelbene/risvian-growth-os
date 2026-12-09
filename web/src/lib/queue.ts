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

/** Contador de la bandeja: solo con acciones reales. En modo API las acciones son de ejemplo y no se cuentan. */
export function pendingBadge(demo: boolean, actions: ActionItem[]): number | null {
  return demo ? pending(actions).length : null;
}
