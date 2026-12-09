// Spec 021: los textos del contenido de ejemplo que no son catálogo del producto. Si alguno aparece en modo
// API (respuesta o render), algo de ejemplo se mostró como si fuera de la marca. Solo lo usan los tests.
import { actions, agents, priority, reports } from "./content.ts";
import { campaignsFor } from "./series.ts";

/** Todo texto de ejemplo que no es catálogo del producto: si aparece, se mostró como de la marca. */
export function exampleStrings(): string[] {
  const out = new Set<string>();
  // Las etiquetas de evidencia ("Gasto sin compras") también son vocabulario del panel: no cuentan.
  for (const a of actions) [a.title, a.effect].forEach((s) => out.add(s));
  [priority.headline, priority.why, priority.weekLabel].forEach((s) => out.add(s));
  for (const r of reports) [r.title, r.headline, ...r.highlights.map((h) => h.text)].forEach((s) => out.add(s));
  for (const a of agents) {
    a.did.forEach((s) => out.add(s));
    a.sources.forEach((s) => out.add(s.detail));
    a.recommendations.forEach((r) => [r.title, r.detail].forEach((s) => out.add(s)));
    if (a.lastRunAt) out.add(a.lastRunAt);
  }
  for (const c of campaignsFor({ from: "2026-06-01", to: "2026-12-31" })) out.add(c.name);
  return [...out];
}

