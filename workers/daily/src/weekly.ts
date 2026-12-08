import type { ReportRecord, Repository } from "../../../src/repo/repository.ts";
import type { LlmClient } from "../../../src/llm/client.ts";
import type { SentStore } from "../../../src/delivery/store.ts";
import { syncBrand } from "../../../src/sync.ts";
import { deliver } from "../../../src/delivery/notifier.ts";
import { fetchOrders } from "../../../src/connectors/tiendanube.ts";
import { fetchAdDays } from "../../../src/connectors/meta.ts";
import { weeklyFacts, type DateRange } from "../../../src/report/facts.ts";
import { templateReport } from "../../../src/report/template.ts";
import { weeklyReport } from "../../../src/report/weekly.ts";
import type { ActiveBrand, BrandDirectory } from "./directory.ts";
import { loadBrandCredentials } from "./credentials.ts";
import { buildNotifiers, type ChannelEnv } from "./notify.ts";
import { redact } from "./run.ts";

export interface WeeklyDeps {
  directory: BrandDirectory;
  repo: Repository;
  /** `CRED_ENC_KEY`. */
  key: string;
  channels: ChannelEnv;
  fetch: typeof fetch;
  /** Sin cliente (faltan `ANTHROPIC_API_KEY` o `LLM_MODEL`) el informe es el de plantilla. */
  llm?: LlmClient | null;
  /** Otros secretos a tachar de logs y errores (p. ej. `ANTHROPIC_API_KEY`). */
  secrets?: string[];
  now?: () => Date;
  log?: (line: string) => void;
  days?: number;
}

export type WeeklyOutcome = "enviado" | "ya-enviado" | "skipped" | "error";

export interface WeeklyResult {
  brandId: string;
  weekStart: string;
  outcome: WeeklyOutcome;
  source?: "ai" | "template";
  error?: string;
}

const DAY_MS = 86_400_000;
const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** La semana lunes a domingo anterior completa, en UTC, respecto de `now`. `from` es la clave de la semana. */
export function previousWeek(now: Date): DateRange {
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const thisMonday = today - ((now.getUTCDay() + 6) % 7) * DAY_MS;
  return { from: day(thisMonday - 7 * DAY_MS), to: day(thisMonday - DAY_MS) };
}

/** Corre cada marca activa aislada: el fallo de una queda en su resultado y en el log, y las demás siguen. */
export async function runWeeklyForAllBrands(deps: WeeklyDeps): Promise<WeeklyResult[]> {
  const now = deps.now ?? (() => new Date());
  const log = deps.log ?? (() => {});
  const week = previousWeek(now());
  const secrets = [deps.key, deps.channels.TELEGRAM_BOT_TOKEN ?? "", deps.channels.RESEND_API_KEY ?? "", ...(deps.secrets ?? [])];
  const results: WeeklyResult[] = [];
  for (const brand of await deps.directory.listActiveBrands()) {
    const brandSecrets = [...secrets, brand.notify.telegram?.chatId ?? "", brand.notify.email?.to ?? ""];
    let r: WeeklyResult;
    try {
      r = await runBrandWeek(brand, week, deps, now, brandSecrets);
    } catch (e) {
      r = { brandId: brand.brandId, weekStart: week.from, outcome: "error", error: redact((e as Error).message, brandSecrets) };
    }
    results.push(r);
    log(
      redact(
        `informe semanal ${r.weekStart} marca ${r.brandId}: ${r.outcome}` +
          (r.source ? ` (${r.source})` : "") +
          (r.error ? ` · error: ${r.error}` : ""),
        brandSecrets,
      ),
    );
  }
  return results;
}

async function runBrandWeek(
  brand: ActiveBrand,
  week: DateRange,
  deps: WeeklyDeps,
  now: () => Date,
  secrets: string[],
): Promise<WeeklyResult> {
  const base = { brandId: brand.brandId, weekStart: week.from };
  let report = (await deps.repo.listReports(brand.brandId)).find((x) => x.weekStart === week.from);
  if (report?.status === "skipped") return { ...base, outcome: "skipped" };
  if (report?.sentAt) return { ...base, outcome: "ya-enviado", source: report.source ?? undefined };

  if (!report) {
    // Lectura fresca: el domingo recién se completa en la corrida diaria de la misma hora.
    const creds = await loadBrandCredentials(deps.directory, deps.key, brand.brandId);
    if (!creds.tiendanube || !creds.meta) throw new Error(`credenciales: ${creds.problems.join("; ")}`);
    secrets.push(creds.tiendanube.token, creds.meta.token);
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
        fetchOrders: (a) => fetchOrders({ ...a, fetch: deps.fetch }),
        fetchAdDays: (a) => fetchAdDays({ ...a, fetch: deps.fetch }),
      },
    );
    if (run.status === "error") throw new Error(run.error ?? "falló la sincronización");

    const orders = await deps.repo.listOrders(brand.brandId);
    const adDays = await deps.repo.listAdDays(brand.brandId);
    const createdAt = now().toISOString();
    const facts = weeklyFacts(orders, adDays, week);
    if (facts.sales === 0 && facts.spend === 0) {
      await deps.repo.saveReport(brand.brandId, { weekStart: week.from, status: "skipped", body: null, source: null, facts, createdAt, sentAt: null });
      return { ...base, outcome: "skipped" };
    }
    let body: string;
    let source: "ai" | "template";
    if (deps.llm) {
      const w = await weeklyReport({ orders, adDays, range: week, llm: deps.llm });
      body = w.text;
      source = w.source === "ia" ? "ai" : "template";
    } else {
      body = templateReport(facts);
      source = "template";
    }
    report = { weekStart: week.from, status: "generated", body, source, facts, createdAt, sentAt: null };
    // Se guarda antes de enviar: si el envío falla, la próxima corrida reenvía este mismo texto.
    await deps.repo.saveReport(brand.brandId, report);
  }

  const saved: ReportRecord = report;
  // El estado de enviado es `reports.sent_at`: ya se comprobó arriba que está vacío.
  const store: SentStore = {
    has: () => false,
    add: async () => {
      await deps.repo.saveReport(brand.brandId, { ...saved, sentAt: now().toISOString() });
    },
  };
  const result = await deliver(saved.body, buildNotifiers(brand.notify, deps.channels, deps.fetch), store, { today: week.from });
  return { ...base, outcome: result.sent ? "enviado" : "error", source: saved.source ?? undefined };
}
