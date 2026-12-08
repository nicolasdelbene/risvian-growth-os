import { useCallback, useEffect, useState } from "react";
import type { DashboardData, DateRange } from "../data/contract.ts";
import type { DataProvider } from "../data/provider.ts";

export type Load<T> =
  | { status: "loading" }
  | { status: "error"; message: string; kind?: string }
  | { status: "ready"; data: T };

/** El estado de error de una carga fallida; conserva el `kind` de los errores del API. */
export function toLoadError(e: unknown): Load<never> {
  const kind = e instanceof Error && "kind" in e && typeof e.kind === "string" ? e.kind : undefined;
  return { status: "error", message: e instanceof Error ? e.message : "Error desconocido", ...(kind ? { kind } : {}) };
}

export function useDashboard(
  provider: DataProvider,
  brandId: string,
  range: DateRange,
): { state: Load<DashboardData>; retry: () => void } {
  const [state, setState] = useState<Load<DashboardData>>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    setState({ status: "loading" });
    provider
      .load(brandId, range)
      .then((data) => alive && setState({ status: "ready", data }))
      .catch((e: unknown) => alive && setState(toLoadError(e)));
    return () => {
      alive = false;
    };
  }, [provider, brandId, range.from, range.to, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { state, retry };
}
