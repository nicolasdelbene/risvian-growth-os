import { useCallback, useEffect, useMemo, useState } from "react";
import {
  DECIDE_ERROR,
  replaceRecommendation,
  toAgentRec,
  type AgentRec,
  type ApiRecommendation,
  type RecDecision,
  type RecommendationsSource,
} from "../data/recommendations.ts";
import type { RecsPanel } from "../screens/Prioridad.tsx";
import { toLoadError, type Load } from "./useDashboard.ts";

/**
 * Spec 020: carga las recomendaciones reales una vez por panel y manda cada decisión al API. La pantalla
 * muestra el estado que devolvió la base (también en un 409: el estado actual), nunca uno supuesto.
 */
export function useRecommendations(source: RecommendationsSource | null): { raw: ApiRecommendation[] | null; panel: RecsPanel | undefined } {
  const [state, setState] = useState<Load<ApiRecommendation[]>>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!source) return;
    let alive = true;
    setState({ status: "loading" });
    source
      .list()
      .then((data) => alive && setState({ status: "ready", data }))
      .catch((e: unknown) => alive && setState(toLoadError(e)));
    return () => {
      alive = false;
    };
  }, [source, attempt]);

  const onDecide = useCallback(
    (id: string, decision: RecDecision) => {
      if (!source) return;
      setBusy(id);
      setError(null);
      source
        .decide(id, decision)
        .then((rec) => setState((prev) => (prev.status === "ready" ? { status: "ready", data: replaceRecommendation(prev.data, rec) } : prev)))
        .catch(() => setError(DECIDE_ERROR))
        .finally(() => setBusy(null));
    },
    [source],
  );
  const onRetry = useCallback(() => setAttempt((n) => n + 1), []);

  const panel = useMemo<RecsPanel | undefined>(() => {
    if (!source) return undefined;
    const mapped: Load<AgentRec[]> = state.status === "ready" ? { status: "ready", data: state.data.map(toAgentRec) } : state;
    return { state: mapped, busy, error, onDecide, onRetry };
  }, [source, state, busy, error, onDecide, onRetry]);

  return { raw: source && state.status === "ready" ? state.data : null, panel };
}
