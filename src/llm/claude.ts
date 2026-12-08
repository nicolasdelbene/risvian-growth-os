import type { CompleteOptions, LlmClient } from "./client.ts";

export const ANTHROPIC_URL = "https://api.anthropic.com/v1/messages";
export const ANTHROPIC_VERSION = "2023-06-01";

/** Cliente sobre la API HTTP de Anthropic. El modelo llega por configuración, nunca del código. */
export function claudeClient(cfg: { apiKey: string; model: string; fetch: typeof fetch; maxTokens?: number }): LlmClient {
  if (!cfg.model) throw new Error("LLM: falta el modelo (LLM_MODEL)");
  if (!cfg.apiKey) throw new Error("LLM: falta la clave (ANTHROPIC_API_KEY)");
  return {
    async complete(prompt: string, opts: CompleteOptions = {}) {
      const body: Record<string, unknown> = {
        model: cfg.model,
        max_tokens: opts.maxTokens ?? cfg.maxTokens ?? 1024,
        messages: [{ role: "user", content: prompt }],
      };
      if (opts.system) body.system = opts.system;
      if (opts.temperature !== undefined) body.temperature = opts.temperature;
      let res: Response;
      try {
        res = await cfg.fetch(ANTHROPIC_URL, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-api-key": cfg.apiKey,
            "anthropic-version": ANTHROPIC_VERSION,
          },
          body: JSON.stringify(body),
        });
      } catch {
        throw new Error("LLM: no se pudo conectar");
      }
      if (!res.ok) throw new Error(`LLM: la API respondió ${res.status}`);
      const data = (await res.json().catch(() => null)) as { content?: { type: string; text?: string }[] } | null;
      const text = (data?.content ?? []).filter((c) => c.type === "text").map((c) => c.text ?? "").join("");
      if (!text) throw new Error("LLM: respuesta sin texto");
      return text;
    },
  };
}

/** Arma el cliente desde variables de entorno; nombra la variable que falta, nunca su valor. */
export function claudeFromEnv(env: Record<string, string | undefined>, f: typeof fetch): LlmClient {
  const missing = ["ANTHROPIC_API_KEY", "LLM_MODEL"].filter((k) => !env[k]);
  if (missing.length > 0) throw new Error(`Faltan variables de entorno: ${missing.join(", ")}`);
  const maxTokens = env.LLM_MAX_TOKENS ? Number(env.LLM_MAX_TOKENS) : undefined;
  return claudeClient({ apiKey: env.ANTHROPIC_API_KEY!, model: env.LLM_MODEL!, fetch: f, maxTokens });
}
