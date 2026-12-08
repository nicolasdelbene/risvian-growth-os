// Rutas del panel, en el hash: `#/prioridad`, `#/modulos/paid-growth`, `#/agentes/evaluador`.
import type { AgentId, ModuleId } from "../data/contract.ts";

export const MODULE_IDS: ModuleId[] = [
  "social-growth",
  "paid-growth",
  "store-conversion",
  "seo-discovery",
  "customer-lifecycle",
  "merchandising",
  "retention",
  "profit-intelligence",
];

export const AGENT_IDS: AgentId[] = [
  "orquestador",
  "analista-ads",
  "analista-tienda",
  "estratega",
  "investigador",
  "evaluador",
  "creativo",
];

export type Route =
  | { name: "prioridad" }
  | { name: "resumen" }
  | { name: "informes" }
  | { name: "alertas" }
  | { name: "historial" }
  | { name: "bandeja" }
  | { name: "agentes" }
  | { name: "agente"; id: AgentId }
  | { name: "modulo"; id: ModuleId };

const SIMPLE = ["prioridad", "resumen", "informes", "alertas", "historial", "bandeja", "agentes"] as const;

export function parseRoute(hash: string): Route {
  const [head, id] = hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  if (head === "modulos" && MODULE_IDS.includes(id as ModuleId)) return { name: "modulo", id: id as ModuleId };
  if (head === "agentes" && id && AGENT_IDS.includes(id as AgentId)) return { name: "agente", id: id as AgentId };
  if ((SIMPLE as readonly string[]).includes(head) && !id) return { name: head as (typeof SIMPLE)[number] };
  return { name: "prioridad" };
}

export function href(route: Route): string {
  if (route.name === "modulo") return `#/modulos/${route.id}`;
  if (route.name === "agente") return `#/agentes/${route.id}`;
  return `#/${route.name}`;
}
