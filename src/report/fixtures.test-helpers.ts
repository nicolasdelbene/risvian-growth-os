import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { AdDay, Order } from "../types.ts";
import type { DateRange } from "./facts.ts";

const CASES = fileURLToPath(new URL("../../evals/cases/weekly/", import.meta.url));

export interface WeeklyCase {
  name: string;
  input: { orders: Order[]; adDays: AdDay[]; range: DateRange };
}

/** Los 6 casos sintéticos de `evals/cases/weekly/`. */
export function loadCases(): WeeklyCase[] {
  return readdirSync(CASES)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => ({ name: f.replace(/\.json$/, ""), input: JSON.parse(readFileSync(CASES + f, "utf8")).input }));
}

export function loadCase(name: string): WeeklyCase {
  const c = loadCases().find((x) => x.name === name);
  if (!c) throw new Error(`no existe el caso ${name}`);
  return c;
}
