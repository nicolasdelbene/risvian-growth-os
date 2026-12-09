import type { Repository } from "../../../src/repo/repository.ts";
import type { SentStore } from "../../../src/delivery/store.ts";
import { syncBrand } from "../../../src/sync.ts";
import { detect } from "../../../src/alerts/spend-without-purchases.ts";
import { renderAlert } from "../../../src/render.ts";
import { deliver, type DeliverResult } from "../../../src/delivery/notifier.ts";
import { fetchOrders } from "../../../src/connectors/tiendanube.ts";
import { fetchAdDays } from "../../../src/connectors/meta.ts";
import { isAuthError } from "../../../src/connectors/http.ts";
import type { ActiveBrand, BrandDirectory, Source } from "./directory.ts";
import { loadBrandCredentials } from "./credentials.ts";
import { buildNotifiers, reconnectText, type ChannelEnv } from "./notify.ts";
import { runAgents, type AgentKey, type AgentOutcome, type Analysts } from "./agents.ts";
import type { LlmClient } from "../../../src/llm/client.ts";

export const ALERT_KIND = "spend-without-purchases";
const DETECT = { minSpend: 10, windowDays: 7 };

export interface RunDeps {
  directory: BrandDirectory;
  repo: Repository;
  sentStore: (brandId: string) => SentStore;
  /** `CRED_ENC_KEY`. */
  key: string;
  channels: ChannelEnv;
  fetch: typeof fetch;
  now?: () => Date;
  log?: (line: string) => void;
  days?: number;
  /** Redacción de los agentes (spec 020). Sin cliente, plantilla. */
  llm?: LlmClient | null;
  /** Secretos extra que nunca van a un log (por ejemplo `ANTHROPIC_API_KEY`). */
  secrets?: string[];
  /** Solo para tests: reemplaza a los analistas. */
  analysts?: Analysts;
}

export type Outcome = "enviado" | "ya-enviado" | "sin-texto" | "omitido";

export interface BrandResult {
  brandId: string;
  sync: "ok" | "error";
  needsReconnect: Source[];
  reconnectNotice: Outcome;
  alert: Outcome;
  /** Recomendaciones guardadas por agente, `omitido` o `error` (spec 020). */
  agents: Record<AgentKey, AgentOutcome>;
  error?: string;
}

const NO_AGENTS: Record<AgentKey, AgentOutcome> = { ads: "omitido", store: "omitido" };

const outcome = (r: DeliverResult): Outcome => (r.sent ? "enviado" : r.skipped === "ya-enviado" ? "ya-enviado" : "sin-texto");

/** Quita de un texto cualquier valor secreto conocido. Última barrera antes de un log o un resultado. */
export function redact(text: string, secrets: string[]): string {
  let out = text;
  for (const s of secrets) if (s && s.length >= 4) out = out.split(s).join("***");
  return out;
}

/** Corre cada marca activa aislada: el fallo de una queda en su resultado y en `sync_runs`, y las demás siguen. */
export async function runAllBrands(deps: RunDeps): Promise<BrandResult[]> {
  const now = deps.now ?? (() => new Date());
  const log = deps.log ?? (() => {});
  const secrets = [deps.key, deps.channels.TELEGRAM_BOT_TOKEN ?? "", deps.channels.RESEND_API_KEY ?? "", ...(deps.secrets ?? [])];
  const results: BrandResult[] = [];
  for (const brand of await deps.directory.listActiveBrands()) {
    const brandSecrets = [...secrets, brand.notify.telegram?.chatId ?? "", brand.notify.email?.to ?? ""];
    let r: BrandResult;
    try {
      r = await runBrand(brand, deps, now, brandSecrets);
    } catch (e) {
      r = { brandId: brand.brandId, sync: "error", needsReconnect: [], reconnectNotice: "omitido", alert: "omitido", agents: { ...NO_AGENTS }, error: (e as Error).message };
    }
    if (r.error) r.error = redact(r.error, brandSecrets);
    results.push(r);
    log(
      redact(
        `marca ${r.brandId}: sync ${r.sync} · reconexión ${r.needsReconnect.join("+") || "no"} (${r.reconnectNotice}) · alerta ${r.alert}` +
          ` · agentes ads ${r.agents.ads}, tienda ${r.agents.store}` +
          (r.error ? ` · error: ${r.error}` : ""),
        brandSecrets,
      ),
    );
  }
  return results;
}

async function runBrand(brand: ActiveBrand, deps: RunDeps, now: () => Date, secrets: string[]): Promise<BrandResult> {
  const startedAt = now();
  const today = startedAt.toISOString().slice(0, 10);
  const r: BrandResult = { brandId: brand.brandId, sync: "error", needsReconnect: [], reconnectNotice: "omitido", alert: "omitido", agents: { ...NO_AGENTS } };

  const creds = await loadBrandCredentials(deps.directory, deps.key, brand.brandId);
  if (!creds.tiendanube || !creds.meta) {
    const error = creds.problems.join("; ");
    await deps.repo.recordSync(brand.brandId, {
      id: startedAt.toISOString(),
      startedAt: startedAt.toISOString(),
      finishedAt: now().toISOString(),
      status: "error",
      orders: 0,
      adDays: 0,
      error,
    });
    return { ...r, error };
  }
  secrets.push(creds.tiendanube.token, creds.meta.token);

  // Cada lectura anota si terminó bien o si la credencial fue rechazada; syncBrand se traga el error.
  const read: Record<Source, "ok" | "auth" | "error"> = { tiendanube: "error", meta: "error" };
  const track = async <T>(source: Source, p: () => Promise<T>): Promise<T> => {
    try {
      const v = await p();
      read[source] = "ok";
      return v;
    } catch (e) {
      read[source] = isAuthError(e) ? "auth" : "error";
      throw e;
    }
  };
  const run = await syncBrand(
    {
      brandId: brand.brandId,
      tiendanube: { storeId: creds.tiendanube.id, token: creds.tiendanube.token },
      meta: { accountId: creds.meta.id, token: creds.meta.token },
    },
    {
      repo: deps.repo,
      now,
      days: deps.days,
      fetchOrders: (a) => track("tiendanube", () => fetchOrders({ ...a, fetch: deps.fetch })),
      fetchAdDays: (a) => track("meta", () => fetchAdDays({ ...a, fetch: deps.fetch })),
    },
  );
  r.sync = run.status;
  if (run.error) r.error = run.error;

  const at = now().toISOString();
  for (const source of ["tiendanube", "meta"] as const) {
    if (read[source] === "auth") {
      r.needsReconnect.push(source);
      await deps.directory.setCredentialStatus(brand.brandId, source, "needs_reconnect", at);
    } else if (read[source] === "ok" && creds[source]!.status === "needs_reconnect") {
      await deps.directory.setCredentialStatus(brand.brandId, source, "ok", at);
    }
  }

  const notifiers = buildNotifiers(brand.notify, deps.channels, deps.fetch);
  const store = deps.sentStore(brand.brandId);
  const problems: string[] = [];

  if (r.needsReconnect.length > 0) {
    try {
      r.reconnectNotice = outcome(await deliver(reconnectText(brand.name, r.needsReconnect), notifiers, store, { today }));
    } catch (e) {
      problems.push(`aviso de reconexión: ${(e as Error).message}`);
    }
  }

  // Sin lectura fresca de Meta no se detecta: con datos viejos el aviso se repetiría cada día.
  if (read.meta === "ok") {
    const adDays = (await deps.repo.listAdDays(brand.brandId)).filter((d) => d.date < today);
    const text = renderAlert(detect(adDays, DETECT));
    if (text === null) {
      r.alert = "sin-texto";
    } else {
      await deps.repo.saveAlerts(brand.brandId, [{ id: `${ALERT_KIND}:${today}`, kind: ALERT_KIND, body: text, createdAt: at }]);
      try {
        r.alert = outcome(await deliver(text, notifiers, store, { today }));
      } catch (e) {
        problems.push(`alerta: ${(e as Error).message}`);
      }
    }
  }

  // Spec 020: después del aviso, los agentes proponen sobre lo guardado. Uno que falla no frena al otro
  // ni al aviso, que ya salió. Sin lectura fresca de su fuente, el agente no corre (mismo criterio que la alerta).
  try {
    const step = await runAgents({
      brandId: brand.brandId,
      repo: deps.repo,
      today,
      nowIso: at,
      run: { ads: read.meta === "ok", store: read.tiendanube === "ok" },
      llm: deps.llm,
      analysts: deps.analysts,
    });
    r.agents = step.outcomes;
    problems.push(...step.problems);
  } catch (e) {
    r.agents = { ads: "error", store: "error" };
    problems.push(`agentes: ${(e as Error).message}`);
  }

  if (problems.length > 0) r.error = [r.error, ...problems].filter(Boolean).join("; ");
  return r;
}
